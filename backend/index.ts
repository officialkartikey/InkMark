import express, { ErrorRequestHandler } from "express";
import mongoose from "mongoose";
import cors from "cors";
import cookies from "cookie-parser";
import { ZodError } from "zod";
import { env } from "./config/env";
import { api } from "./routes";
import { fail } from "./utils/error";
import { enabled, sweep } from "./services/images";
import { migrate } from "./migrate";
const app = express();
app.locals.uploads = enabled;
setInterval(() => sweep().catch(console.error), 3600000).unref();
app.use(
  cors({ origin: env.FRONTEND_URL, credentials: true }),
  cookies(),
  express.json({ limit: "1mb" }),
);
app.use((req, _, next) => {
  if (req.headers.origin && req.headers.origin !== env.FRONTEND_URL)
    fail(403, "Origin denied");
  next();
});
app.get("/health", (_, res) =>
  res.json({ database: mongoose.connection.readyState === 1 }),
);
app.use("/api", api);
app.use(() => fail(404, "Not found"));
app.use(((err, req, res, next) => {
  if (err.code === 11000)
    return res
      .status(409)
      .json({ error: "That email or record already exists." });
  if (err instanceof ZodError)
    return res.status(400).json({
      error: err.issues
        .map((i) => i.path.join(".") + " " + i.message)
        .join(", "),
    });
  if (err.type === "entity.parse.failed")
    return res.status(400).json({ error: "Invalid JSON request" });
  if (err.name === "MulterError")
    return res.status(400).json({ error: "Use one image up to 5 MB" });
  const code = err.status || (err.name === "VersionError" ? 409 : 500);
  if (code === 500) console.error(err.message);
  res.status(code).json({ error: code === 500 ? "Server error" : err.message });
}) as ErrorRequestHandler);
await mongoose.connect(env.MONGODB_URI);
await migrate();
app.listen(env.PORT, (err) => {
  if (err) throw err;
  console.log("API listening", env.PORT);
});
