"use client";
import { useParams } from "next/navigation";
import Link from "next/link";
import Library from "../../library";
import Editor from "../editor";
export default function Admin() {
  const { path = [] } = useParams<{ path?: string[] }>(),
    [page, id] = path;
  return (
    <>
      <div className="flex flex-wrap gap-5 mb-8">
        <Link href="/admin">Dashboard</Link>
        <Link href="/admin/blogs">Manage blogs</Link>
        <Link href="/create-blog">+ Create Blog</Link>
      </div>
      {page === "edit" || page === "new" ? (
        <Editor id={id} key={id || "new"} moderation />
      ) : (
        <Library key={page || "dashboard"} manage={page === "blogs"} />
      )}
    </>
  );
}
