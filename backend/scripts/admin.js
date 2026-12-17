import { register } from "../src/validators/auth.js";
import { create } from "../src/repositories/users.js";
import { transaction, query } from "../src/repositories/database.js";
export function admin() {
  const input = register.parse({
    fullName: process.env.ADMIN_NAME,
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  });
  return transaction(async (db) => {
    const account = await create(input, "ADMIN", db);
    await query(
      "INSERT INTO audit_logs(user_id,action,entity_type,entity_id) VALUES(?,'INITIALIZE_ADMIN','users',?)",
      [account.id, account.id],
      db,
    );
  });
}
