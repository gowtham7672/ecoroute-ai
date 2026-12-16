import "dotenv/config";
import { z } from "zod";

const port = z.coerce.number().int().min(1).max(65535);
const url = z.url({ protocol: /^https?$/ });
const required = z.string().trim().min(1);
const result = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]),
    PORT: port,
    FRONTEND_URL: url,
    DB_HOST: required,
    DB_PORT: port,
    DB_USER: required,
    DB_PASSWORD: z.string(),
    DB_NAME: required,
    AI_SERVICE_URL: url,
    AI_SERVICE_TIMEOUT_MS: z.coerce.number().int().positive().max(2147483647),
  })
  .safeParse(process.env);
if (!result.success) {
  throw new Error(
    "Check environment variables: " +
      result.error.issues.map((i) => i.path.join(".")).join(", "),
  );
}
export const env = result.data;
