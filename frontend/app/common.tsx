"use client";
import { useEffect, useState } from "react";
import DOMPurify from "dompurify";
import { Button } from "./ui/button";
import { LoaderCircle } from "lucide-react";
export { Button };
export type Asset = { secure_url: string; public_id: string };
type Chunk = { index: number; tokenCount: number; aiScore: number };
export type Score = {
  aiScore: number;
  humanScore: number;
  model: string;
  analyzedAt: string;
  classification: string;
  chunks?: Chunk[];
  chunkResults?: Chunk[];
};
export type Blog = {
  _id: string;
  title: string;
  author: string;
  authorId: string;
  authorImage?: Asset | null;
  createdAt: string;
  readingTime: number;
  description: string;
  category: string;
  content: string;
  tags: string[];
  coverImage?: Asset | null;
  status: "draft" | "published";
  slug: string;
  publishedAt: string;
  updatedAt: string;
  detection?: Score | null;
};
export const base =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
new URL(base);
export async function api<T>(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
  signal?: AbortSignal,
): Promise<T> {
  const form = body instanceof FormData;
  const res = await fetch(base + path, {
    method,
    signal,
    credentials: "include",
    cache: "no-store",
    headers: form || !body ? {} : { "Content-Type": "application/json" },
    body: form ? body : JSON.stringify(body),
  }).catch(() => {
    throw Error("Cannot reach Inkmark. Check the API connection.");
  });
  const data = await res.json().catch(() => {
    throw Error("Invalid response from Inkmark. Check the API URL.");
  });
  if (
    res.status === 401 &&
    !path.startsWith("/auth/") &&
    typeof window !== "undefined"
  )
    location.replace("/login");
  if (!res.ok)
    throw Object.assign(Error(data.error || "Request failed"), {
      status: res.status,
    });
  return data;
}
export const date = (value: string) =>
  new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export const count = (text: string) =>
  text.trim() ? text.trim().split(/\s+/).length : 0;
export function Busy() {
  return (
    <span className="inline-flex items-center gap-2 py-4" role="status">
      <LoaderCircle className="animate-spin" size={18} /> Working…
    </span>
  );
}
export function Notice({ value }: { value: string }) {
  return value ? (
    <p role="alert" className="my-4 rounded-xl bg-red-50 p-4 text-red-900">
      {value}
    </p>
  ) : null;
}
export function Result({ score: s }: { score: Score }) {
  const chunks = s.chunks || s.chunkResults || [];
  return (
    <div className="panel space-y-4" aria-live="polite">
      <div className="eyebrow">Analysis result</div>
      <div
        className="ringChart"
        style={{
          background: "conic-gradient(#bd4826 " + s.aiScore + "%,#a6c9b8 0)",
        }}
      >
        <strong>
          {s.aiScore}%<small>AI estimate</small>
        </strong>
      </div>
      <h3>{s.classification}</h3>
      <p>
        AI-generated <b className="float-right">{s.aiScore}%</b>
      </p>
      <p>
        Human-written <b className="float-right">{s.humanScore}%</b>
      </p>
      {chunks.length > 1 && (
        <details>
          <summary>{chunks.length} text chunks</summary>
          {chunks.map((c) => (
            <p key={c.index}>
              #{c.index} · {c.tokenCount} tokens <b>{c.aiScore}% AI</b>
            </p>
          ))}
        </details>
      )}
      <small>
        {s.model} · {date(s.analyzedAt)}
      </small>
      <small>
        AI detection scores are estimates and may be inaccurate. They should not
        be considered definitive proof of authorship.
      </small>
    </div>
  );
}
export function Content({ html }: { html: string }) {
  const [safe, set] = useState("");
  useEffect(
    () => set(DOMPurify.sanitize(html, { USE_PROFILES: { html: true } })),
    [html],
  );
  return <div className="prose" dangerouslySetInnerHTML={{ __html: safe }} />;
}
export function Cover({ post }: { post: Partial<Blog> }) {
  const n = Array.from(post.title || "").reduce(
    (a, b) => a + b.charCodeAt(0),
    0,
  );
  return post.coverImage ? (
    <img className="art" alt="" src={post.coverImage.secure_url} />
  ) : (
    <img
      className="art"
      alt=""
      style={{
        filter: "hue-rotate(" + [0, 155, 305, 38][n % 4] + "deg)",
        transform: n % 3 ? "" : "scaleX(-1)",
      }}
      src="/coast.svg"
    />
  );
}
