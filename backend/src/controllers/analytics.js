import { Router } from "express";
import { z } from "zod";
import { authorize } from "../middleware/auth.js";
import { dashboard, csv } from "../services/analytics/index.js";
import { reports } from "../services/analytics/shared.js";
export const analytics = Router();
analytics.use(authorize("ADMIN"));
analytics.get("/export", async (req, res) => {
  const { report, ...input } = req.query;
  const section = z.enum(reports).parse(report);
  const data = await dashboard(input, section);
  res
    .attachment("ecoroute-" + section + "-" + data.meta.to + ".csv")
    .type("text/csv")
    .send(csv(data));
});
for (const name of ["overview", ...reports])
  analytics.get("/" + name, async (req, res) =>
    res.json({ success: true, data: await dashboard(req.query, name) }),
  );
