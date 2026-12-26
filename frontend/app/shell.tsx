"use client";
import { useState, useEffect, useContext, createContext, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Feather,
  House,
  ScanText,
  Library,
  UserRound,
  LogOut,
  Plus,
  Menu,
  ChevronDown,
  Shield,
  BookOpen,
  X,
} from "lucide-react";
import { api, Asset, Busy, Notice } from "./common";
export type Member = {
  _id: string;
  name: string;
  email: string;
  role: "admin" | "user";
  uploads: boolean;
  bio?: string;
  profileImage?: Asset | null;
  createdAt: string;
};
const Context = createContext<{
  user: Member;
  update: (u: Member) => void;
  toast: (message: string) => void;
} | null>(null);
export const useMember = () => useContext(Context)!;
export function Avatar({
  name,
  image,
}: {
  name: string;
  image?: Asset | null;
}) {
  return image ? (
    <img className="avatar" src={image.secure_url} alt="" />
  ) : (
    <span aria-hidden className="avatar">
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
export function Logo() {
  return (
    <Link className="logo" href="/">
      <Feather />
      Inkmark
    </Link>
  );
}
export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    router = useRouter();
  const [user, update] = useState<Member>(),
    [error, report] = useState(""),
    [open, toggle] = useState(false),
    [message, toast] = useState("");
  const dropdown = useRef<HTMLDetailsElement>(null);
  const entry = path === "/login" || path === "/register";
  useEffect(() => {
    toggle(false);
    if (dropdown.current) dropdown.current.open = false;
  }, [path]);
  useEffect(() => {
    const close = (e: Event) => {
      if (dropdown.current && !dropdown.current.contains(e.target as Node))
        dropdown.current.open = false;
    };
    document.addEventListener("click", close);
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        toggle(false);
        if (dropdown.current) dropdown.current.open = false;
      }
    };
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", onEscape);
    };
  }, []);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => toast(""), 3600);
      return () => clearTimeout(t);
    }
  }, [message]);
  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const member = await api<Member>("/auth/me");
        if (!current) return;
        if (entry) router.replace("/");
        else {
          update(member);
          report("");
        }
      } catch (e) {
        if (!current) return;
        if ((e as { status?: number }).status === 401) {
          update(undefined);
          if (!entry) router.replace("/login");
        } else report((e as Error).message);
      }
    }
    void load();
    function refresh() {
      if (document.visibilityState === "visible") void load();
    }
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      current = false;
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [entry, router]);
  const denied = path.startsWith("/admin") && user?.role === "user";
  useEffect(() => {
    if (denied) router.replace("/");
  }, [denied, router]);
  if (entry) return <main>{children}</main>;
  if (!user || denied)
    return (
      <main className="wrap">
        {error ? (
          <>
            <Notice value={error} />
            <button onClick={() => location.reload()}>Retry</button>
          </>
        ) : (
          <Busy />
        )}
      </main>
    );
  async function logout() {
    try {
      await api("/auth/logout", {});
      location.replace("/login");
    } catch (e) {
      report((e as Error).message);
    }
  }
  const links = [
    ["Home", "/", House],
    ["All Blogs", "/blogs", BookOpen],
    ["AI Detector", "/ai-detector", ScanText],
    ["My Blogs", "/my-blogs", Library],
    ["My Profile", "/profile", UserRound],
    ["Admin", "/admin", Shield],
  ] as const;
  return (
    <Context.Provider value={{ user, update, toast }}>
      <div className="workspace" key={user._id}>
        {open && (
          <button
            className="shade"
            aria-label="Dismiss navigation"
            onClick={() => toggle(false)}
          />
        )}
        <aside
          className={"rail " + (open ? "open" : "")}
          onClick={() => toggle(false)}
        >
          <Logo />
          <Link href="/create-blog" className="compose">
            <Plus size={18} /> Create Blog
          </Link>
          <nav>
            {links.map(([title, url, Icon]) =>
              url === "/admin" && user.role !== "admin" ? null : (
                <Link
                  key={url}
                  href={url}
                  aria-current={path === url ? "page" : undefined}
                >
                  <Icon size={19} />
                  {title}
                </Link>
              ),
            )}
          </nav>
          <button className="mt-auto" onClick={logout}>
            <LogOut size={18} />
            Logout
          </button>
        </aside>
        <div className="min-w-0">
          <header className="bar">
            <button
              aria-label="Menu"
              aria-expanded={open}
              className="hamburger"
              onClick={() => toggle(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
            <div className="mobileLogo">
              <Logo />
            </div>
            <span className="eyebrow sectionName">
              {path === "/"
                ? "The reading room"
                : links.find((l) => l[1] === path)?.[0] || "Inkmark"}
            </span>
            <details ref={dropdown} className="profilemenu">
              <summary>
                <Avatar name={user.name} image={user.profileImage} />
                <span>{user.name}</span>
                <ChevronDown size={16} />
              </summary>
              <div
                onClick={() => {
                  if (dropdown.current) dropdown.current.open = false;
                }}
              >
                <Link href="/profile">My Profile</Link>
                <Link href="/my-blogs">My Blogs</Link>
                <button onClick={logout}>Logout</button>
              </div>
            </details>
          </header>
          <main className="wrap">
            <Notice value={error} />
            {children}
          </main>
        </div>
        {message && (
          <div role="status" className="toast">
            {message}
          </div>
        )}
      </div>
    </Context.Provider>
  );
}
