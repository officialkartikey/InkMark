import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
const localKey = randomBytes(32).toString("hex");
for (const service of ["backend", "frontend", "ai-detection-service"]) {
  const path = service + "/.env";
  if (existsSync(path)) continue;
  let sample = readFileSync(path + ".example", "utf8");
  if (service !== "frontend")
    sample = sample.replace("AI_SERVICE_KEY=", "AI_SERVICE_KEY=" + localKey);
  if (service === "backend")
    sample = sample
      .replace("MONGODB_URI=", "MONGODB_URI=mongodb://127.0.0.1:27017/inkmark")
      .replace("JWT_SECRET=", "JWT_SECRET=" + randomBytes(48).toString("hex"))
      .replace("ADMIN_EMAIL=", "ADMIN_EMAIL=editor@example.org")
      .replace(
        "ADMIN_PASSWORD=",
        "ADMIN_PASSWORD=" + randomBytes(18).toString("base64url"),
      );
  writeFileSync(path, sample, { flag: "wx", mode: 0o600 });
  console.log("Created", path);
}
console.log(
  "Review backend/.env before running npm run seed. Existing files are preserved.",
);
