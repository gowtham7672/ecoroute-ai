import jwt from "jsonwebtoken";
import { createHash, randomBytes } from "node:crypto";
import { env } from "../config/env.js";
export const opaque = () => randomBytes(32).toString("hex");
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export const access = (id) =>
  jwt.sign({}, env.JWT_ACCESS_SECRET, {
    subject: String(id),
    algorithm: "HS256",
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
  });
export function subject(token) {
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ["HS256"],
    });
    if (payload.exp && /^[1-9]\d{0,9}$/.test(payload.sub))
      return Number(payload.sub);
  } catch {}
}
