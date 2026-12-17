import { query } from "./database.js";
import { hash } from "../utils/password.js";
export const fields =
  "u.id,u.full_name AS fullName,u.email,u.phone,u.role,u.is_active AS isActive,u.created_at AS createdAt";
export async function user(id, db, lock = false) {
  return (
    await query(
      "SELECT " +
        fields +
        " FROM users u WHERE u.id=?" +
        (lock ? " FOR UPDATE" : ""),
      [id],
      db,
    )
  )[0];
}
export async function create(
  { fullName, email, phone = null, password },
  role,
  db,
) {
  const result = await query(
    "INSERT INTO users(full_name,email,phone,password_hash,role) VALUES(?,?,?,?,?)",
    [fullName, email, phone, await hash(password), role],
    db,
  );
  return user(result.insertId, db);
}
export async function update(id, { fullName, phone }) {
  await query(
    "UPDATE users SET full_name=COALESCE(?,full_name),phone=IF(?,?,phone) WHERE id=?",
    [fullName ?? null, phone !== undefined, phone ?? null, id],
  );
  return user(id);
}
