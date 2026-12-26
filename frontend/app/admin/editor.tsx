"use client";
import { useState, useEffect, useRef } from "react";
import { useMember } from "../shell";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import {
  Bold,
  Italic,
  Underline,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Link,
  Code,
  Undo,
  Redo,
  ImagePlus,
  Trash,
  LucideIcon,
} from "lucide-react";
import {
  Asset,
  Blog,
  Score,
  api,
  Busy,
  Button,
  Notice,
  Content,
  count,
  Result,
} from "../common";
export default function Editor({
  id,
  moderation = false,
}: {
  id?: string;
  moderation?: boolean;
}) {
  const endpoint = moderation ? "/admin/blogs" : "/my-blogs";
  const [initial, set] = useState<Blog>(),
    [error, report] = useState("");
  useEffect(() => {
    if (id)
      api<Blog>(endpoint + "/" + id)
        .then(set)
        .catch((e) => report(e.message));
  }, [id, endpoint]);
  return id && !initial ? (
    error ? (
      <Notice value={error} />
    ) : (
      <Busy />
    )
  ) : (
    <Compose initial={initial} endpoint={endpoint} />
  );
}
function Compose({ initial, endpoint }: { initial?: Blog; endpoint: string }) {
  const { user, toast } = useMember();
  const uploads = user.uploads;
  const router = useRouter();
  const [data, set] = useState<Partial<Blog>>(initial || {}),
    [tags, tag] = useState(initial?.tags.join(", ") || ""),
    [score, show] = useState(initial?.detection),
    [busy, load] = useState(""),
    [error, report] = useState(""),
    [preview, toggle] = useState(false),
    [message, say] = useState("");
  const inline = useRef<HTMLInputElement>(null);
  const editor = useEditor({
    extensions: [StarterKit.configure({ link: { openOnClick: false } }), Image],
    immediatelyRender: false,
    content: initial?.content || "",
    onUpdate: ({ editor }) => {
      say("");
      if (normalize(editor.getHTML()) !== last.current) show(null);
    },
  });
  function normalize(html: string) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc
      .querySelectorAll("p,li,h1,h2,h3,br,hr,blockquote,pre")
      .forEach((n) => n.after(" "));
    return doc.body.textContent?.replace(/\s+/g, " ").trim();
  }
  const last = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (editor) last.current = normalize(editor.getHTML());
  }, [editor]);
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      words: count(e?.getText() || ""),
      image: e?.isActive("image"),
      marks: [
        "bold",
        "italic",
        "underline",
        ...[2, 3].map((n) => "heading " + n),
        "bulletList",
        "orderedList",
        "blockquote",
        "link",
        "codeBlock",
      ].filter((m) =>
        m.startsWith("heading ")
          ? e?.isActive("heading", { level: Number(m.slice(-1)) })
          : e?.isActive(m),
      ),
    }),
  });
  if (!editor) return <Busy />;
  const chain = () => editor.chain().focus();
  const tools: [string, LucideIcon, () => unknown][] = [
    ["bold", Bold, () => chain().toggleBold().run()],
    ["italic", Italic, () => chain().toggleItalic().run()],
    ["underline", Underline, () => chain().toggleUnderline().run()],
    ["heading 2", Heading2, () => chain().toggleHeading({ level: 2 }).run()],
    ["heading 3", Heading3, () => chain().toggleHeading({ level: 3 }).run()],
    ["bulletList", List, () => chain().toggleBulletList().run()],
    ["orderedList", ListOrdered, () => chain().toggleOrderedList().run()],
    ["blockquote", Quote, () => chain().toggleBlockquote().run()],
    [
      "link",
      Link,
      () => {
        const href = prompt(
          "Link URL (leave blank to remove)",
          editor.getAttributes("link").href || "https://",
        );
        if (href === null) return;
        const c = chain().extendMarkRange("link");
        if (!href) c.unsetLink().run();
        else if (!c.setLink({ href }).run()) report("Use a valid link.");
      },
    ],
    ["codeBlock", Code, () => chain().toggleCodeBlock().run()],
    ["Undo", Undo, () => chain().undo().run()],
    ["Redo", Redo, () => chain().redo().run()],
  ];
  if (uploads)
    tools.push([
      state?.image ? "Replace image" : "Insert image",
      ImagePlus,
      () => inline.current?.click(),
    ]);
  if (state?.image)
    tools.push(["Remove image", Trash, () => chain().deleteSelection().run()]);
  async function run(label: string, task: () => Promise<void>) {
    load(label);
    report("");
    say("");
    editor!.setEditable(false, false);
    try {
      await task();
    } catch (e) {
      report((e as Error).message);
    } finally {
      editor?.setEditable(true, false);
      load("");
    }
  }
  function upload(input: HTMLInputElement, cover: boolean) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    void run("Uploading", async () => {
      const form = new FormData();
      form.append("image", file);
      const image = await api<Asset>("/upload/image", form);
      if (cover) set({ ...data, coverImage: image });
      else if (editor!.isActive("image"))
        chain().updateAttributes("image", { src: image.secure_url }).run();
      else chain().setImage({ src: image.secure_url }).run();
    });
  }
  function save(status: string) {
    void run(
      status === "draft" ? "Saving" : "Checking and publishing",
      async () => {
        const post = await api<Blog>(
          data._id ? endpoint + "/" + data._id : "/blogs",
          {
            ...data,
            tags: tags
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean),
            content: editor!.getHTML(),
            status,
          },
          data._id ? "PUT" : "POST",
        );
        set(post);
        show(post.detection);
        last.current = normalize(post.content);
        say(status === "draft" ? "Draft saved" : "Published");
        toast(status === "published" ? "Article published" : "Draft saved");
        if (status === "published") router.replace("/");
        else if (!initial) router.replace("/my-blogs/" + post._id + "/edit");
      },
    );
  }
  const accept = "image/png,image/jpeg,image/webp";
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <h2 className="mr-auto">{initial ? "Edit blog" : "New blog"}</h2>
        <Button
          disabled={!!busy}
          variant="outline"
          onClick={() => toggle(!preview)}
        >
          {preview ? "Back to editor" : "Preview"}
        </Button>
        <Button
          disabled={!!busy}
          variant="outline"
          onClick={() => save("draft")}
        >
          Save Draft
        </Button>
        <Button disabled={!!busy} onClick={() => save("published")}>
          Publish
        </Button>
      </div>
      <Notice value={error} />
      <p role="status" className="mb-4">
        {busy ? busy + "…" : message}
      </p>
      {preview ? (
        <article>
          <div className="eyebrow">{data.category}</div>
          <h1>{data.title}</h1>
          <p>{data.description}</p>
          <small>{initial?.author || user.name}</small>
          {data.coverImage && (
            <img src={data.coverImage.secure_url} alt="Cover" />
          )}
          <Content html={editor.getHTML()} />
        </article>
      ) : (
        <fieldset className="split min-w-0" disabled={!!busy}>
          <div className="panel space-y-5">
            <label>
              Title
              <input
                value={data.title || ""}
                onChange={(e) => set({ ...data, title: e.target.value })}
              />
            </label>
            <label>
              Short description
              <textarea
                value={data.description || ""}
                onChange={(e) => set({ ...data, description: e.target.value })}
              />
            </label>
            <div className="toolbar">
              {tools.map(([name, Icon, action]) => (
                <button
                  key={name}
                  title={name}
                  aria-label={name}
                  aria-pressed={state?.marks.includes(name)}
                  onClick={() => action()}
                >
                  <Icon size={18} />
                </button>
              ))}
            </div>
            <input
              type="file"
              hidden
              ref={inline}
              accept={accept}
              onChange={(e) => upload(e.target, false)}
            />
            <EditorContent editor={editor} className="prose" />
            <small>{state?.words} words</small>
          </div>
          <aside className="space-y-5">
            <div className="panel space-y-4">
              <p>Author &middot; {initial?.author || user.name}</p>
              <label>
                Category
                <input
                  value={data.category || ""}
                  onChange={(e) => set({ ...data, category: e.target.value })}
                />
              </label>
              <label>
                Tags (comma separated)
                <input value={tags} onChange={(e) => tag(e.target.value)} />
              </label>
              {data.coverImage && (
                <>
                  <img alt="Cover preview" src={data.coverImage.secure_url} />
                  <button onClick={() => set({ ...data, coverImage: null })}>
                    Remove cover
                  </button>
                </>
              )}
              {uploads ? (
                <label>
                  {data.coverImage ? "Replace" : "Upload"} cover
                  <input
                    type="file"
                    accept={accept}
                    onChange={(e) => upload(e.target, true)}
                  />
                </label>
              ) : (
                <small>
                  Image uploads disabled. Configure Cloudinary to enable them.
                </small>
              )}
            </div>
            <Button
              onClick={() =>
                run("Analyzing", async () => {
                  if (score) {
                    say("Showing the current analysis.");
                    return;
                  }
                  const content = editor.getHTML();
                  show(
                    await api<Score>("/ai/detect", {
                      content,
                      text: editor.getText(),
                    }),
                  );
                  last.current = normalize(content);
                  say("Analysis complete. Save to keep the result.");
                })
              }
            >
              Check AI Content
            </Button>
            {score && <Result score={score} />}
          </aside>
        </fieldset>
      )}
    </>
  );
}
