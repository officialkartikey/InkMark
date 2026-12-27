# Inkmark

Inkmark is a multi-user journal with a shared members-only feed, private drafts, personal profiles, an admin moderation dashboard and real CPU-based AI text detection. It is designed for a technical demonstration.

**AI detection scores are estimates and may be inaccurate. They should not be considered definitive proof of authorship.**

## Restart an existing installation

From the Inkmark root, confirm MongoDB is running and use `npm.cmd run dev`. Wait for http://localhost:8000/health to report ready, then open http://localhost:3000. Use backend/.env for the admin login. You only need to seed when setting up the account or changing its credentials. Stop the combined command with Ctrl+C before running the integration suite.

## Upgrading an existing Inkmark database

Keep your existing backend/.env and MongoDB database. Back up the database before upgrading. Stop old servers, run npm.cmd ci and uv sync --directory ai-detection-service, then npm.cmd run dev. Existing administrators do not need to seed again. Sign in again after upgrading because the new cookie covers the whole app.

The Express startup migration copies legacy admins into users with the same IDs, password hashes and dates, leaving admins untouched. It stops on conflicting identities. It sets authorId only on unlinked blogs, matching an admin by byline or falling back to the configured admin and then the earliest admin. This preserves titles, historical author strings, dates, HTML and analysis. Legacy uploads without an owner go to the fallback admin. If you have orphaned posts without any administrator, configure an unused admin email and run the seed command once. Migration is safe to rerun. A seed refuses to promote an existing ordinary member.

## Members and ownership

- Open http://localhost:3000/register and enter a full name, email and matching passwords (at least eight characters, maximum 72 UTF-8 bytes). Registration always creates a user and signs them in. Returning members use /login. Login and registration lead to the feed.
- Home and /blogs show published articles from all accounts. Search, filter, open /blogs/[slug] or check a saved score. Open /ai-detector to analyze separate text.
- Create Blog opens /create-blog. The API takes identity from the authenticated account. My Blogs at /my-blogs lists only your articles and links to /my-blogs/[id]/edit. Preview drafts, publish, unpublish or confirm deletion. Publication returns to the shared feed.
- /profile shows account dates and live total, published and draft counts. Change your display name, bio or optional avatar. Email is read-only. Author labels on articles use current user data.
- /admin provides moderation for administrators only. Admin My Blogs remains personal. The moderation dashboard manages all articles without changing the original owner.
- Next.js checks for the cookie before protected routes and verifies the session in the app shell. Express enforces JWT authentication, database role checks and authorId ownership on each protected API call. Unauthenticated requests receive 401, forbidden operations 403 and missing articles 404. Shared read routes return 404 for drafts. Logout clears the HTTP-only cookie.

## Start locally in PowerShell

Use Node.js 22 (tested with 22.19), npm, uv and a running MongoDB server. Allow several GB for Python packages, the Hugging Face cache and the build. First startup needs internet access. Run from the repository root.

```powershell
npm.cmd ci
uv sync --directory ai-detection-service
npm.cmd run setup
notepad backend\.env
```

Setup creates only missing .env files from the examples. It generates a random signing secret and local admin password. Review the email, password and database before seeding. To use your own settings, copy the three .env.example files to .env manually and fill them in. Keep these files private.

```powershell
# For a Windows MongoDB service, check that Status is Running
Get-Service MongoDB
npm.cmd run seed
npm.cmd run dev
```

