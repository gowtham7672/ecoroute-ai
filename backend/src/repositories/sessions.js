import { query } from "./database.js";
import { env } from "../config/env.js";
import { digest } from "../utils/token.js";
export const save = (id, value, db) =>
  query(
    "INSERT INTO refresh_tokens(user_id,token_hash,expires_at) VALUES(?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL ? DAY))",
    [id, digest(value), env.REFRESH_TOKEN_EXPIRES_DAYS],
    db,
  );
export const revoke = (value, db) =>
  query(
    "UPDATE refresh_tokens SET revoked_at=UTC_TIMESTAMP() WHERE token_hash=? AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP()",
    [digest(value)],
    db,
  );
export const revokeAll = (id, db) =>
  query(
    "UPDATE refresh_tokens SET revoked_at=UTC_TIMESTAMP() WHERE user_id=? AND revoked_at IS NULL",
    [id],
    db,
  );
export async function owner(value) {
  return (
    await query("SELECT user_id FROM refresh_tokens WHERE token_hash=?", [
      digest(value),
    ])
  )[0]?.user_id;
}
