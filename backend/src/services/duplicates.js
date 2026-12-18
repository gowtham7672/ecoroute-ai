import { env } from "../config/env.js";
import { original } from "../middleware/photos.js";
import { query, transaction } from "../repositories/database.js";
import { audit, one } from "../repositories/collections.js";
import { imageHash } from "./ai.js";
import { bestMatch, earthRadius } from "./similarity.js";

export const active = ["OPEN", "VERIFIED", "ASSIGNED", "IN_PROGRESS"];

async function indexPhotos(key) {
  const images = await query(
    "SELECT id,storage_path,perceptual_hash hash FROM complaint_images WHERE complaint_id=? ORDER BY id",
    [key],
  );
  const results = await Promise.allSettled(
    images.map(async (image) => {
      if (!image.hash) {
        image.hash = await imageHash(await original(image.storage_path));
        await query(
          "UPDATE complaint_images SET perceptual_hash=? WHERE id=? AND perceptual_hash IS NULL",
          [image.hash, image.id],
        );
      }
      return image;
    }),
  );
  return results.filter((r) => r.status === "fulfilled").map((r) => r.value);
}

async function scan(row, actor) {
  // Date and latitude range filters use existing indexes. Exact distance
  // is checked after fetching, including locations across the date line.
  const degrees = ((env.DUPLICATE_RADIUS_M / earthRadius) * 180) / Math.PI;
  const range = env.DUPLICATE_WINDOW_HOURS * 3600000;
  const time = row.created_at.getTime();
  let cursor = 0;
  while (true) {
    const batch = await query(
      `SELECT c.id,c.latitude,c.longitude,c.created_at FROM complaints c
      WHERE c.status IN (?,?,?,?) AND c.duplicate_of_id IS NULL AND c.id<>?
      AND c.created_at BETWEEN ? AND ? AND c.latitude BETWEEN ? AND ? AND c.id>?
      ORDER BY c.id LIMIT 200`,
      [
        ...active,
        row.id,
        new Date(time - range),
        new Date(time + range),
        Number(row.latitude) - degrees,
        Number(row.latitude) + degrees,
        cursor,
      ],
    );
    if (!batch.length) break;
    const photos = await query(
      `SELECT complaint_id,id,perceptual_hash hash FROM complaint_images
      WHERE complaint_id IN (${batch.map(() => "?")}) AND perceptual_hash IS NOT NULL ORDER BY id`,
      batch.map((c) => c.id),
    );
    for (const other of batch) {
      other.images = photos.filter((i) => i.complaint_id === other.id);
      const [a, b] = row.id < other.id ? [row, other] : [other, row];
      const m = bestMatch(a, b, env);
      if (!m) continue;
      await transaction(async (db) => {
        const locked = await query(
          "SELECT status,duplicate_of_id FROM complaints WHERE id IN (?,?) ORDER BY id FOR UPDATE",
          [a.id, b.id],
          db,
        );
        if (locked.some((c) => !active.includes(c.status) || c.duplicate_of_id))
          return;
        const [old] = await query(
          "SELECT id,verification_status,image_hash_distance FROM duplicate_matches WHERE complaint_id=? AND matched_complaint_id=? FOR UPDATE",
          [a.id, b.id],
          db,
        );
        if (
          old &&
          (old.verification_status !== "PENDING" ||
            old.image_hash_distance <= m.distance)
        )
          return;
        const values = [
          m.image,
          m.matchedImage,
          m.distance,
          (100 * (64 - m.distance)) / 64,
        ];
        if (old) {
          await query(
            "UPDATE duplicate_matches SET image_id=?,matched_image_id=?,image_hash_distance=?,similarity_score=? WHERE id=?",
            [...values, old.id],
            db,
          );
        } else {
          const { insertId } = await query(
            `INSERT INTO duplicate_matches(image_id,matched_image_id,image_hash_distance,similarity_score,complaint_id,matched_complaint_id,geographical_distance_m,time_difference_minutes,time_difference_seconds,verification_status)
          VALUES(?,?,?,?,?,?,?,?,?,'PENDING')`,
            [
              ...values,
              a.id,
              b.id,
              m.metres,
              Math.floor(m.seconds / 60),
              m.seconds,
            ],
            db,
          );
          await audit(
            db,
            actor,
            "DUPLICATE_FLAGGED",
            "duplicate_matches",
            insertId,
          );
        }
      });
    }
    if (batch.length < 200) break;
    cursor = batch.at(-1).id;
  }
}

export async function checkDuplicates(key, actor) {
  const row = await one(
    "SELECT id,latitude,longitude,created_at,status,duplicate_of_id FROM complaints WHERE id=?",
    [key],
  );
  const images = await indexPhotos(key);
  if (images.length && active.includes(row.status) && !row.duplicate_of_id)
    await scan({ ...row, images }, actor);
  const [{ n }] = await query(
    "SELECT COUNT(*) n FROM complaint_images WHERE complaint_id=?",
    [key],
  );
  const status = n && n === images.length ? "COMPLETED" : "FAILED";
  await query(
    "UPDATE complaints SET duplicate_check=?,updated_at=updated_at WHERE id=? AND duplicate_check<>'COMPLETED'",
    [status, key],
  );
  return status;
}