The seed command creates the admin or **resets the password for the configured email**. Use a password of at least 12 characters and at most 72 UTF-8 bytes. Visit [the journal](http://localhost:3000), [admin](http://localhost:3000/admin) or [the detector](http://localhost:3000/ai-detector). Sign in with the values in backend/.env. Keep the hostname consistent for cookies and CORS.

In a second terminal, wait until [AI health](http://localhost:8000/health) reports ready. The first load may take several minutes. To populate a **demo database**, optionally run the following command.

```powershell
npm.cmd run demo
```

This publishes four original AI-written sample articles under the signed-in admin account and real analysis via the local API. It skips matching titles. The default database starts empty. To try the editor, create a blog, fill in the title, description, category and body, check AI content, then save a draft or publish. Saving a published article as a draft removes it from public listings.

## Configuration

| File | Settings |
| --- | --- |
| backend/.env | PORT defaults to 5000. MONGODB_URI defaults in setup to mongodb://127.0.0.1:27017/inkmark. For Atlas supply the database name, an authorized database user and network access. JWT_SECRET needs at least 32 characters. ADMIN_EMAIL and ADMIN_PASSWORD supply the seed and demo scripts. |
| backend/.env | FRONTEND_URL is the exact browser origin http://localhost:3000. AI_SERVICE_URL is http://localhost:8000. Set the same AI_SERVICE_KEY in backend/.env and ai-detection-service/.env. Fresh setup generates the pair. Existing installations should follow the [local key instructions](ai-detection-service/DEPLOYMENT.md#local-development). |
| frontend/.env | BACKEND_API_URL defaults locally to http://127.0.0.1:5000/api. Browsers always use /api on the UI origin. |
| ai-detection-service/.env | MODEL_ID defaults to desklib/ai-text-detector-v1.01. Other IDs are rejected. |

For cover images, inline images and profile pictures set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET **only in backend/.env**, then restart Express. Missing credentials disable upload controls. Multer buffers one file up to 5 MiB. Sharp checks decoded JPEG, PNG or WebP data and limits input to 24 megapixels. The API records Cloudinary secure URLs and public IDs. Each new asset records its uploader. Members can attach only their own uploads. Cleanup checks both blog and profile references. Select an inline image to replace or remove it. A sweep runs hourly when configured and deletes unreferenced uploads older than 24 hours. Save your draft before that window expires.

## Architecture

```mermaid
flowchart LR
  UI[Next.js browser UI] -->|REST and HTTP-only cookie| API[Express]
  API -->|Mongoose| DB[(MongoDB)]
  API -->|Optional image buffer| CD[Cloudinary]
  API -->|POST /detect| AI[FastAPI on Modal CPU]
  AI --> HF[Desklib checkpoint]
  UI -->|Read images| CD
```

- frontend/app contains Next.js App Router pages, TypeScript, Tailwind, a local shadcn-style Button using Radix Slot and CVA, Lucide, TipTap, DOMPurify and the shared analysis panel. frontend/public contains original fallback artwork.
- backend contains config, middleware, models, routes, controllers, validators, services and utils. Express 5 uses Zod, bcrypt, JWT, sanitize-html, rate limits and Mongoose. Member and admin session cookies expire after eight hours. Logout clears the browser cookie.
- ai-detection-service contains main.py, detector.py, chunking.py, schemas.py, pyproject.toml, uv.lock and tests. Python 3.12, Uvicorn, FastAPI, Transformers and CPU PyTorch are managed by uv.
- Root scripts handle setup, workspace commands and end-to-end checks. npm and uv lockfiles pin tested dependencies.

## How detection works

The [Desklib model card](https://huggingface.co/desklib/ai-text-detector-v1.01) specifies a custom transformer with masked mean pooling, a one-output linear layer and sigmoid. FastAPI loads the tokenizer and checkpoint once per process, checks missing and mismatched weights and uses evaluation and inference modes. PyTorch 2.8 is pinned for compatibility with Transformers 4.49.

1. The editor sends its HTML and text only on demand. Express derives canonical text from sanitized HTML, ignores images and formatting, decodes entities and collapses whitespace. SHA-256 identifies the text.
2. The detector accepts up to 30,000 characters. It tokenizes without truncation, reserves special tokens within the 768-token window and processes every segment. Each raw probability is weighted by its count of non-special tokens. A mean of at least 0.5 is classified as likely AI-generated. Scores are rounded after aggregation.
3. Drafts may have no result. The API keeps up to 100 recent verified editor results keyed by account ID and text hash in process memory. Save to persist a result with the post. A restart or eviction before saving may require a recheck. Publishing analyzes missing results and reuses valid saved ones. A failed check leaves the database unchanged. Retry or explicitly save a draft. High scores never block publication.
4. The reader button retrieves a saved result only. Standalone submissions are processed without storing their text or caching their results. The shared detection endpoint allows six requests per authenticated account per minute. One active CPU inference is supported at a time.

## REST reference

Express returns JSON, with an error string on failure. Use application/json except for images. Every /api route except registration, login and logout requires a session. The /api/admin namespace is reserved for administrators. Include credentials on browser requests.

| Method and path | Input and result |
| --- | --- |
| GET /health | MongoDB connection state |
| POST /api/auth/register | name, email, password, confirmPassword. Creates a member and sets an eight-hour JWT cookie |
| POST /api/auth/login and /api/auth/logout | Sign in with email and password or clear the cookie |
| GET /api/auth/me | Current member, role and upload capability |
| GET /api/users/me | Account, profile and personal statistics |
| PATCH /api/users/me | Change name, bio or profileImage (uploaded asset or null) |
| GET /api/my-blogs | Caller-owned published posts and drafts |
| GET /api/my-blogs/:id | Full owned article |
| POST /api/blogs | Create an owned article. Client author and authorId are ignored |
| PUT or DELETE /api/my-blogs/:id | Replace editable fields or delete the owned article |
| POST /api/my-blogs/:id/publish or /unpublish | Analyze if needed and publish, or return to draft |
| POST /api/upload/image | Multipart image field. Returns secure_url and public_id |
| POST /api/admin/login | email, password. Sets the session cookie |
| POST /api/admin/logout | Clears the cookie |
| GET /api/admin/me | Admin identity and upload availability |
| GET /api/blogs | Optional q and category. Returns published blogs and categories |
| GET /api/blogs/:slug | Published article |
| GET /api/blogs/:slug/ai-score | Stored result or 404. Pass the article updatedAt as a query parameter to reject a stale page with 409 |
| GET /api/admin/blogs | All article summaries in update order |
| GET /api/admin/blogs/:id | Full article for editing |
| POST /api/admin/blogs | Create an article, returns 201 |
| PUT /api/admin/blogs/:id | Replace editable fields, including status |
| DELETE /api/admin/blogs/:id | Remove the article |
| POST /api/admin/blogs/:id/publish or /unpublish | Change visibility |
| POST /api/admin/upload/image | Multipart image field. Returns secure_url and public_id |
| POST /api/admin/detect-ai | content containing editor HTML, or text for plain input. Returns a verified result with contentHash and chunkResults |
| POST /api/ai/detect | For standalone analysis send text. Editors send HTML in content and receive contentHash and chunkResults. Standalone results include aiScore, humanScore, model, analyzedAt, classification, totalChunks and chunks |
| FastAPI GET /health and POST /detect | Readiness and plain text inference. See http://localhost:8000/docs |

Example create or update body

```json
{
  "title": "Field notes",
  "description": "An afternoon on the trail.",
  "category": "Travel",
  "content": "<p>We followed the trail to the shore.</p>",
  "tags": ["walking"],
  "coverImage": null,
  "status": "draft"
}
```

Use an uploaded asset object for coverImage and uploaded URLs for inline images. Slugs remain stable after edits. Invalid input returns 400, missing sessions 401, rejected origins 403, missing resources 404, rate limits 429 and unavailable analysis 503.

## Checks and service commands

```powershell
npm.cmd run build
npm.cmd run check
Push-Location ai-detection-service
uv run python -m pytest -q
Pop-Location
```

For the integration suite stop the combined dev command and start **only** the detector in a separate terminal with npm.cmd run ai. Wait for AI health, then run the following from the root.

```powershell
uv run --directory ai-detection-service python tests/evaluate.py
npm.cmd test
```

The evaluation prints two public-domain excerpts, an AI-written sample and a repeated AI stress sample. These examples cannot establish accuracy. The integration suite requires local MongoDB, the production build with the default API URL, available ports 3000, 5000 and 15001 and Microsoft Edge. Set BROWSER_CHANNEL to chrome to use installed Chrome. It creates and removes a randomly named test database, starts temporary servers, checks real AI and outage paths, and exercises desktop and mobile viewport flows. Two independent members register, log in, create, publish, cross-read and delete articles. Tests check forged author fields, cross-account permission denials, profile changes, session persistence, direct URLs, logout and admin moderation. The suite checks missing credentials, invalid and oversized image data, and database references using a local test asset record. It makes no live Cloudinary calls. For a live check, configure a test cloud, upload a cover and inline image, save, reload, replace and remove both, and verify the scheduled cleanup.

Run services individually with npm.cmd run dev -w frontend, npm.cmd run dev -w backend and npm.cmd run ai. If model loading fails, check cache space, Hugging Face access and the pinned uv environment. Draft editing works without the detector.

## Deployment and limits

Deploy Next.js on Vercel and Express on Render with MongoDB Atlas and Cloudinary. Express calls the Desklib FastAPI service on Modal over HTTPS using a server-only key. Follow the [Modal deployment guide](ai-detection-service/DEPLOYMENT.md) for spending limits, secrets, deployment and verification.

Set BACKEND_API_URL=https://inkmark-xyof.onrender.com/api on Vercel before building. The previous NEXT_PUBLIC_API_URL is accepted as a fallback on Vercel. Set FRONTEND_URL=https://ink-mark-eight.vercel.app on Render without a trailing slash. Next.js forwards /api requests to Express so the host-only HttpOnly cookie reaches both the page guard and Express. Rebuild after changing the destination. Review the model license before deployment.

This prototype loads article summaries together and uses process-local rate limits and a single detector. It lacks session revocation across devices, pagination and background retries. Future work could add pagination, accessible editorial revisions, broader evaluation across languages and a durable image cleanup retry strategy.
