import { z } from 'zod';

const kioskCode = z.string().trim().min(1).max(64);
const studentNumber = z.string().trim().min(1).max(64);

export const kioskEnrollmentSchema = z.object({
  enrollmentCode: z.string().trim().min(9).max(16),
  softwareVersion: z.string().trim().max(64).optional(),
});

export const kioskEnrollmentStartSchema = z.object({
  softwareVersion: z.string().trim().max(64).optional(),
});

export const kioskEnrollmentStatusSchema = z.object({
  enrollmentCode: z.string().trim().min(9).max(16),
  enrollmentToken: z.string().trim().length(64),
});

export const kioskScanSchema = z.object({
  kioskCode,
  studentNumber,
  appointmentAction: z.enum(['show', 'decline', 'complete']).optional(),
  appointmentId: z.string().uuid().optional(),
  _csrf: z.string().optional(),
});

export const kioskSessionScanSchema = kioskScanSchema
  .omit({ kioskCode: true })
  .extend({
    managerAction: z.literal('save').optional(),
    name: z.string().trim().min(1).max(120).optional(),
    locationId: z.string().uuid().optional(),
    teacherUserId: z.string().uuid().optional().or(z.literal('')),
  });

export const kioskSettingsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  locationId: z.string().uuid(),
  teacherUserId: z.string().uuid().optional().or(z.literal('')),
  _csrf: z.string().optional(),
});

const passRequest = z.object({
  studentNumber,
  studentName: z.string().trim().min(1).max(120),
  destinationLocationId: z.string().uuid().optional(),
  originLocationId: z.string().uuid().optional(),
  _csrf: z.string().optional(),
});

const hasOneLocation = ({ destinationLocationId, originLocationId }) =>
  Boolean(destinationLocationId) !== Boolean(originLocationId);
const locationMessage = 'Choose either an origin or a destination';

export const createPassRequestSchema = passRequest
  .extend({ kioskCode })
  .refine(hasOneLocation, locationMessage);
export const kioskSessionPassSchema = passRequest.refine(hasOneLocation, locationMessage);
