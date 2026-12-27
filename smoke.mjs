import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { once } from "node:events";
import mongoose from "mongoose";
import { chromium } from "playwright-core";
import { setTimeout as wait } from "node:timers/promises";
const token = () => randomBytes(24).toString("hex");
const uri = "mongodb://127.0.0.1:27017/inkmark_test_" + token().slice(0, 10);
const email = "editor@example.org",
  password = token(),
  web = "http://localhost:3000";
const env = {
  ...process.env,
  MONGODB_URI: uri,
  ADMIN_EMAIL: email,
  ADMIN_PASSWORD: password,
  JWT_SECRET: token(),
  AI_SERVICE_URL: process.env.AI_SERVICE_URL || "http://127.0.0.1:8000",
  FRONTEND_URL: web,
  PORT: "5000",
  CLOUDINARY_CLOUD_NAME: "",
  CLOUDINARY_API_KEY: "",
  CLOUDINARY_API_SECRET: "",
};
const children = [];
function start(args, cwd = "backend", options = {}) {
  const child = spawn(process.execPath, args, {
    env: { ...env, ...options },
    stdio: "inherit",
    cwd,
  });
  children.push(child);
  return child;
}
async function ready(url, child) {
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw Error("Failed to start " + url);
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (r.ok) return;
      if (i === 10) console.log(url, r.status);
    } catch (e) {
      if (i === 90) console.log(url, e.message, e.cause);
    }
    await wait(300);
  }
  throw Error("Timed out " + url);
}
let cookie = "",
  browser;
