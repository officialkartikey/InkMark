"use client";
import { Avatar } from "../../shell";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  api,
  Blog,
  Button,
  Cover,
  Content,
  date,
  Score,
  Notice,
  Busy,
  Result,
} from "../../common";
export default function Article() {
  const { slug } = useParams();
  return <Reading key={String(slug)} slug={String(slug)} />;
}
function Reading({ slug }: { slug: string }) {
  const [post, set] = useState<Blog>(),
    [score, show] = useState<Score>(),
    [error, report] = useState(""),
    [busy, load] = useState(false);
  const path = "/blogs/" + slug;
  useEffect(() => {
    api<Blog>(path)
      .then(set)
      .catch((e) => report(e.message));
  }, [path]);
  if (!post) return error ? <Notice value={error} /> : <Busy />;
  return (
    <article>
      <div className="eyebrow">{post.category}</div>
      <h1>{post.title}</h1>
      <p className="lead">{post.description}</p>
      <small className="byline">
        <Avatar name={post.author} image={post.authorImage} />
        {post.author} &middot; {post.readingTime} min read ·{" "}
        {date(post.publishedAt)}
      </small>
      <div className="frame my-8">
        <Cover post={post} />
      </div>
      <Content html={post.content} />
      <p className="my-7">{post.tags.map((t) => "#" + t).join("  ")}</p>
      <Button
        disabled={busy}
        onClick={async () => {
          load(true);
          show(undefined);
          report("");
          try {
            show(
              await api<Score>(
                path +
                  "/ai-score?updatedAt=" +
                  encodeURIComponent(post.updatedAt),
              ),
            );
          } catch (e) {
            report((e as Error).message);
          } finally {
            load(false);
          }
        }}
      >
        {busy ? "Checking…" : "Check AI Content"}
      </Button>
      <Notice value={error} />
      {score && <Result score={score} />}
    </article>
  );
}
