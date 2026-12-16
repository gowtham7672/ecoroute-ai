import mysql from "mysql2/promise";
import { env } from "../config/env.js";

export const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  connectionLimit: 10,
  connectTimeout: 4000,
  waitForConnections: false,
});

export async function checkDatabase() {
  await pool.query({ sql: "SELECT 1", timeout: 4000 });
}
