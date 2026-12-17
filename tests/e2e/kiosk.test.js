import { afterEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createTestApp } from '../helpers/app.js';

describe('kiosk pass flow', () => {
  let ctx;

  afterEach(async () => {
    if (ctx) {
      await ctx.close();
      ctx = null;
    }
  });

  it('identifies a student by barcode and creates a pending pass request', async () => {
    ctx = await createTestApp({ LOCAL_AUTH_EMAIL_FLOW: 'disabled' });
    const agent = (await import('supertest')).default.agent(ctx.app);
    const student = await ctx.container.db
      .knex('students')
      .where({ student_number: '111111' })
      .first();

    const registerPage = await agent.get('/auth/register');
    const registered = await agent
      .post('/auth/register')
      .type('form')
      .send({
        _csrf: extractCsrf(registerPage.text),
        username: 'kiosk-operator',
        email: 'kiosk-operator@example.test',
        password: 'correct-horse-battery',
        displayName: 'Kiosk Operator',
      });
    expect(registered.status).toBe(302);

    const loginPage = await agent.get('/auth/login');
    const loggedIn = await agent
      .post('/auth/login')
      .type('form')
      .send({
        _csrf: extractCsrf(loginPage.text),
        username: 'kiosk-operator',
        password: 'correct-horse-battery',
      });
    expect(loggedIn.status).toBe(302);

    const kioskPage = await agent.get('/kiosk?kiosk=indoor-weather-station');
    expect(kioskPage.status).toBe(200);
    expect(kioskPage.text).toContain('<body class="kiosk-layout">');
    expect(kioskPage.text).not.toContain('class="site-footer"');
    expect(kioskPage.text).toContain('<script type="module" src="/js/kiosk-keyboard.js"></script>');
    expect(kioskPage.text).toContain(
      '<form method="get" action="/kiosk" class="kiosk-refresh-form">',
    );
    expect(kioskPage.text).toContain(
      '<input type="hidden" name="kiosk" value="indoor-weather-station">',
    );
    const staleScan = await agent.post('/kiosk/scan').type('form').send({
      kioskCode: 'indoor-weather-station', studentNumber: student.student_number,
    });
    expect(staleScan.status).toBe(403);
    expect(staleScan.text).toContain('href="/kiosk?kiosk=indoor-weather-station"');

    const scan = await agent
      .post('/kiosk/scan')
      .type('form')
      .send({
        _csrf: extractCsrf(kioskPage.text),
        kioskCode: 'indoor-weather-station',
        studentNumber: student.student_number,
      });
    expect(scan.status).toBe(200);
    expect(scan.text).toContain(student.display_name);
    expect(scan.text).toContain('Choose destination');
    expect(scan.text).toContain('value="to"');
    expect(scan.text).toContain('value="from"');
    expect(scan.text).toContain('data-destination-group-button');
    expect(scan.text).toContain('data-destination-picker');
    expect(scan.text).toContain('name="destinationLocationId"');
    expect(scan.text).toContain('data-destination-option');
    expect(scan.text).not.toContain('>Confirm full name</label>');
    expect(scan.text).not.toContain('id="studentName"');

    const destination = await ctx.container.db
      .knex('locations')
      .where({ active: true, type: 'round_trip' })
      .first();
    const eligibleOrigin = await ctx.container.db.knex('locations')
      .where({ name: 'Custodians Mop Closet Museum' }).first();
    const locationOptions = scan.text.match(/<button [^>]*data-destination-option[^>]*>/g);
    expect(locationOptions.find((option) => option.includes(`data-location-id="${destination.id}"`))).not.toContain('data-from-location');
    expect(locationOptions.find((option) => option.includes(`data-location-id="${eligibleOrigin.id}"`))).toContain('data-from-location');
    const pass = await agent
      .post('/kiosk/pass')
      .type('form')
      .send({
        _csrf: extractCsrf(scan.text),
        kioskCode: 'indoor-weather-station',
        studentNumber: student.student_number,
        studentName: student.display_name,
        destinationLocationId: destination.id,
      });
    expect(pass.status).toBe(200);
    expect(pass.text).toContain('teacher must approve');
    expect(pass.text).toContain(
      'This kiosk is locked until the teacher accepts or cancels the pass.',
    );
    expect(pass.text).toContain('id="lockedStudentNumber"');
    expect(pass.text).not.toContain('Request teacher approval');

    const refreshed = await agent.get('/kiosk?kiosk=indoor-weather-station');
    expect(refreshed.status).toBe(200);
    expect(refreshed.text).toContain('Destination locked: waiting for teacher approval.');

    const blocked = await agent
      .post('/kiosk/pass')
      .type('form')
      .send({
        _csrf: extractCsrf(pass.text),
        kioskCode: 'indoor-weather-station',
        studentNumber: '222222',
        studentName: student.display_name,
        destinationLocationId: destination.id,
      });
    expect(blocked.status).toBe(200);
    expect(blocked.text).toContain(student.display_name);

    const stored = await ctx.container.db.knex('passes').where({ student_id: student.id }).first();
    expect(stored.status).toBe('pending_approval');
  });

  it('shows an inline error when a kiosk receives an unknown student ID', async () => {
    ctx = await createTestApp({ LOCAL_AUTH_EMAIL_FLOW: 'disabled' });
    const kiosk = await ctx.container.db
      .knex('kiosks')
      .where({ kiosk_code: 'indoor-weather-station' })
      .first();
    const agent = (await import('supertest')).default.agent(ctx.app);
    const session = await agent
      .post('/api/v1/kiosks/session')
      .set('x-kiosk-code', kiosk.kiosk_code)
      .set('x-kiosk-secret', 'change-me');
    expect(session.status).toBe(200);

    const page = await agent.get('/kiosk/pass');
    const response = await agent
      .post('/kiosk/scan')
      .type('form')
      .send({ _csrf: extractCsrf(page.text), studentNumber: 'invalid-student-id' });

    expect(response.status).toBe(200);
    expect(response.text).toContain('Student ID was not found');
    expect(response.text).toContain('value="invalid-student-id"');
    expect(response.text).not.toContain('An unexpected error occurred');
  });

  it('keeps a round-trip kiosk on a kiosk-only screen after a scan failure', async () => {
    ctx = await createTestApp();
    const agent = (await import('supertest')).default.agent(ctx.app);
    const session = await agent.post('/api/v1/kiosks/session')
      .set('x-kiosk-code', 'main-office')
      .set('x-kiosk-secret', 'change-me');
    expect(session.status).toBe(200);
    const page = await agent.get('/kiosk/pass');
    const failure = vi.spyOn(ctx.container.passService, 'scanStudent')
      .mockRejectedValueOnce(new Error('Private database details'));
    try {
      const response = await agent.post('/kiosk/scan').type('form').send({
        _csrf: extractCsrf(page.text), studentNumber: '111111',
      });
      expect(response.status).toBe(500);
      expect(response.text).toContain('href="/kiosk/pass"');
      expect(response.text).toContain('Back to scanner');
      expect(response.text).not.toContain('Private database details');
      expect(response.text).not.toContain('site-footer');
      expect(response.text).not.toContain('/auth/login');
      expect(response.headers['cache-control']).toBe('no-store');

      const csrf = await agent.post('/kiosk/scan').type('form').send({
        studentNumber: '111111',
      });
      expect(csrf.status).toBe(403);
      expect(csrf.text).toContain('href="/kiosk/pass"');

      const recovered = await agent.get('/kiosk/pass');
      const scan = await agent.post('/kiosk/scan').type('form').send({
        _csrf: extractCsrf(recovered.text), studentNumber: '111111',
      });
      expect(scan.status).toBe(200);
      expect(scan.text).toContain('Choose where you came from');
    } finally {
      failure.mockRestore();
    }
  });

  it('requires a central kiosk session for the server-rendered pass page', async () => {
    ctx = await createTestApp({ LOCAL_AUTH_EMAIL_FLOW: 'disabled' });
    const kiosk = await ctx.container.db
      .knex('kiosks')
      .where({ kiosk_code: 'indoor-weather-station' })
      .first();

    expect((await ctx.request.get('/kiosk/pass')).status).toBe(401);

    const agent = (await import('supertest')).default.agent(ctx.app);
    const session = await agent
      .post('/api/v1/kiosks/session')
      .set('x-kiosk-code', kiosk.kiosk_code)
      .set('x-kiosk-secret', 'change-me');
    expect(session.status).toBe(200);

    const page = await agent.get('/kiosk/pass');
    expect(page.status).toBe(200);
    expect(page.text).toContain(kiosk.name);
    expect(page.text).toContain('data-kiosk-key="0"');
    expect(page.text).toContain('data-kiosk-key="Backspace"');
    expect(page.text).toContain('<form method="get" action="/kiosk/pass" class="kiosk-refresh-form">');
    expect(page.text).not.toContain('name="kioskCode"');

    const student = await ctx.container.db.knex('students').where({ student_number: '111111' }).first();
    const destination = await ctx.container.db
      .knex('locations')
      .whereNot('id', kiosk.location_id)
      .where({ active: true })
      .first();
    const scan = await agent
      .post('/kiosk/scan')
      .type('form')
      .send({ _csrf: extractCsrf(page.text), studentNumber: student.student_number });
    const requested = await agent
      .post('/kiosk/pass')
      .type('form')
      .send({
        _csrf: extractCsrf(scan.text),
        studentNumber: student.student_number,
        studentName: student.display_name,
        destinationLocationId: destination.id,
      });
    expect(requested.status).toBe(200);

    const pendingStatus = await agent.get('/kiosk/pass/status');
    expect(requested.text).not.toContain('data-kiosk-key=');
    expect(pendingStatus.body).toEqual({ pending: true });

    const origin = await ctx.container.db.knex('locations').where({ id: kiosk.location_id }).first();
    const pass = await ctx.container.db
      .knex('passes')
      .where({ student_id: student.id, origin_location_id: origin.id })
      .first();
    await ctx.container.passService.approvePass({
      passId: pass.id,
      userId: origin.teacher_user_id,
    });

    const resolvedStatus = await agent.get('/kiosk/pass/status');
    expect(resolvedStatus.body).toEqual({ pending: false });
    const reset = await agent.get('/kiosk/pass');
    expect(reset.text).toContain('id="studentNumber"');
    expect(reset.text).toContain('data-kiosk-key="1"');
    expect(reset.text).not.toContain('Destination locked: waiting for teacher approval.');

    const declinedStudent = await ctx.container.db
      .knex('students')
      .where({ student_number: '200001' })
      .first();
    const declinedScan = await agent
      .post('/kiosk/scan')
      .type('form')
      .send({ _csrf: extractCsrf(reset.text), studentNumber: declinedStudent.student_number });
    const declinedRequest = await agent
      .post('/kiosk/pass')
      .type('form')
      .send({
        _csrf: extractCsrf(declinedScan.text),
        studentNumber: declinedStudent.student_number,
        studentName: declinedStudent.display_name,
        destinationLocationId: destination.id,
      });
    expect(declinedRequest.status).toBe(200);
    const declinedPass = await ctx.container.db
      .knex('passes')
      .where({ student_id: declinedStudent.id, origin_location_id: origin.id })
      .first();
    await ctx.container.passService.cancelPass({
      passId: declinedPass.id,
      userId: origin.teacher_user_id,
    });

    expect((await agent.get('/kiosk/pass/status')).body).toEqual({ pending: false });
  });

  it('lets the mini-manager change the kiosk name', async () => {
    ctx = await createTestApp({ LOCAL_AUTH_EMAIL_FLOW: 'disabled' });
    const kiosk = await ctx.container.db
      .knex('kiosks')
      .where({ kiosk_code: 'main-office' })
      .first();
    const agent = (await import('supertest')).default.agent(ctx.app);
    const session = await agent
      .post('/api/v1/kiosks/session')
      .set('x-kiosk-code', kiosk.kiosk_code)
      .set('x-kiosk-secret', 'change-me');
    expect(session.status).toBe(200);

    const manager = await agent.get('/kiosk/manager');
    expect(manager.text).toContain('action="/kiosk/scan"');
    const saved = await agent
      .post('/kiosk/scan')
      .type('form')
      .send({
        _csrf: extractCsrf(manager.text),
        managerAction: 'save',
        studentNumber: 'manager-settings',
        name: 'Renamed Main Office',
        locationId: kiosk.location_id,
        teacherUserId: '',
      });

    expect(saved.status).toBe(200);
    expect(saved.text).toContain('Kiosk settings saved.');
    expect(
      (await ctx.container.db.knex('kiosks').where({ id: kiosk.id }).first()).name,
    ).toBe('Renamed Main Office');
    expect((await agent.get('/kiosk/manager')).text).toContain('Renamed Main Office');
  });

  it('does not show destination selection after a round-trip pass ends', async () => {
    ctx = await createTestApp({ LOCAL_AUTH_EMAIL_FLOW: 'disabled' });
    const agent = (await import('supertest')).default.agent(ctx.app);
    const registerPage = await agent.get('/auth/register');
    await agent
      .post('/auth/register')
      .type('form')
      .send({
        _csrf: extractCsrf(registerPage.text),
        username: 'round-trip-operator',
        email: 'round-trip-operator@example.test',
        password: 'correct-horse-battery',
        displayName: 'Round Trip Operator',
      });
    const loginPage = await agent.get('/auth/login');
    await agent
      .post('/auth/login')
      .type('form')
      .send({
        _csrf: extractCsrf(loginPage.text),
        username: 'round-trip-operator',
        password: 'correct-horse-battery',
      });
    const student = await ctx.container.db
      .knex('students')
      .where({ student_number: '111111' })
      .first();
    const origin = await ctx.container.db
      .knex('locations')
      .where({ name: 'Indoor Recess Weather Station' })
      .first();
    const destination = await ctx.container.db
      .knex('locations')
      .where({ type: 'round_trip' })
      .whereNot({ id: origin.id })
      .first();
    const destinationKiosk = await ctx.container.db
      .knex('kiosks')
      .where({ location_id: destination.id })
      .first();
    const request = await ctx.container.passService.requestPass({
      kioskCode: 'indoor-weather-station',
      studentNumber: student.student_number,
      studentName: student.display_name,
      destinationLocationId: destination.id,
    });
    await ctx.container.passService.approvePass({
      passId: request.pass.id,
      userId: origin.teacher_user_id,
    });
    await ctx.container.passService.scanStudent({
      kioskCode: destinationKiosk.kiosk_code,
      studentNumber: student.student_number,
    });

    const kioskPage = await agent.get('/kiosk?kiosk=indoor-weather-station');
    const page = await agent
      .post('/kiosk/scan')
      .type('form')
      .send({
        _csrf: extractCsrf(kioskPage.text),
        kioskCode: 'indoor-weather-station',
        studentNumber: student.student_number,
      });

    expect(page.status).toBe(200);
    expect(page.text).toContain('Pass ended');
    expect(page.text).not.toContain('Choose destination');
  });

  it.each([
    ['mop-closet-museum', 'pending_approval'],
    ['main-office', 'arrived'],
    ['infinite-echoes-bathroom', 'arrived'],
  ])('accepts a From request at %s and resets the scanner', async (kioskCode, status) => {
    ctx = await createTestApp({ LOCAL_AUTH_EMAIL_FLOW: 'disabled' });
    const kiosk = await ctx.container.db
      .knex('kiosks')
      .where({ kiosk_code: kioskCode })
      .first();
    const origin = await ctx.container.db.knex('locations').where({ name: 'Indoor Recess Weather Station' }).first();
    const student = await ctx.container.db
      .knex('students')
      .where({ student_number: '111111' })
      .first();
    const agent = (await import('supertest')).default.agent(ctx.app);
    const session = await agent
      .post('/api/v1/kiosks/session')
      .set('x-kiosk-code', kiosk.kiosk_code)
      .set('x-kiosk-secret', 'change-me');
    expect(session.status).toBe(200);

    const page = await agent.get('/kiosk/pass');
    expect(page.text).not.toContain('value="from"');
    const scan = await agent
      .post('/kiosk/scan')
      .type('form')
      .send({ _csrf: extractCsrf(page.text), studentNumber: student.student_number });

    expect(scan.status).toBe(200);
    expect(scan.text).toContain('value="from"');
    if (status === 'arrived') {
      expect(scan.text).toContain('Choose where you came from');
      expect(scan.text).not.toContain('value="to"');
      const eligibleOrigins = await ctx.container.db
        .knex('locations')
        .where({ type: 'one_way', active: true })
        .pluck('id');
      const displayedOrigins = Array.from(
        scan.text.matchAll(/data-destination-option[^>]*data-location-id="([^"]+)"/g),
        (match) => match[1],
      );
      expect(displayedOrigins.sort()).toEqual(eligibleOrigins.sort());
    }
    const requested = await agent.post('/kiosk/pass').type('form').send({
      _csrf: extractCsrf(scan.text),
      studentNumber: student.student_number,
      studentName: student.display_name,
      originLocationId: origin.id,
    });
    expect(requested.status).toBe(200);
    expect(requested.text).toContain('name="studentNumber" value=""');
    expect((await agent.get('/kiosk/pass')).text).not.toContain('data-kiosk-pending');
    const stored = await ctx.container.db.knex('passes').where({ student_id: student.id }).first();
    expect(stored).toMatchObject({
      origin_location_id: origin.id,
      destination_location_id: kiosk.location_id,
      status,
      approved_at: null,
    });
    if (status === 'pending_approval') {
      const rescanned = await agent.post('/kiosk/scan').type('form').send({
        _csrf: extractCsrf(requested.text),
        studentNumber: student.student_number,
      });
      expect(rescanned.text).toContain('This student has a pass waiting for teacher approval.');
      expect(rescanned.text).not.toContain('data-kiosk-pending');
      const teacherId = randomUUID();
      await ctx.container.db.knex('users').insert({ id: teacherId, display_name: 'Origin Teacher' });
      await ctx.container.db.knex('locations').where({ id: origin.id }).update({ teacher_user_id: teacherId });
      await expect(ctx.container.passService.approvePass({ passId: stored.id, userId: teacherId })).resolves.toMatchObject({
        status: 'completed',
        approved_by: teacherId,
      });
    } else {
      const rescanned = await agent.post('/kiosk/scan').type('form').send({
        _csrf: extractCsrf(requested.text),
        studentNumber: student.student_number,
      });
      expect(rescanned.status).toBe(200);
      expect(rescanned.text).not.toContain('value="from"');
    }
  });

  it('accepts an origin on the authenticated kiosk API', async () => {
    ctx = await createTestApp();
    const origin = await ctx.container.db.knex('locations').where({ name: 'Indoor Recess Weather Station' }).first();
    const student = await ctx.container.db.knex('students').where({ student_number: '111111' }).first();
    const response = await ctx.request.post('/api/v1/kiosks/request-pass')
      .set('x-kiosk-code', 'infinite-echoes-bathroom')
      .set('x-kiosk-secret', 'change-me')
      .send({ studentNumber: student.student_number, studentName: student.display_name, originLocationId: origin.id });

    expect(response.status).toBe(201);
    expect(response.body.data.pass).toMatchObject({ origin_location_id: origin.id, status: 'arrived', approved_at: null });
  });

  it.each([
    ['indoor-weather-station', 'round_trip'],
    ['indoor-weather-station', 'bathroom'],
    ['main-office', 'round_trip'],
    ['main-office', 'bathroom'],
    ['infinite-echoes-bathroom', 'round_trip'],
  ])('rejects a From request at %s with a %s origin', async (kioskCode, type) => {
    ctx = await createTestApp();
    const knex = ctx.container.db.knex;
    const kiosk = await knex('kiosks').where({ kiosk_code: kioskCode }).first();
    const origin = await knex('locations')
      .where({ type, active: true })
      .whereNot({ id: kiosk.location_id })
      .first();
    const response = await ctx.request.post('/api/v1/kiosks/request-pass')
      .set('x-kiosk-code', kioskCode)
      .set('x-kiosk-secret', 'change-me')
      .send({ studentNumber: '111111', studentName: 'Test Student 111111', originLocationId: origin.id });

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Choose a valid origin');
    expect(await ctx.container.db.knex('passes')).toHaveLength(0);
  });
});

function extractCsrf(html) {
  return html.match(/name="_csrf" value="([^"]+)"/)?.[1] || '';
}
