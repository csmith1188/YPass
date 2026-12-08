/**
 * @param {import('knex').Knex} knex
 */
export async function up(knex) {
  await knex.schema.createTable('scan_events', (table) => {
    table.string('id', 36).primary();
    table
      .string('student_id', 36)
      .nullable()
      .references('id')
      .inTable('students')
      .onDelete('SET NULL');
    table.string('student_number', 64).notNullable();
    table.string('kiosk_id', 36).nullable().references('id').inTable('kiosks').onDelete('SET NULL');
    table
      .string('location_id', 36)
      .nullable()
      .references('id')
      .inTable('locations')
      .onDelete('SET NULL');
    table.timestamp('occurred_at').notNullable();
    table.index(['student_number', 'occurred_at']);
    table.index(['location_id', 'occurred_at']);
  });
}

/**
 * @param {import('knex').Knex} knex
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists('scan_events');
}
