import multer from "multer";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { mkdir, open, rm, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { env } from "../config/env.js";
import { transaction } from "../repositories/database.js";
import { fail } from "./auth.js";
const root = resolve(env.UPLOAD_DIR);
const max = env.MAX_IMAGE_SIZE_MB * 1024 * 1024;
export function upload(field, count) {
  const parse = multer({
    storage: multer.memoryStorage(),
    limits: {
      files: count,
      fileSize: max + 1,
      fields: 10,
      fieldSize: 12000,
      parts: 15,
    },
  }).array(field, count);
  return (req, res, next) =>
    parse(req, res, (err) => {
      if (err || !req.files?.length || req.files.some((f) => f.size > max))
        return res.status(400).json({
          success: false,
          error:
            "Provide 1 to " +
            count +
            " photos, up to " +
            env.MAX_IMAGE_SIZE_MB +
            " MB each.",
        });
      next();
    });
}
async function clean(buffer) {
  try {
    // Reject other formats before invoking any image decoder.
    const prefix = buffer.subarray(0, 8).toString("hex");
    if (
      !prefix.startsWith("ffd8ff") &&
      prefix !== "89504e470d0a1a0a" &&
      !(
        prefix.startsWith("52494646") &&
        buffer.subarray(8, 12).toString("hex") === "57454250"
      )
    )
      throw Error();
    const decoder = sharp(buffer, {
      limitInputPixels: 20000000,
      failOn: "warning",
    });
    const info = await decoder.metadata();
    if (
      !["jpeg", "png", "webp"].includes(info.format) ||
      info.width > 9000 ||
      info.height > 9000 ||
      info.pages > 1
    )
      throw Error();
    return await decoder
      .rotate()
      .resize(2400, 2400, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    fail(
      400,
      "Use a valid still JPEG, PNG or WebP up to 20 megapixels and 9000 pixels per side.",
    );
  }
}
export async function withPhotos(files, folder, work) {
  const saved = [];
  try {
    await mkdir(resolve(root, folder), { recursive: true, mode: 0o700 });
    for (const f of files) {
      const { data, info } = await clean(f.buffer);
      const path = folder + "/" + randomUUID() + ".webp";
      const handle = await open(resolve(root, path), "wx", 0o600);
      saved.push([path, data.length, info.width, info.height]);
      try {
        await handle.writeFile(data);
      } finally {
        await handle.close();
      }
    }
    return await transaction((db) => work(db, saved));
  } catch (e) {
    await Promise.all(
      saved.map(([path]) => rm(resolve(root, path), { force: true })),
    );
    throw e;
  }
}
export async function photo(res, row) {
  if (
    !row ||
    !/^(complaints|task-evidence|annotations|recycling)\/[a-f0-9-]{36}\.webp$/.test(
      row.storage_path,
    )
  )
    fail(404, "Photo unavailable");
  const data = await readFile(resolve(root, row.storage_path)).catch(() =>
    fail(404, "Photo unavailable"),
  );
  res.type("image/webp").send(data);
}

export async function original(path) {
  if (!/^complaints\/[a-f0-9-]{36}\.webp$/.test(path)) throw Error();
  return readFile(resolve(root, path));
}
export async function discard(path) {
  if (/^annotations\/[a-f0-9-]{36}\.webp$/.test(path))
    await rm(resolve(root, path), { force: true }).catch(() => {});
}
export async function annotate(bytes, { width, height }, objects) {
  const font = Math.max(10, Math.round(width / 45));
  const shapes = objects
    .map(({ bounding_box: { x1, x2, y1, y2 }, class_name, confidence }) => {
      const y = Math.max(font, y1);
      return `<rect x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" fill="none" stroke="#00ffaa" stroke-width="2"/><text x="${Math.max(0, Math.min(x1, width - font * 10))}" y="${y}" font-size="${font}" stroke="black" stroke-width="0.6" fill="white">${class_name} ${Math.round(confidence * 100)}%</text>`;
    })
    .join("");
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${shapes}</svg>`,
  );
  const data = await sharp(bytes)
    .composite([{ input: svg }])
    .webp()
    .toBuffer();
  const path = "annotations/" + randomUUID() + ".webp";
  await mkdir(resolve(root, "annotations"), { recursive: true, mode: 0o700 });
  const handle = await open(resolve(root, path), "wx", 0o600);
  try {
    await handle.writeFile(data);
  } catch (e) {
    await discard(path);
    throw e;
  } finally {
    await handle.close();
  }
  return path;
}
