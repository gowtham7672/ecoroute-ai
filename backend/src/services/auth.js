import { query, transaction } from "../repositories/database.js";
import { user } from "../repositories/users.js";
import * as sessions from "../repositories/sessions.js";
import { hash, verify } from "../utils/password.js";
import { opaque, access } from "../utils/token.js";
import { fail } from "../middleware/auth.js";
const invalid = () => fail(401, "Invalid credentials");
async function issue(account, db) {
  const refresh = opaque();
  await sessions.save(account.id, refresh, db);
  return { refresh, user: account, accessToken: access(account.id) };
}
export async function login({ email, password }) {
  const [row] = await query(
    "SELECT id,password_hash FROM users WHERE email=?",
    [email],
  );
  if (!row) {
    await hash(password);
    invalid();
  }
  if (!(await verify(password, row.password_hash))) invalid();
  return transaction(async (db) => {
    const account = await user(row.id, db, true);
    if (
      !account?.isActive ||
      !(
        await query(
          "SELECT id FROM users WHERE id=? AND password_hash=?",
          [row.id, row.password_hash],
          db,
        )
      ).length
    )
      invalid();
    return issue(account, db);
  });
}
export async function rotate(value) {
  const id = value && (await sessions.owner(value));
  if (!id) invalid();
  return transaction(async (db) => {
    // Lock the account first, matching password change and deactivation.
    const account = await user(id, db, true);
    if (!account?.isActive || !(await sessions.revoke(value, db)).affectedRows)
      invalid();
    return issue(account, db);
  });
}
export async function change(id, { currentPassword, newPassword }) {
  const [row] = await query("SELECT password_hash FROM users WHERE id=?", [id]);
  if (!row || !(await verify(currentPassword, row.password_hash))) invalid();
  const next = await hash(newPassword);
  await transaction(async (db) => {
    if (
      !(
        await query(
          "UPDATE users SET password_hash=? WHERE id=? AND is_active=1 AND password_hash=?",
          [next, id, row.password_hash],
          db,
        )
      ).affectedRows
    )
      invalid();
    await sessions.revokeAll(id, db);
  });
}
