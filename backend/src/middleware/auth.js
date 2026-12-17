import { user } from "../repositories/users.js";
import { subject } from "../utils/token.js";
export function fail(status, message) {
  throw Object.assign(new Error(message), { status, publicMessage: message });
}
export async function authenticate(req, res, next) {
  const id = subject(/^Bearer (\S+)$/i.exec(req.get("Authorization"))?.[1]);
  req.user = id && (await user(id));
  if (!req.user?.isActive) fail(401, "Authentication required");
  next();
}
export const authorize =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role)) fail(403, "Forbidden");
    next();
  };
