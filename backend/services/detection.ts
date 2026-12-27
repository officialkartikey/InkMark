import { createHash } from "node:crypto";
import { decodeHTML } from "entities";
import { z } from "zod";
import { env } from "../config/env";
import { fail } from "../utils/error";
import { Post } from "../models";
import { clean } from "../validators/blog";

const model = "desklib/ai-text-detector-v1.01";
const percent = z.number().min(0).max(100);
const result = z
  .object({
    aiScore: percent,
    humanScore: percent,
    classification: z.enum(["Likely AI-generated", "Likely human-written"]),
    model: z.literal(model),
    analyzedAt: z.iso.datetime({ offset: true }),
    totalChunks: z.number().int().positive(),
    chunks: z
      .array(
        z.object({
          index: z.number(),
          tokenCount: z.number(),
          aiScore: percent,
        }),
      )
      .min(1),
  })
  .refine(
    (s) =>
      s.chunks.length === s.totalChunks &&
      Math.abs(s.aiScore + s.humanScore - 100) < 0.001 &&
      s.chunks.every(
        (c, i) =>
          c.index === i + 1 &&
          Number.isInteger(c.tokenCount) &&
          c.tokenCount > 0,
      ),
  );
export const textInput = z
  .string()
  .trim()
  .min(1, "Enter some text")
  .max(30000, "Use at most 30,000 characters");
export function plain(html: string) {
  return decodeHTML(
    clean(html)
      .replace(/<\/?(?:p|br|h[1-6]|li|blockquote|pre|hr)\b[^>]*>/gi, " ")
      .replace(/<[^>]*>/g, ""),
  )
    .replace(/\s+/g, " ")
    .trim();
}
function hash(text: string) {
  return createHash("sha256").update(text).digest("hex");
}
export async function detect(text: string, editor = false) {
  textInput.parse(text);
  try {
    if (!env.AI_SERVICE_KEY) fail(503, "AI service configuration error.");
    const url = new URL(env.AI_SERVICE_URL);
    url.pathname = url.pathname.replace(/\/+$/, "").replace(/\/detect$/, "") + "/detect";
    const response = await fetch(url, {
      method: "POST",
      redirect: "error",
      headers: { "x-api-key": env.AI_SERVICE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(env.AI_SERVICE_TIMEOUT_MS),
    });
    if (response.status === 401 || response.status === 403)
      fail(503, "AI service authentication failed.");
    if (response.status === 422) fail(400, "Provide analyzable article text.");
    if (response.ok) return result.parse(await response.json());
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError")
      fail(504, "AI analysis timed out. Retry shortly.");
    if (error instanceof Error && "status" in error &&
        (error.status === 400 || error.status === 503)) throw error;
  }
  return fail(
    503,
    "AI analysis is unavailable or busy. Retry shortly." +
      (editor ? " You can still save a draft." : ""),
  );
}
// Retain only verified editor results per account, never the submitted text.
async function analyze(text: string) {
  const { chunks, ...rest } = await detect(text, true);
  return { ...rest, chunkResults: chunks, contentHash: hash(text) };
}
const recent = new Map<string, Awaited<ReturnType<typeof analyze>>>();
export async function check(html: string, actorId: string, isText = false) {
  const text = isText ? html.replace(/\s+/g, " ").trim() : plain(html);
  const key = actorId + ":" + hash(text);
  const score = recent.get(key) ?? (await analyze(text));
  if (recent.size >= 100) recent.delete(recent.keys().next().value!);
  recent.set(key, score);
  return score;
}
export function valid(post: Post) {
  return (
    post.detection?.model === model &&
    post.detection.contentHash === hash(plain(post.content!))
  );
}
export async function refresh(post: Post, actorId: string) {
  if (valid(post)) return;
  const text = plain(post.content!);
  const stored = recent.get(actorId + ":" + hash(text));
  post.set(
    "detection",
    stored ?? (post.status === "published" ? await analyze(text) : null),
  );
}
