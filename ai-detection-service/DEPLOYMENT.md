# Deploy Inkmark's detector on Modal

Vercel serves Next.js. Render runs Express, which talks to MongoDB Atlas, Cloudinary and the Modal detector. Only Express sends the detection key. The 512 MiB Render instance no longer loads PyTorch. Modal requests two CPU cores and 8192 MiB with no GPU.

## Local development

On a fresh checkout, run `npm.cmd run setup` at the repository root. Existing files are preserved. If either key is missing, use a password manager to generate a random 64-character hex value and set the same `AI_SERVICE_KEY` in both `backend/.env` and `ai-detection-service/.env`. Keep `AI_SERVICE_URL=http://localhost:8000` in backend/.env. Restart both services after changes. Never use a public Next.js variable for the key.

From the repository root in PowerShell with uv installed, run

```powershell
Set-Location .\ai-detection-service
uv sync --locked
uv run uvicorn main:app --reload --port 8000
```

In a second shell at the root run `uv run --directory ai-detection-service python tests/evaluate.py`. The first load needs Hugging Face access. Without a key, detection fails closed. Health reports model readiness independently.

## Prepare the workspace

1. Sign up at [Modal](https://modal.com/) and choose your Starter workspace.
2. In a fresh PowerShell at the repo root install the locked SDK and authenticate in the browser. Select the intended workspace and environment.

```powershell
Set-Location .\ai-detection-service
uv sync --locked
uv run modal setup
```

3. In Modal's Secrets dashboard create a custom secret named `inkmark-ai` with a field named `AI_SERVICE_KEY`. Generate a separate random 64-character hex production value in your password manager. Save it there for Render. Keep it out of command history, Git, screenshots and logs.
4. Open **Usage & Billing** as workspace owner or billing manager. Check the actual credits for this cycle. [Starter pricing](https://modal.com/pricing) lists $30/month in compute credits. Edit the workspace usage limit to at most the applicable monthly credits (for example $25 with $30 available). Set the separate monthly spend limit to $0 and save. Verify both values before proceeding. The usage limit counts workspace usage before credits and the spend limit caps net charges after credits. If you cannot confirm zero out-of-pocket spend, stop before deployment. Review [Modal budgets](https://modal.com/docs/guide/budgets) and monitor usage across all apps. Builds, idle time and requests can consume credits. Usage beyond credits or uncovered fees can cost money.

## Deploy only after approval

From the service directory, run

```powershell
uv run modal deploy modal_app.py
```

Copy the HTTPS web function URL printed by Modal or shown under Apps ? inkmark-detector ? web. Use the actual base URL without /detect. The [ASGI function](https://modal.com/docs/guide/webhooks) returns the existing FastAPI app. The [image](https://modal.com/docs/sdk/py/latest/Image) uses the frozen uv lock and CPU wheel index. It imports the local modules, checks CPU PyTorch and loads the pinned checkpoint during build to validate weights and cache files. Runtime uses that cache offline. A build failure requires checking the build logs and Hugging Face access before retrying.

FastAPI loads one detector in each new container's lifespan. A cold request waits for startup and model loading. Subsequent requests reuse it. One container handles one inference at a time and can [scale to zero](https://modal.com/docs/guide/scale) after about 60 idle seconds. Public health checks also wake it, so avoid uptime polling. The function timeout is 145 seconds and Express defaults to 140 seconds under the [150-second web limit](https://modal.com/docs/guide/webhook-timeouts). A long article or cold start can still time out. Wait briefly and retry once, or save a draft.

## Test the approved deployment

Run in PowerShell. Paste the production secret only at the masked prompt.

```powershell
$base = (Read-Host 'Modal HTTPS base URL').TrimEnd('/')
if ($base -notmatch '^https://[a-zA-Z0-9-]+\.modal\.run$') { throw 'Check the Modal URL' }
Invoke-RestMethod "$base/health" -TimeoutSec 145
$body = @{ text = 'After the rain stopped, I found three muddy paw prints on my porch.' } | ConvertTo-Json
$credential = [pscredential]::new('inkmark', (Read-Host 'AI_SERVICE_KEY' -AsSecureString))
try {
  Invoke-RestMethod "$base/detect" -Method Post -ContentType 'application/json' -Body $body -Headers @{ 'x-api-key' = $credential.GetNetworkCredential().Password } -MaximumRedirection 0 -TimeoutSec 145
} finally {
  Remove-Variable credential
}
```

Expect ready=true and the Desklib model ID. Detection should return complementary aiScore and humanScore, classification, model, analyzedAt, totalChunks and chunks. Repeat the POST without the Headers argument to check for 401. A startup failure should prevent readiness. Check Modal logs for initialization errors. Never paste secrets into diagnostics.

## Connect Render and verify

1. Open the Express web service in Render ? Environment. Set `AI_SERVICE_URL` to the copied base URL, `AI_SERVICE_KEY` to the exact Modal secret value and `AI_SERVICE_TIMEOUT_MS` to `140000` (maximum 145000).
2. Save and redeploy Express with the updated code. Keep the existing database, Cloudinary and authentication settings. Preserve the same-origin /api proxy for Inkmark cookies.
3. Sign in on Vercel. Analyze a sample in the standalone detector. Analyze a long blog, publish it, reopen it and verify the saved score. Edit the content and verify analysis refreshes. Browser requests should go to Express without the service key. For authentication failures check the secret pair and redeploy after rotation. For unavailable or invalid responses, check service logs before retrying. Failed analysis should never produce a substitute score.

## Stop the deployment

In the same workspace and environment run `uv run modal app stop inkmark-detector` and confirm the app is stopped in the dashboard. Scale-to-zero alone leaves the endpoint available. Stopping disables new analysis until redeployment.
