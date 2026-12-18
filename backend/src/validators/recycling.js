import { z } from "zod";
import { pagination } from "./auth.js";
import { kg, location, text } from "./collections.js";
export const material = z.enum([
  "PLASTIC",
  "PAPER",
  "CARDBOARD",
  "GLASS",
  "METAL",
  "E_WASTE",
  "TEXTILES",
  "OTHER",
]);
export const status = z.enum([
  "PENDING",
  "APPROVED",
  "ASSIGNED",
  "IN_PROGRESS",
  "COLLECTED",
  "COMPLETED",
  "REJECTED",
  "CANCELLED",
]);
export const listing = z.strictObject({
  ...location,
  title: text(120),
  description: text(2000),
  address: text(500),
  material,
  estimatedKg: kg,
  preferredDate: z.iso
    .date()
    .refine((d) => d >= new Date().toISOString().slice(0, 10)),
});
export const filters = pagination.partial().extend({
  material: material.optional(),
  wardId: location.wardId.optional(),
  status: status.optional(),
  date: z.iso.date().optional(),
  search: text(120).optional(),
});
const reason = z.strictObject({ reason: text(500) });
const empty = z.strictObject({});
export const actions = {
  edit: ["CITIZEN", ["PENDING"], "PENDING", listing],
  approve: [
    "ADMIN",
    ["PENDING"],
    "APPROVED",
    z.strictObject({ material, specialistConfirmed: z.boolean().optional() }),
  ],
  reject: ["ADMIN", ["PENDING"], "REJECTED", reason],
  assign: [
    "ADMIN",
    ["APPROVED"],
    "ASSIGNED",
    z.strictObject({
      workerId: location.wardId,
      scheduledAt: z.iso.datetime().refine((s) => Date.parse(s) > Date.now()),
      specialistConfirmed: z.boolean().optional(),
    }),
  ],
  start: ["WORKER", ["ASSIGNED"], "IN_PROGRESS", empty],
  collect: [
    "WORKER",
    ["IN_PROGRESS"],
    "COLLECTED",
    z.strictObject({ actualKg: kg, condition: text(500) }),
  ],
  problem: ["WORKER", ["ASSIGNED", "IN_PROGRESS"], null, reason],
  resolve: ["ADMIN", ["ASSIGNED", "IN_PROGRESS"], null, reason],
  complete: [
    "ADMIN",
    ["COLLECTED"],
    "COMPLETED",
    z.strictObject({ verifiedKg: kg, evidenceVerified: z.literal(true) }),
  ],
  cancel: [
    "ADMIN",
    ["PENDING", "APPROVED", "ASSIGNED", "IN_PROGRESS"],
    "CANCELLED",
    reason,
  ],
  withdraw: ["CITIZEN", ["PENDING"], "CANCELLED", empty],
};
