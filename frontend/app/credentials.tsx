"use client";
import { useState } from "react";
import Link from "next/link";
import { Button, Notice, api } from "./common";
import { Logo } from "./shell";
export default function Credentials({
  register = false,
}: {
  register?: boolean;
}) {
  const [busy, load] = useState(false),
    [error, report] = useState("");
  return (
    <div className="entry">
      <section>
        <Logo />
        <form
          method="post"
          className="space-y-5"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            if (register && data.password !== data.confirmPassword)
              return report("Passwords must match.");
            load(true);
            report("");
            const controller = new AbortController();
            const timer = window.setTimeout(() => controller.abort(), 90000);
            try {
              await api(
                register ? "/auth/register" : "/auth/login",
                data,
                "POST",
                controller.signal,
              );
              location.replace("/");
            } catch (e) {
              report(
                controller.signal.aborted
                  ? "Request timed out. Please try again."
                  : (e as Error).message,
              );
              load(false);
            } finally {
              window.clearTimeout(timer);
            }
          }}
        >
          <div>
            <div className="eyebrow">
              {register ? "Join Inkmark" : "Member login"}
            </div>
            <h1>{register ? "Create an account" : "Welcome back"}</h1>
            <p>
              {register
                ? "Share your writing with the Inkmark community."
                : "Sign in to read, write and check articles."}
            </p>
          </div>
          {register && (
            <label>
              Full name
              <input name="name" required maxLength={90} autoComplete="name" />
            </label>
          )}
          <label>
            Email
            <input type="email" name="email" required autoComplete="email" />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              required
              minLength={register ? 8 : 1}
              placeholder={register ? "At least 8 characters" : ""}
              autoComplete={register ? "new-password" : "current-password"}
            />
          </label>
          {register && (
            <label>
              Confirm password
              <input
                type="password"
                name="confirmPassword"
                required
                autoComplete="new-password"
              />
            </label>
          )}
          <Notice value={error} />
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
          </Button>
          <p>
            {register ? "Already a member?" : "New to Inkmark?"}{" "}
            <Link
              className="underline"
              href={register ? "/login" : "/register"}
            >
              {register ? "Sign in" : "Register"}
            </Link>
          </p>
        </form>
      </section>
      <div className="entryArt" aria-hidden />
    </div>
  );
}
