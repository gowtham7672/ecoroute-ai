import { Router } from "express";
import { checkDatabase } from "../repositories/database.js";
import { checkAI } from "../services/ai.js";

export const health = Router();
function probe(service, check) {
  return async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      await check();
      res.json({ success: true, data: { service, status: "ok" } });
    } catch {
      res.status(503).json({ success: false, error: service + " unavailable" });
    }
  };
}
health.get(
  "/",
  probe("Express", () => true),
);
health.get("/database", probe("MySQL", checkDatabase));
health.get("/ai", probe("FastAPI", checkAI));
