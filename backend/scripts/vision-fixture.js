// Synthetic integration boundary only. Never loaded by the application.
import { createServer } from "node:http";
export async function visionFixture(t) {
  const token = "fixture-token";
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    if (
      req.url === "/api/v1/duplicates/hash" &&
      server.hashEnabled &&
      req.headers.authorization === "Bearer " + token &&
      body.includes("WEBP")
    ) {
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({ hash: server.hashes?.shift() ?? "0123456789abcdef" }),
      );
      return;
    }
    if (
      !server.enabled ||
      req.url !== "/api/v1/vision/analyze-dumping" ||
      req.headers.authorization !== "Bearer " + token ||
      !body.includes("WEBP") ||
      !body.includes('name="image"')
    ) {
      res.writeHead(503).end();
      return;
    }
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        success: true,
        processing_time_ms: 10,
        model: {
          name: "fixture",
          version: "test",
          device: "cpu",
          sha256:
            "0ebbc80d4a7680d14987a577cd21342b65ecfd94632bd9a8da63ae6417644ee1",
        },
        detection_count: 3,
        detections: [0, 10, 20].map((x) => ({
          class_id: 39,
          class_name: "bottle",
          waste_category: null,
          bounding_box: { x1: x, x2: x + 10, y1: 0, y2: 20 },
          confidence: 0.75,
        })),
        assessment: {
          visible_waste_count: 3,
          accumulation_evidence: true,
          suspected_dumping: true,
          requires_admin_review: true,
          suspicion_level: "POSSIBLE",
          evidence_score: 4,
          explanation: "Synthetic integration test only.",
        },
      }),
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  process.env.AI_SERVICE_TOKEN = token;
  process.env.AI_SERVICE_URL = "http://127.0.0.1:" + server.address().port;
  return server;
}
