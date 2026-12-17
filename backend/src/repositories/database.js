import mysql from "mysql2/promise";
import { env } from "../config/env.js";

export const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  timezone: "Z",
  connectionLimit: 10,
  connectTimeout: 4000,
  waitForConnections: false,
});

export async function checkDatabase() {
  await pool.query({ sql: "SELECT 1", timeout: 4000 });
}

pool.on("connection", (connection) =>
  connection.query("SET time_zone = '+00:00'"),
);
export async function query(sql, args = [], db = pool) {
  return (await db.execute(sql, args))[0];
}
export async function transaction(work) {
  const db = await pool.getConnection();
  try {
    await db.beginTransaction();
    const result = await work(db);
    await db.commit();
    return result;
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    db.release();
  }
}
