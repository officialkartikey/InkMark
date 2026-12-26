import { Router } from "express";
import { auth } from "../middleware/auth";
import { Blog, User } from "../models";
import { find, save, commit, present } from "../controllers/blogs";
import { fail } from "../utils/error";
import { upload, store } from "../services/images";
import { check, detect, valid, textInput } from "../services/detection";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";

export const api = Router();
api.use(auth);
api.use("/admin", (_, res, next) => {
  res.locals.moderation = true;
  next();
});
api.post(["/upload/image", "/admin/upload/image"], upload, store);
api.post(
  ["/ai/detect", "/admin/detect-ai"],
  rateLimit({
    windowMs: 60000,
    limit: 6,
    keyGenerator: (_, res) => res.locals.user.id,
    message: { error: "Please wait a minute before another analysis." },
  }),
  async (req, res) => {
    if (req.body?.content !== undefined || res.locals.moderation) {
      const html = z
        .string()
        .max(250000)
        .parse(req.body?.content ?? req.body?.text);
      res.json(
        await check(html, res.locals.user.id, req.body?.content == null),
      );
    } else res.json(await detect(textInput.parse(req.body?.text)));
  },
);
api.get("/blogs/:slug/ai-score", async (req, res) => {
  const post = await Blog.findOne({
    slug: req.params.slug,
    status: "published",
  });
  if (!post || !valid(post))
    fail(404, "Analysis unavailable for this article.");
  if (
    req.query.updatedAt &&
    post.updatedAt.toISOString() !== req.query.updatedAt
  )
    fail(409, "This article changed. Reload before checking its score.");
  res.json(post.detection);
});
const lists = ["/my-blogs", "/admin/blogs"];
const items = lists.map((p) => p + "/:id");
api.get(lists, async (_, res) => {
  const posts = await Blog.find(
    res.locals.moderation ? {} : { authorId: res.locals.user._id },
  )
    .select("-images -detection.chunkResults")
    .sort("-updatedAt");
  res.json(await present(posts, "list"));
});
api.get(items, async (req, res) => {
  res.json((await present([await find(req.params.id, res)], "detail"))[0]);
});
api.post(["/blogs", "/admin/blogs"], save);
api.put(items, save);
api.delete(items, async (req, res) => {
  const post = await find(req.params.id, res);
  await post.deleteOne();
  res.json({ ok: true });
});
for (const action of ["publish", "unpublish"])
  api.post(
    items.map((p) => p + "/" + action),
    async (req, res) => {
      const post = await find(req.params.id, res);
      post.status = action === "publish" ? "published" : "draft";
      await commit(post, res.locals.user.id);
      res.json((await present([post], "detail"))[0]);
    },
  );
api.get("/blogs", async (req, res) => {
  const q = String(req.query.q || "")
    .trim()
    .slice(0, 100);
  const term = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const status = "published";
  const blogs = await Blog.find({
    status,
    ...(req.query.category ? { category: String(req.query.category) } : {}),
    ...(q
      ? {
          $or: [
            ...["title", "description", "tags", "content"].map((k) => ({
              [k]: term,
            })),
            {
              authorId: {
                $in: await User.find({ name: term }).distinct("_id"),
              },
            },
          ],
        }
      : {}),
  })
    .select("-images -detection")
    .sort("-publishedAt");
  res.json({
    blogs: await present(blogs, "feed"),
    categories: await Blog.distinct("category", { status }),
  });
});
api.get("/blogs/:slug", async (req, res) => {
  const post =
    (await Blog.findOne({ slug: req.params.slug, status: "published" }).select(
      "-detection",
    )) ?? fail(404, "Article not found");
  res.json((await present([post], "reader"))[0]);
});
