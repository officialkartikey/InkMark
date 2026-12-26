"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { PenLine, Trash2 } from "lucide-react";
import { useMember } from "./shell";
import { api, Busy, Button, Blog, Content, date, Notice } from "./common";
export default function Library({
  manage = true,
  personal = false,
}: {
  manage?: boolean;
  personal?: boolean;
}) {
  const endpoint = personal ? "/my-blogs" : "/admin/blogs";
  const edit = (p: Blog) =>
    personal ? "/my-blogs/" + p._id + "/edit" : "/admin/edit/" + p._id;
  const { toast } = useMember();
  const [view, preview] = useState<Blog>();
  async function open(p: Blog) {
    try {
      preview(await api<Blog>(endpoint + "/" + p._id));
    } catch (e) {
      report((e as Error).message);
    }
  }
  const [posts, set] = useState<Blog[]>(),
    [q, search] = useState(""),
    [status, filter] = useState(""),
    [error, report] = useState(""),
    [busy, load] = useState(false);
  async function refresh() {
    set(await api<Blog[]>(endpoint));
  }
  useEffect(() => {
    refresh().catch((e) => report(e.message));
  }, []);
  if (!posts) return error ? <Notice value={error} /> : <Busy />;
  const scores = posts.flatMap((p) =>
      p.detection ? [p.detection.aiScore] : [],
    ),
    published = posts.filter((p) => p.status === "published").length;
  const list = manage
    ? posts.filter(
        (p) =>
          (!status || status === p.status) &&
          [p.title, p.category, p.author, p.tags.join(" ")]
            .join(" ")
            .toLowerCase()
            .includes(q.toLowerCase()),
      )
    : posts.slice(0, 5);
  async function act(p: Blog, action: string) {
    if (
      action === "delete" &&
      !confirm("Permanently delete “" + p.title + "”?")
    )
      return;
    load(true);
    report("");
    try {
      await api(
        endpoint + "/" + p._id + (action === "delete" ? "" : "/" + action),
        undefined,
        action === "delete" ? "DELETE" : "POST",
      );
      await refresh();
      toast(
        action === "delete"
          ? "Article deleted"
          : action === "publish"
            ? "Article published"
            : "Moved to drafts",
      );
    } catch (e) {
      report((e as Error).message);
    } finally {
      load(false);
    }
  }
  if (view)
    return (
      <article>
        <Button variant="outline" onClick={() => preview(undefined)}>
          Back to list
        </Button>
        <h1>{view.title}</h1>
        <p>{view.description}</p>
        <small>
          {view.author} &middot; {view.status}
        </small>
        {view.coverImage && (
          <img src={view.coverImage.secure_url} alt="Cover" />
        )}
        <Content html={view.content} />
      </article>
    );
  return (
    <>
      <div className="eyebrow">Editorial studio</div>
      <div className="flex items-center gap-4 justify-between flex-wrap mb-5">
        <h1>{personal ? "My Blogs" : manage ? "Manage blogs" : "Dashboard"}</h1>
        {personal && (
          <Button asChild>
            <Link href="/create-blog">+ Create Blog</Link>
          </Button>
        )}
      </div>
      {manage ? (
        <div className="flex gap-4 mb-5">
          <input
            aria-label="Search blogs"
            placeholder="Search blogs"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <select
            className="max-w-36"
            aria-label="Status"
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All statuses</option>
            <option>published</option>
            <option>draft</option>
          </select>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-10">
            {Object.entries({
              "Total blogs": posts.length,
              Published: published,
              Drafts: posts.length - published,
              Analyzed: scores.length,
              "Average AI": scores.length
                ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(
                    1,
                  ) + "%"
                : "—",
            }).map(([label, n]) => (
              <div key={label} className="panel">
                {label}
                <div className="metric text-4xl">{n}</div>
              </div>
            ))}
          </div>
          <h2>Recently updated</h2>
        </>
      )}
      <Notice value={error} />
      {busy && <Busy />}
      {!list.length && <p className="py-8">No articles to display.</p>}
      {list.map((p) => (
        <div
          key={p._id}
          className="flex gap-4 items-center flex-wrap py-5 border-b border-stone-300"
        >
          <div className="flex-1 min-w-48">
            <Link href={edit(p)}>
              <h3>{p.title}</h3>
            </Link>
            <small>
              {p.author} &middot; Created {date(p.createdAt)} &middot; Updated{" "}
              {date(p.updatedAt)} · {p.status} ·{" "}
              {p.detection ? p.detection.aiScore + "% AI" : "Unanalyzed"}
            </small>
          </div>
          {p.status === "published" ? (
            <Link href={"/blogs/" + p.slug}>View blog</Link>
          ) : (
            <button onClick={() => open(p)}>View draft</button>
          )}
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              act(p, p.status === "draft" ? "publish" : "unpublish")
            }
          >
            {p.status === "draft" ? "Publish" : "Unpublish"}
          </Button>
          <Link className="icon" aria-label="Edit" href={edit(p)}>
            <PenLine size={19} />
          </Link>
          <button
            className="icon"
            disabled={busy}
            aria-label="Delete"
            onClick={() => act(p, "delete")}
          >
            <Trash2 size={19} />
          </button>
        </div>
      ))}
    </>
  );
}
