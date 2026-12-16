import axios from "axios";
import { env } from "../config/env.js";

const client = axios.create({
  baseURL: env.AI_SERVICE_URL,
  timeout: env.AI_SERVICE_TIMEOUT_MS,
  maxRedirects: 0,
});
export async function checkAI() {
  const { data } = await client.get("/health");
  if (data?.status !== "ok" || !data.service)
    throw new Error("Unexpected health response");
}
