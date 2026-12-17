import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { env } from "../config/env.js";
import * as schema from "../validators/auth.js";
import * as users from "../repositories/users.js";
import { revoke } from "../repositories/sessions.js";
import * as service from "../services/auth.js";
import { authenticate, fail } from "../middleware/auth.js";
const options = {
  httpOnly: true,
  sameSite: "strict",
  secure: env.COOKIE_SECURE,
  path: "/api/auth",
};
const limit = (n) =>
  rateLimit({
    windowMs: 900000,
    limit: n,
    message: { success: false, error: "Too many requests" },
  });
function respond(res, { refresh, ...data }) {
  res
    .cookie("refresh", refresh, {
      ...options,
      maxAge: env.REFRESH_TOKEN_EXPIRES_DAYS * 86400000,
    })
    .json({ success: true, data });
}
export const auth = Router();
auth.use((req, res, next) => {
  if (req.method !== "GET" && req.get("Origin") !== env.FRONTEND_URL)
    fail(403, "Invalid origin");
  next();
});
auth.post("/register", limit(10), async (req, res) => {
  const user = await users.create(schema.register.parse(req.body), "CITIZEN");
  res.status(201).json({ success: true, data: { user } });
});
auth.post("/login", limit(15), async (req, res) =>
  respond(res, await service.login(schema.login.parse(req.body))),
);
auth.post("/refresh", limit(90), async (req, res) =>
  respond(res, await service.rotate(req.cookies.refresh)),
);
auth.post("/logout", async (req, res) => {
  if (req.cookies.refresh) await revoke(req.cookies.refresh);
  res.clearCookie("refresh", options).sendStatus(204);
});
auth.get("/me", authenticate, (req, res) =>
  res.json({ success: true, data: { user: req.user } }),
);
auth.patch("/profile", authenticate, async (req, res) =>
  res.json({
    success: true,
    data: {
      user: await users.update(req.user.id, schema.profile.parse(req.body)),
    },
  }),
);
auth.patch("/change-password", authenticate, limit(10), async (req, res) => {
  await service.change(req.user.id, schema.change.parse(req.body));
  res.clearCookie("refresh", options).sendStatus(204);
});
