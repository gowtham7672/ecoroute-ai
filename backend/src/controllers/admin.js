import { Router } from "express";
import { query, transaction } from "../repositories/database.js";
import { user, create, fields } from "../repositories/users.js";
import { revokeAll } from "../repositories/sessions.js";
import * as schema from "../validators/auth.js";
import { authenticate, authorize, fail } from "../middleware/auth.js";

const audit = (actor, action, target, db) =>
  query(
    "INSERT INTO audit_logs(user_id,action,entity_type,entity_id) VALUES(?,?,'users',?)",
    [actor, action, target],
    db,
  );
const missing = () => fail(404, "User not found");
export const admin = Router();
admin.use(authenticate, authorize("ADMIN"));
export async function wards(req, res) {
  res.json({
    success: true,
    data: await query(
      "SELECT id,ward_code AS wardCode,name,latitude,longitude,is_demo AS isDemo FROM wards ORDER BY name",
    ),
  });
}
admin.get("/users", async (req, res) => {
  const {
    page,
    limit,
    search,
    role = null,
    isActive,
  } = schema.filters.parse(req.query);
  const active = isActive === undefined ? null : isActive === "true" ? 1 : 0;
  const data = await query(
    "SELECT " +
      fields +
      " FROM users u WHERE (LOCATE(?,full_name)>0 OR LOCATE(?,email)>0) AND (? IS NULL OR role=?) AND (? IS NULL OR is_active=?) ORDER BY id LIMIT ? OFFSET ?",
    [
      search,
      search,
      role,
      role,
      active,
      active,
      String(limit),
      String((page - 1) * limit),
    ],
  );
  res.json({ success: true, data, page, limit });
});
admin.get("/users/:id", async (req, res) => {
  const data = await user(schema.id.parse(req.params.id));
  if (!data) missing();
  res.json({ success: true, data });
});
admin.get("/workers", async (req, res) => {
  const { page, limit } = schema.pagination.parse(req.query);
  const data = await query(
    "SELECT " +
      fields +
      ",p.id AS workerId,p.employee_code AS employeeCode,p.availability_status AS availabilityStatus,w.id AS wardId,w.name AS wardName,w.ward_code AS wardCode FROM worker_profiles p JOIN users u ON u.id=p.user_id JOIN wards w ON w.id=p.ward_id ORDER BY p.id LIMIT ? OFFSET ?",
    [String(limit), String((page - 1) * limit)],
  );
  res.json({ success: true, data, page, limit });
});
admin.post("/workers", async (req, res) => {
  const input = schema.worker.parse(req.body);
  const data = await transaction(async (db) => {
    if (
      !(
        await query(
          "SELECT id FROM wards WHERE id=? FOR SHARE",
          [input.wardId],
          db,
        )
      ).length
    )
      fail(400, "Unknown ward");
    const account = await create(input, "WORKER", db);
    await query(
      "INSERT INTO worker_profiles(user_id,ward_id,employee_code,availability_status) VALUES(?,?,?,'AVAILABLE')",
      [account.id, input.wardId, input.employeeCode],
      db,
    );
    await audit(req.user.id, "CREATE_WORKER", account.id, db);
    return account;
  });
  res.status(201).json({ success: true, data });
});
admin.patch("/users/:id/status", async (req, res) => {
  const id = schema.id.parse(req.params.id);
  const { isActive } = schema.status.parse(req.body);
  if (!isActive && req.user.id === id) fail(409, "Cannot disable yourself");
  const data = await transaction(async (db) => {
    const admins = await query(
      "SELECT id FROM users WHERE role='ADMIN' AND is_active=1 ORDER BY id FOR UPDATE",
      [],
      db,
    );
    if (!admins.some((a) => a.id === req.user.id)) fail(403, "Forbidden");
    const account = await user(id, db, true);
    if (!account) missing();
    if (
      !isActive &&
      account.role === "ADMIN" &&
      admins.length === 1 &&
      account.isActive
    )
      fail(409, "Last active administrator");
    await query("UPDATE users SET is_active=? WHERE id=?", [isActive, id], db);
    if (!isActive) await revokeAll(id, db);
    await audit(req.user.id, isActive ? "ACTIVATE" : "DEACTIVATE", id, db);
    return user(id, db);
  });
  res.json({ success: true, data });
});
