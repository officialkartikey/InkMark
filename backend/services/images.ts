import multer from "multer";
import sharp from "sharp";
import { v2 as cloud } from "cloudinary";
import { Asset, Blog, Post, User } from "../models";
import { fail } from "../utils/error";
import { RequestHandler } from "express";
import "../config/env";
const {
  CLOUDINARY_CLOUD_NAME: cloud_name,
  CLOUDINARY_API_KEY: api_key,
  CLOUDINARY_API_SECRET: api_secret,
} = process.env;
export const enabled = !!(cloud_name && api_key && api_secret);
if (enabled) cloud.config({ cloud_name, api_key, api_secret });
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5242880, files: 1 },
}).single("image");
export const store: RequestHandler = async (req, res) => {
  if (!enabled) fail(503, "Cloudinary is not configured");
  if (!req.file?.buffer.length) fail(400, "Choose an image");
  const image = sharp(req.file.buffer, { limitInputPixels: 24000000 });
  const meta = await image.metadata().catch(() => fail(400, "Invalid image"));
  if (!["jpeg", "webp", "png"].includes(meta.format))
    fail(400, "Use JPEG, PNG or WebP");
  const buf = await image
    .rotate()
    .toBuffer()
    .catch(() => fail(400, "Invalid image"));
  const asset = await new Promise<object>((resolve, reject) =>
    cloud.uploader
      .upload_stream({ folder: "inkmark" }, (err, r) =>
        r
          ? resolve({ secure_url: r.secure_url, public_id: r.public_id })
          : reject(
              Object.assign(new Error("Cloudinary upload failed"), {
                status: 502,
              }),
            ),
      )
      .end(buf),
  );
  await Asset.create({ ...asset, ownerId: res.locals.user._id });
  res.status(201).json(asset);
};
export async function attach(
  post: Post,
  actor: { id: string; role: string },
  url?: string,
) {
  const urls = Array.from(
    post.content!.matchAll(/<img [^>]*?src="([^"]+)"/g),
    (m) => m[1],
  );
  if (urls.length !== (post.content!.match(/<img\b/g) || []).length)
    fail(400, "An inline image is invalid. Remove or replace it.");
  const all = [...new Set(url ? [url, ...urls] : urls)];
  const assets = await Asset.find({ secure_url: { $in: all } }).lean();
  if (
    actor.role !== "admin" &&
    assets.some((a) => String(a.ownerId) !== actor.id)
  )
    fail(403, "Choose an image from your own uploads.");
  if (assets.length !== all.length) fail(400, "Use uploaded images only");
  post.set({
    coverImage: assets.find((a) => a.secure_url === url) ?? null,
    images: assets.filter((a) => urls.includes(a.secure_url!)),
  });
}
export async function sweep(age = 86400000) {
  if (!enabled) return;
  for (const a of await Asset.find({
    createdAt: { $lt: new Date(Date.now() - age) },
  })) {
    if (
      await Blog.exists({
        $or: [
          { "coverImage.public_id": a.public_id },
          { "images.public_id": a.public_id },
        ],
      })
    )
      continue;
    if (await User.exists({ "profileImage.public_id": a.public_id })) continue;
    await cloud.uploader.destroy(a.public_id!);
    await a.deleteOne();
  }
}
