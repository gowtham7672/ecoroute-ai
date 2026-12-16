import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { health } from "./routes/health.js";
import { errors } from "./middleware/errors.js";

export const app = express();
app.use(
  helmet(),
  cors({ origin: env.FRONTEND_URL }),
  morgan(":method :status :response-time ms"),
  express.json(),
);
app.use("/api/health", health);
app.use((req, res) =>
  res.status(404).json({ success: false, error: "Not found" }),
);
app.use(errors);
