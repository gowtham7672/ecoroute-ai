import { z } from "zod";
import { id as numericId, pagination } from "./auth.js";
const id = z
  .union([z.number(), z.string().regex(/^[1-9][0-9]*$/)])
  .pipe(numericId);
export const text = (n) => z.string().trim().min(1).max(n);
const decimal = z
  .union([
    z.number(),
    z
      .string()
      .trim()
      .regex(/^-?\d+(\.\d+)?$/),
  ])
  .pipe(z.coerce.number());
export const kg = decimal.pipe(
  z.number().min(0.001).max(999999999.999).multipleOf(0.001),
);
export const location = {
  wardId: id,
  latitude: decimal.pipe(z.number().min(-90).max(90)),
  longitude: decimal.pipe(z.number().min(-180).max(180)),
};
export const report = z.strictObject({
  ...location,
  title: text(120),
  description: text(2000),
  address: text(500),
  locationType: z.enum([
    "STREET",
    "PUBLIC_SPACE",
    "RESIDENTIAL",
    "COMMERCIAL",
    "OTHER",
  ]),
});
export const priority = z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL", "URGENT"]);
export const binStatus = z.enum(["ACTIVE", "INACTIVE", "MAINTENANCE"]);
export const bin = z.strictObject({
  ...location,
  name: text(120),
  code: text(120),
  capacity: kg,
  fill: decimal
    .pipe(z.number().min(0).max(100).multipleOf(0.01))
    .nullable()
    .optional(),
  type: z.enum(["WET", "DRY", "MIXED", "RECYCLABLE", "HAZARDOUS"]),
  status: binStatus,
});
export const assignment = z
  .strictObject({
    complaintId: id.optional(),
    binId: id.optional(),
    workerId: id,
    priority: priority.optional(),
    scheduledAt: z.iso.datetime().refine((v) => Date.parse(v) > Date.now()),
  })
  .refine((v) => !!v.binId !== !!v.complaintId);
export const completion = z.strictObject({
  collectedWasteKg: kg,
  notes: z.string().trim().max(2000).optional(),
});
const base = pagination.extend({
  search: z.string().trim().max(120).default(""),
  priority: priority.optional(),
  wardId: id.optional(),
  date: z.iso.date().optional(),
  sort: z.enum(["asc", "desc"]).default("desc"),
});
export const reports = base.extend({
  status: z
    .enum([
      "OPEN",
      "VERIFIED",
      "REJECTED",
      "ASSIGNED",
      "IN_PROGRESS",
      "RESOLVED",
    ])
    .optional(),
});
export const tasks = base.extend({
  status: z.enum(["ASSIGNED", "IN_PROGRESS", "COMPLETED"]).optional(),
  evidence: z.literal("true").optional(),
});
