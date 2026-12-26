"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ArrowRight, Search } from "lucide-react";
import { api, Blog, Cover, date, Notice, Busy } from "./common";
import { Avatar } from "./shell";
import { Result, Score } from "./common";
import { ScanText } from "lucide-react";
function Card({ post: b, hero = false }: { post: Blog; hero?: boolean }) {
  const [score, show] = useState<Score>(),
    [error, report] = useState(""),
    [busy, load] = useState(false);
  const href = "/blogs/" + b.slug;
  async function check() {
    if (score) {
      show(undefined);
      return;
    }
    load(true);
    report("");
    try {
      show(
        await api<Score>(
          href + "/ai-score?updatedAt=" + encodeURIComponent(b.updatedAt),
        ),
      );
    } catch (e) {
      report((e as Error).message);
    } finally {
      load(false);
    }
  }
  return (
    <div className={hero ? "hero" : "card"}>
      <Link className="frame" href={href} aria-label={"Read " + b.title}>
        <Cover post={b} />
      </Link>
      <div>
        <div className="eyebrow">
          {hero ? "Featured story / " : ""}
          {b.category}
        </div>
        {hero ? (
          <h1>
            <Link href={href}>{b.title}</Link>
          </h1>
        ) : (
          <h3>
            <Link href={href}>
              {b.title} <ArrowUpRight size={19} />
            </Link>
          </h3>
        )}
        <p>{b.description}</p>
        <small className="byline">
          <Avatar name={b.author} image={b.authorImage} />
          {b.author} &middot; {date(b.publishedAt)} &middot; {b.readingTime} min
          read
        </small>
        <div className="actions">
          <Link href={href}>
            Read Blog <ArrowRight size={16} />
          </Link>
          <button disabled={busy} onClick={check}>
            <ScanText size={16} />
            {busy ? "Checking..." : score ? "Hide score" : "Check AI Score"}
          </button>
        </div>
        <Notice value={error} />
        {score && (
          <div className="mt-4">
            <Result score={score} />
          </div>
        )}
      </div>
    </div>
  );
}
export default function Journal({ archive = false }: { archive?: boolean }) {
  const [data, set] = useState<{ blogs: Blog[]; categories: string[] }>(),
    [q, query] = useState(""),
    [category, filter] = useState(""),
    [error, report] = useState(""),
    [loading, load] = useState(true);
  useEffect(() => {
    const ac = new AbortController();
    load(true);
    report("");
    const timer = setTimeout(
      () =>
        api<NonNullable<typeof data>>(
          "/blogs?" + new URLSearchParams({ q, category }),
          undefined,
          "GET",
          ac.signal,
        )
          .then(set)
          .catch((e) => {
            if (!ac.signal.aborted) report(e.message);
          })
          .finally(() => {
            if (!ac.signal.aborted) load(false);
          }),
      200,
    );
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [q, category]);
  const posts = data?.blogs || [],
    hero = !loading && !error && !archive && !q && !category && posts[0];
  return (
    <>
      {hero && <Card post={hero} hero />}
      <div className="flex flex-wrap items-center justify-between gap-5 mb-6">
        <h2>
          {archive
            ? "All blogs"
            : q || category
              ? "Search results"
              : hero && posts.length === 1
                ? "Browse articles"
                : "Recent articles"}
        </h2>
        <label className="search">
          <Search size={18} />
          <input
            type="search"
            placeholder="Search articles…"
            aria-label="Search articles"
            value={q}
            onChange={(e) => query(e.target.value)}
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-2 mb-8">
        {["", ...(data?.categories || [])].map((c) => (
          <button
            key={c}
            className="chip"
            aria-pressed={c === category}
            onClick={() => filter(c)}
          >
            {c || "All"}
          </button>
        ))}
      </div>
      {loading ? (
        <Busy />
      ) : error ? (
        <Notice value={error} />
      ) : !posts.length ? (
        <div className="empty">
          <img alt="" src="/coast.svg" />
          <div>
            <h2>
              {q || category
                ? "No matching stories"
                : "The first issue is on its way."}
            </h2>
            {q || category ? (
              <button
                onClick={() => {
                  query("");
                  filter("");
                }}
              >
                Clear filters
              </button>
            ) : (
              <Link href="/ai-detector">Explore the AI content detector ↗</Link>
            )}
          </div>
        </div>
      ) : (
        <div className="grid gap-8 md:grid-cols-2 xl:grid-cols-3">
          {posts.slice(hero ? 1 : 0).map((b) => (
            <Card key={b._id + b.updatedAt} post={b} />
          ))}
        </div>
      )}
    </>
  );
}