async function call(
  path,
  body,
  expected = 200,
  method = body ? "POST" : "GET",
  port = 5000,
) {
  const res = await fetch("http://127.0.0.1:" + port + "/api" + path, {
    method,
    headers: { cookie, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const value = await res.json();
  assert.equal(
    res.status,
    expected,
    path + " " + JSON.stringify(value).slice(0, 200),
  );
  if (res.headers.has("set-cookie"))
    cookie = res.headers.get("set-cookie").split(";")[0];
  return value;
}
for (const port of [3000, 5000, 15001]) {
  const probe = createServer();
  await new Promise((resolve, reject) =>
    probe
      .once("error", () =>
        reject(
          Error("Stop existing servers on port " + port + " before testing."),
        ),
      )
      .listen(port, () => probe.close(resolve)),
  );
}
try {
  assert.equal(
    (await once(start(["--import", "tsx", "seed.ts"]), "exit"))[0],
    0,
  );
  const api = start(["--import", "tsx", "index.ts"]);
  const unavailable = start(["--import", "tsx", "index.ts"], "backend", {
    PORT: "15001",
    AI_SERVICE_URL: "http://127.0.0.1:1",
    CLOUDINARY_CLOUD_NAME: "validation-only",
    CLOUDINARY_API_KEY: "local",
    CLOUDINARY_API_SECRET: "local",
  });
  const ui = start(
    ["../node_modules/next/dist/bin/next", "start"],
    "frontend",
    { PORT: "3000" },
  );
  await Promise.all([
    ready(web, ui),
    ready("http://127.0.0.1:5000/health", api),
    ready("http://127.0.0.1:15001/health", unavailable),
  ]);
  const admin = "/admin/blogs";
  await call(admin, undefined, 401);
  for (const url of [
    "/blogs",
    "/my-blogs",
    "/auth/me",
    "/users/me",
    "/blogs/no/ai-score",
  ])
    await call(url, undefined, 401);
  await call("/ai/detect", { text: "test" }, 401);
  await call("/upload/image", {}, 401);

  await call("/admin/upload/image", {}, 401);
  await call("/admin/login", { email, password: "incorrect" }, 401);
  await call("/admin/login", { email, password });
  await call("/ai/detect", { text: "  " }, 400);
  await call("/ai/detect", { text: "x".repeat(30001) }, 400);
  for (const bytes of [
    new Uint8Array(),
    Buffer.from("invalid"),
    new Uint8Array(5242881),
  ]) {
    const form = new FormData();
    form.append("image", new Blob([bytes], { type: "image/png" }), "bad.png");
    const rejected = await fetch(
      "http://127.0.0.1:15001/api/admin/upload/image",
      { method: "POST", headers: { cookie }, body: form },
    );
    assert.equal(rejected.status, 400);
  }
  assert.equal((await call("/admin/me")).uploads, false);
  await call("/admin/upload/image", {}, 503);
  const text =
    "An afternoon spent tracing the curves of a coastline revealed how much a landscape can change with the light. Our walk ended when the tide reached the old wooden steps.";
  const data = {
    title: "Notes from the coastline",
    category: "Travel",
    author: "Editor",
    description: "A walk by the sea.",
    content: "<p>" + text + "</p><script>alert(1)</script>",
  };
  await call(
    admin,
    {
      ...data,
      coverImage: { secure_url: "https://example.org/unregistered.png" },
    },
    400,
  );
  await call(
    admin,
    {
      ...data,
      content:
        data.content + '<img src="https://example.org/unregistered.png">',
    },
    400,
  );
  const literal = "When describing HTML, use <strong> for emphasis.";
  const literalScore = await call("/admin/detect-ai", { text: literal });
  assert.equal(
    literalScore.contentHash,
    createHash("sha256").update(literal).digest("hex"),
  );

  const adminCookie = cookie;
  const accounts = [];
  for (const name of ["Alex Birch", "Sam Lake"]) {
    cookie = "";
    const payload = {
      name,
      email: name.split(" ")[0] + "@example.org",
      password: token(),
      role: "admin",
    };
    await call("/auth/register", { ...payload, confirmPassword: "wrong" }, 400);
    await call(
      "/auth/register",
      { ...payload, confirmPassword: payload.password },
      201,
    );
    const me = await call("/auth/me");
    assert.equal(me.role, "user");
    assert(!me.passwordHash);
    await call("/auth/logout", {});
    await call("/auth/me", undefined, 401);
    await call("/auth/login", payload);
    await call(admin, undefined, 403);
    await call("/users/me", { role: "admin" }, 400, "PATCH");
    const post = await call(
      "/blogs",
      {
        ...data,
        title: name,
        authorId: "forged",
        author: "fake",
        content: "<p>" + text + " Written by " + name + "</p>",
      },
      201,
    );
    assert.equal(post.authorId, me._id);
    assert.equal(post.author, name);
    accounts.push({ cookie, post, me, payload });
  }
  for (const owner of accounts) {
    cookie = owner.cookie;
    const other = accounts.find((u) => u !== owner);
    const mine = "/my-blogs/" + owner.post._id,
      foreign = "/my-blogs/" + other.post._id;
    assert.deepEqual(
      (await call("/my-blogs")).map((p) => p._id),
      [owner.post._id],
    );
    await call(foreign, undefined, 403);
    await call(foreign, data, 403, "PUT");
    await call(foreign, undefined, 403, "DELETE");
    await call(foreign + "/publish", {}, 403);
    await call(foreign + "/unpublish", {}, 403);
    await call(admin + "/" + other.post._id, data, 403, "PUT");
    await call("/blogs/" + other.post.slug, undefined, 404);
    await call("/blogs/" + other.post.slug + "/ai-score", undefined, 404);
    await call("/my-blogs/000000000000000000000000", undefined, 404);
    const profile = await call(
      "/users/me",
      { name: owner.me.name + " Jr", bio: "Writer" },
      200,
      "PATCH",
    );
    assert.equal(profile.drafts, 1);
    assert.equal(profile.bio, "Writer");
    const edited = await call(
      mine,
      { ...owner.post, author: other.me.name, authorId: other.me._id },
      200,
      "PUT",
    );
    assert.equal(edited.authorId, owner.me._id);
    assert.equal(edited.author, profile.name);
  }
  for (const owner of accounts) {
    cookie = owner.cookie;
    await call("/my-blogs/" + owner.post._id + "/publish", {});
    assert.equal((await call("/users/me")).published, 1);
  }
  cookie = adminCookie;
  assert.equal((await call(admin)).length, 2);
  assert.equal((await call("/my-blogs")).length, 0);
  for (const owner of accounts) {
    cookie = owner.cookie;
    const other = accounts.find((u) => u !== owner);
    const url = "/blogs/" + other.post.slug;
    assert.equal((await call("/blogs")).blogs.length, 2);
    assert.equal((await call(url)).author, other.me.name + " Jr");
    assert.equal(
      (await call(url + "/ai-score")).model,
      "desklib/ai-text-detector-v1.01",
    );
  }
  for (const owner of accounts) {
    cookie = owner.cookie;
    await call("/my-blogs/" + owner.post._id, undefined, 200, "DELETE");
  }
  cookie = adminCookie;
  console.log(
    "Two user registration, login, isolation, cross-reading, profile and authorization passed",
  );
  const draft = await call(admin, data, 201);
  assert(!draft.content.includes("script"));
  const path = admin + "/" + draft._id,
    publicPath = "/blogs/" + draft.slug;
  await call(publicPath, undefined, 404);
  await call(path + "/publish", {}, 503, "POST", 15001);
  assert.equal((await call(path)).status, "draft");
  console.log(
    "Auth, disabled uploads, sanitization, draft privacy and outage passed",
  );
  const result = await call("/admin/detect-ai", { content: data.content });
  const saved = await call(path, data, 200, "PUT");
  assert.equal(saved.detection.aiScore, result.aiScore);
  const published = await call(path + "/publish", {}, 200, "POST", 15001);
  assert.equal(published.detection.analyzedAt, saved.detection.analyzedAt);
  assert.equal(
    (await call(publicPath + "/ai-score")).contentHash,
    saved.detection.contentHash,
  );
  assert.equal((await call("/blogs?q=coast&category=Travel")).blogs.length, 1);
  assert.equal((await call("/blogs?category=Tech")).blogs.length, 0);
  const updated = await call(
    path,
    {
      ...data,
      status: "published",
      content: "<p><strong>" + text + "</strong></p>",
      title: "Coastline notes",
    },
    200,
    "PUT",
    15001,
  );
  assert.equal(updated.detection.contentHash, saved.detection.contentHash);
  await call(publicPath + "/ai-score?updatedAt=old", undefined, 409);
  await mongoose.connect(uri);
  const asset = {
    secure_url: "https://example.org/local-fixture.png",
    public_id: "test-image",
  };
  await mongoose.connection.collection("assets").insertOne({
    ...asset,
    ownerId: new mongoose.Types.ObjectId((await call("/auth/me"))._id),
  });
  cookie = accounts[0].cookie;
  await call("/blogs", { ...data, coverImage: asset }, 403);
  await call("/users/me", { profileImage: asset }, 403, "PATCH");
  cookie = adminCookie;
  const withImages = await call(
    path,
    {
      ...data,
      coverImage: asset,
      status: "published",
      content: data.content + '<img src="' + asset.secure_url + '">',
    },
    200,
    "PUT",
    15001,
  );
  assert.equal(withImages.images[0].public_id, asset.public_id);
  assert.equal(withImages.coverImage.public_id, asset.public_id);
  assert.equal(withImages.detection.contentHash, saved.detection.contentHash);
  const without = await call(
    path,
    { ...data, status: "published" },
    200,
    "PUT",
    15001,
  );
  assert(!without.images.length && !without.coverImage);
  await mongoose.disconnect();
  console.log("Image validation, reference persistence and removal passed");
  console.log("Live analysis, persistence, reuse, search and filtering passed");
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
    headless: true,
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.setDefaultTimeout(15000);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto(web + "/profile");
  await page.waitForURL("**/login");
  await page.getByRole("link", { name: "Register" }).click();
  await page.getByLabel("Full name").fill("Reader Test");
  await page.getByLabel("Email").fill("reader@example.org");
  const secret = token();
  await page.getByLabel("Password", { exact: true }).fill(secret);
  await page.getByLabel("Confirm password").fill(secret);
  const authResponse = (action, method, status) =>
    page.waitForResponse(
      (r) =>
        r.url() === web + "/api/auth/" + action &&
        r.request().method() === method &&
        r.status() === status,
    );
  await Promise.all([
    authResponse("register", "POST", 201),
    click("Create account"),
  ]);
  await page.waitForURL(web + "/");
  await page.reload();
  await page.locator(".hero").waitFor();
  await click("Check AI Score");
  await page.locator(".ringChart").waitFor();
  await click("Hide score");
  await page.goto(web + "/admin");
  await page.waitForURL(web + "/");
  await page.goto(web + "/profile");
  await click("Edit Profile");
  await page.getByLabel("Full name").fill("Updated Reader");
  await page.getByLabel("Bio").fill("A reader");
  await click("Save changes");
  await page
    .locator("h3")
    .getByText("Updated Reader")
    .or(page.getByRole("heading", { name: "Updated Reader" }))
    .first()
    .waitFor();
  await page.locator("main").getByRole("link", { name: "My Blogs" }).click();
  await page.getByText("No articles to display.").waitFor();
  await page.locator("main").getByText("Create Blog", { exact: false }).click();
  await page.getByLabel("Title", { exact: true }).fill("Reader notes");
  await page.getByLabel("Short description").fill("Member article");
  await page.getByLabel("Category").fill("Culture");
  await page.locator(".ProseMirror").click();
  await page.keyboard.insertText(
    "My personal draft about the books in our library.",
  );
  await click("Save Draft");
  await page.waitForURL("**/my-blogs/*/edit");
  await page.reload();
  await page.locator(".ProseMirror").waitFor();
  await page.goto(web + "/my-blogs");
  await click("View draft");
  await page
    .getByText("My personal draft about the books in our library.")
    .waitFor();
  await click("Back to list");
  await click("Publish");
  await page
    .getByRole("link", { name: "View blog" })
    .waitFor({ timeout: 240000 });
  await click("Unpublish");
  await page.getByText("View draft").waitFor();
  page.once("dialog", (d) => d.accept());
  await click("Delete");
  await page.getByText("No articles to display.").waitFor();
  await page.locator(".profilemenu summary").click();
  await page
    .locator(".profilemenu")
    .getByRole("button", { name: "Logout" })
    .click();
  await page.waitForURL("**/login");
  // Simulate browsers without AbortSignal.timeout for both login attempts.
  await page.evaluate(() => {
    Object.defineProperty(AbortSignal, "timeout", { value: undefined });
  });
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(token());
  await Promise.all([authResponse("login", "POST", 401), click("Sign in")]);
  await page.getByText("Invalid email or password").waitFor();
  assert(await page.getByRole("button", { name: "Sign in" }).isEnabled());
  await page.getByLabel("Password").fill(password);
  await Promise.all([
    authResponse("login", "POST", 200),
    authResponse("me", "GET", 200),
    click("Sign in"),
  ]);
  await page.waitForURL(web + "/");
  console.log("Login POST 401, retry POST 200 and session GET 200 passed without AbortSignal.timeout");
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto(web);
    await page.locator(".hero").waitFor();
    assert.equal(await page.locator(".card").count(), 0);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.locator(".hero").getByText("Read Blog").click();
    await click("Check AI Content");
    await page.locator(".ringChart").waitFor();
    assert(
      (await page.locator(".ringChart").innerText()).includes(
        String(result.aiScore),
      ),
    );
  }
  await page.goto(web + "/blogs");
  await click("Travel");
  await page.getByLabel("Search articles").fill("nothingmatches");
  await click("Clear filters");
  await page.locator(".card").waitFor();
  await page.goto(web + "/ai-detector");
  await page.getByLabel("Article text").fill((text + " ").repeat(27));
  await click("Analyze Content");
  await page.locator(".ringChart").waitFor({ timeout: 240000 });
  await page.locator("main details summary").click();
  await page.locator("details").getByText("#2 ", { exact: false }).waitFor();
  await click("Clear");
  assert.equal(await page.getByLabel("Article text").inputValue(), "");
  await click("Analyze Content");
  await page.locator("main").getByRole("alert").waitFor();
  await page.goto(web + "/admin");
  await page.locator(".metric").first().waitFor();
  assert.deepEqual(await page.locator(".metric").allTextContents(), [
    "1",
    "1",
    "0",
    "1",
    result.aiScore.toFixed(1) + "%",
  ]);
  await click("Menu");
  await page.locator(".rail").getByText("Create Blog").click();
  await page.locator(".ProseMirror").click();
  await page.keyboard.insertText(text);
  for (const [name, value] of Object.entries({
    Title: "Mobile test",
    "Short description": "Demo",

    Category: "Test",
  }))
    await page.getByLabel(name, { exact: true }).fill(value);
  const body = page.locator(".ProseMirror");
  async function selectText() {
    await body.click();
    await body.evaluate((el) => {
      el.focus();
      const node = document
        .createTreeWalker(el, NodeFilter.SHOW_TEXT)
        .nextNode();
      if (!node) throw Error(el.innerHTML);
      window
        .getSelection()
        .setBaseAndExtent(node, 0, node, Math.min(node.length, 10));
    });
    await page.waitForFunction(
      () => window.getSelection().toString().length > 0,
    );
  }
  for (const [name, tag] of Object.entries({
    bold: "strong",
    italic: "em",
    underline: "u",
    "heading 2": "h2",
    "heading 3": "h3",
    bulletList: "ul",
    orderedList: "ol",
    blockquote: "blockquote",
    codeBlock: "pre",
  })) {
    await selectText();
    console.log("Testing", name);
    await click(name);
    await body.locator(tag).first().waitFor();
    await click(name);
    await body.locator(tag).first().waitFor({ state: "detached" });
  }
  await selectText();
  page.once("dialog", (d) => d.accept("https://example.org/"));
  await click("link");
  await body.locator("a").waitFor();
  await click("Undo");
  await body.locator("a").waitFor({ state: "detached" });
  await click("Redo");
  await body.locator("a").waitFor();
  await click("Preview");
  await page.locator("article .prose a").waitFor();
  await click("Back to editor");
  await click("Check AI Content");
  await page.locator(".ringChart").waitFor({ timeout: 240000 });
  await page.getByText("Analysis complete.", { exact: false }).waitFor();
  await body.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(text + " More words.");
  await page.locator(".ringChart").waitFor({ state: "detached" });
  await click("Save Draft");
  await page.waitForURL("**/my-blogs/*/edit");
  assert.equal((await call(admin)).length, 2);
  await body.waitFor();
  assert.equal(await body.innerText(), text + " More words.");
  await click("Publish");
  await page.waitForURL(web + "/", { timeout: 240000 });
  await page.goto(web + "/admin/blogs");
  await page.getByLabel("Search blogs").fill("Mobile test");
  await page.getByLabel("Status", { exact: true }).selectOption("published");
  await click("Unpublish");
  await page.getByText("No articles to display.").waitFor();
  await page.getByLabel("Status", { exact: true }).selectOption("draft");
  await click("Publish");
  await page.getByText("No articles to display.").waitFor();
  await page.getByLabel("Status", { exact: true }).selectOption("published");
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await body.waitFor();
  await page.getByRole("link", { name: "Manage blogs" }).click();
  await page.getByLabel("Search blogs").fill("Mobile test");
  page.once("dialog", (d) => d.accept());
  await click("Delete");
  await page.getByText("No articles to display.").waitFor();
  await click("Menu");
  await page.locator(".rail").getByText("Logout").click();
  await page.getByLabel("Email").waitFor();
  assert.deepEqual(errors, []);
  for (let i = 0; i < 6; i++)
    await call("/ai/detect", { text: "" }, 400, "POST", 15001);
  await call("/ai/detect", { text: "" }, 429, "POST", 15001);
  console.log(
    "Toolbar, preview, analysis invalidation, manage actions and sign out passed",
  );
  console.log(
    "Desktop and mobile member pages, saved result, standalone detector and mobile editor passed",
  );
  await call(path + "/unpublish", {});
  await call(publicPath, undefined, 404);
  const changed = await call(
    path,
    { ...data, content: "<p>" + text + " A new ending.</p>" },
    200,
    "PUT",
  );
  assert.equal(changed.detection, null);
  assert(
    (await call(path + "/publish", {})).detection.contentHash !==
      result.contentHash,
  );
  await call(path, undefined, 200, "DELETE");
  await call(path, undefined, 404);
  await call("/admin/logout", {});
  await call(admin, undefined, 401);
  assert.equal(
    (await once(start(["--import", "tsx", "demo.ts"]), "exit"))[0],
    0,
  );
  await call("/auth/login", { email, password });
  assert.equal((await call("/blogs")).blogs.length, 4);
  console.log("Invalidation, automatic analysis, deletion and logout passed");
} finally {
  await browser?.close();
  for (const child of children) if (child.exitCode === null) child.kill();
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
