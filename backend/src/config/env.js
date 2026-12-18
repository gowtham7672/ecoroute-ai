import "dotenv/config";
import { z } from "zod";

const port = z.coerce.number().int().min(1).max(65535);
const url = z.url({ protocol: /^https?$/ });
const required = z.string().trim().min(1);
const result = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]),
    PORT: port,
    UPLOAD_DIR: required.default("uploads"),
    MAX_IMAGE_SIZE_MB: z.coerce.number().int().min(1).max(5).default(5),
    FRONTEND_URL: url.refine((v) => new URL(v).origin === v),
    JWT_ACCESS_SECRET: z
      .string()
      .trim()
      .min(32)
      .refine((v) => new Set(v).size >= 12),
    JWT_ACCESS_EXPIRES_IN: z
      .string()
      .regex(/^([1-9]|[1-5][0-9]|60)m$/)
      .default("15m"),
    REFRESH_TOKEN_EXPIRES_DAYS: z.coerce
      .number()
      .int()
      .positive()
      .max(90)
      .default(7),
    COOKIE_SECURE: z
      .enum(["true", "false"])
      .default("false")
      .transform((v) => v === "true"),
    DB_HOST: required,
    DB_PORT: port,
    DB_USER: required,
    DB_PASSWORD: z.string(),
    DB_NAME: required,
    AI_SERVICE_URL: url,
    PICKUP_DURATION_MINUTES: z.coerce
      .number()
      .int()
      .min(1)
      .max(480)
      .default(30),
    PICKUP_BUFFER_MINUTES: z.coerce.number().int().min(0).max(240).default(15),
    HOTSPOT_EPS_M: z.coerce.number().int().min(1).max(5000).default(250),
    HOTSPOT_MIN_SAMPLES: z.coerce.number().int().min(2).max(100).default(3),
    HOTSPOT_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    IMPORTANCE_HOSPITAL: z.coerce.number().min(0).max(100).default(100),
    IMPORTANCE_SCHOOL: z.coerce.number().min(0).max(100).default(90),
    IMPORTANCE_MARKET: z.coerce.number().min(0).max(100).default(75),
    IMPORTANCE_RESIDENTIAL: z.coerce.number().min(0).max(100).default(50),
    IMPORTANCE_PUBLIC_ROAD: z.coerce.number().min(0).max(100).default(65),
    IMPORTANCE_PUBLIC_SPACE: z.coerce.number().min(0).max(100).default(60),
    DUPLICATE_HASH_DISTANCE: z.coerce.number().int().min(0).max(64).default(8),
    DUPLICATE_RADIUS_M: z.coerce.number().positive().max(20000000).default(100),
    DUPLICATE_WINDOW_HOURS: z.coerce
      .number()
      .int()
      .positive()
      .max(8760)
      .default(24),
    AI_SERVICE_TOKEN: z.string().default(""),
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
if (
  env.NODE_ENV === "production" &&
  (!env.COOKIE_SECURE || !env.FRONTEND_URL.startsWith("https://"))
)
  throw Error("Production requires HTTPS and COOKIE_SECURE=true");
