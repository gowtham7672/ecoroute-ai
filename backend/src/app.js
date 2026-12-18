import { analytics } from "./controllers/analytics.js";
import { recycling } from "./controllers/recycling.js";
import { planning, workerRoutes } from "./controllers/routes.js";
import { priorities } from "./controllers/priorities.js";
import { hotspots } from "./controllers/hotspots.js";
import { forecasts } from "./controllers/overflow.js";
import { complaints } from "./controllers/complaints.js";
import { tasks } from "./controllers/tasks.js";
import { operations } from "./controllers/operations.js";
import { admin, wards, bins, assignment } from "./controllers/admin.js";
import { authenticate, authorize } from "./middleware/auth.js";
import cookieParser from "cookie-parser";
import { auth } from "./controllers/auth.js";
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
  cors({ origin: env.FRONTEND_URL, credentials: true }),
  morgan(":method :status :response-time ms"),
  cookieParser(),
  express.json(),
);
app.use("/api/health", health);
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use("/api/auth", auth);
// Public health and auth routes are above this boundary. Load the active account once.
app.use("/api", authenticate);
app.use("/api/admin", admin);
app.get("/api/wards", wards);
app.get("/api/bins", bins);
app.get("/api/worker/assignment", authorize("WORKER"), assignment);
app.use("/api/admin/analytics", analytics);
app.use("/api/admin/routes", planning);
app.get("/api/worker/routes", authorize("WORKER"), workerRoutes);
app.use("/api/admin/priorities", priorities);
app.use("/api/admin/hotspots", hotspots);
app.use("/api/recycling", recycling);
app.use("/api/overflow", forecasts);
app.use("/api", complaints, tasks, operations);
app.use((req, res) =>
  res.status(404).json({ success: false, error: "Not found" }),
);
app.use(errors);
