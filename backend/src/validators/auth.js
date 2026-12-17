import { z } from "zod";
export const id = z.coerce.number().int().positive().max(4294967295);
const name = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(/^[^\p{Cc}]+$/u);
const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const password = z
  .string()
  .min(12)
  .max(72)
  .regex(/[a-z]/)
  .regex(/[A-Z]/)
  .regex(/[0-9]/)
  .refine((v) => Buffer.byteLength(v) <= 72);
const current = z
  .string()
  .min(1)
  .refine((v) => Buffer.byteLength(v) <= 72);
const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9]{7,15}$/)
  .nullable()
  .optional();
export const register = z.strictObject({
  fullName: name,
  email,
  password,
  phone,
});
export const login = z.strictObject({ email, password: current });
export const profile = z
  .strictObject({ fullName: name.optional(), phone })
  .refine((v) => Object.keys(v).length > 0);
export const change = z
  .strictObject({ currentPassword: current, newPassword: password })
  .refine((v) => v.currentPassword !== v.newPassword);
export const worker = register.extend({
  wardId: z.number().int().positive().max(4294967295),
  employeeCode: z
    .string()
    .trim()
    .regex(/^[\w-]{1,40}$/),
});
export const status = z.strictObject({ isActive: z.boolean() });
export const pagination = z.strictObject({
  page: id.max(100000).default(1),
  limit: id.max(100).default(20),
});
export const filters = pagination.extend({
  search: z.string().trim().max(120).default(""),
  role: z.enum(["ADMIN", "WORKER", "CITIZEN"]).optional(),
  isActive: z.enum(["true", "false"]).optional(),
});
