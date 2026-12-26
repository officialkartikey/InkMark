import { Blog, Post, User } from "../models";
import { fail } from "../utils/error";
import { input } from "../validators/blog";
import { randomUUID } from "crypto";
import { RequestHandler, Response } from "express";
import { refresh, valid, plain } from "../services/detection";
import { attach } from "../services/images";

export async function find(id: unknown, res: Response) {
  if (typeof id !== "string" || !/^[a-f0-9]{24}$/i.test(id))
    fail(404, "Article not found");
  const post = (await Blog.findById(id)) ?? fail(404, "Article not found");
  const actor = res.locals.user;
  if (
    !post.authorId.equals(actor._id) &&
    !(actor.role === "admin" && res.locals.moderation)
  )
    fail(403, "Only the owner can manage this article.");
  return post;
}
// Join current account details without exposing email or profile settings.
export async function present(
  posts: Post[],
  mode: "feed" | "list" | "detail" | "reader",
) {
  const users = await User.find({ _id: { $in: posts.map((p) => p.authorId) } })
    .select("name profileImage")
    .lean();
  const authors = new Map(users.map((u) => [String(u._id), u]));
  return posts.map((p) => {
    const user = authors.get(String(p.authorId));
    return {
      ...p.toObject(),
      author: user?.name ?? p.author,
      authorImage: user?.profileImage,
      readingTime: Math.max(
        1,
        Math.ceil(plain(p.content || "").split(/\s+/).length / 220),
      ),
      content: mode === "reader" || mode === "detail" ? p.content : undefined,
      detection:
        mode === "reader" || mode === "feed"
          ? undefined
          : valid(p)
            ? p.detection
            : null,
    };
  });
}
export const save: RequestHandler = async (req, res) => {
  const actor = res.locals.user;
  const existing = req.params.id ? await find(req.params.id, res) : null;
  const data = input.parse(req.body);
  const post =
    existing ??
    new Blog({
      authorId: actor._id,
      author: actor.name,
      slug:
        (data.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "article") +
        "-" +
        randomUUID().slice(0, 8),
    });
  post.set(data);
  await attach(post, actor, data.coverImage?.secure_url);
  await commit(post, actor.id);
  res.status(existing ? 200 : 201).json((await present([post], "detail"))[0]);
};
export async function commit(post: Post, actorId: string) {
  await refresh(post, actorId);
  post.publishedAt =
    post.status === "published" ? (post.publishedAt ?? new Date()) : null;
  await post.save();
}
