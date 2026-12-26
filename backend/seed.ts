import mongoose from "mongoose";
import bcrypt from "bcrypt";
import { env } from "./config/env";
import { migrate } from "./migrate";
import { User } from "./models";
import { z } from "zod";
const email = z.email().parse(process.env.ADMIN_EMAIL).toLowerCase();
const password = z
  .string()
  .min(12)
  .refine((s) => Buffer.byteLength(s) <= 72)
  .parse(process.env.ADMIN_PASSWORD);
await mongoose.connect(env.MONGODB_URI);
try {
  await migrate(true);
  if (await User.exists({ email, role: "user" }))
    throw Error(
      "This email belongs to a member. Choose a different admin email.",
    );
  await User.updateOne(
    { email, role: "admin" },
    {
      $setOnInsert: { name: "Editor" },
      $set: { passwordHash: await bcrypt.hash(password, 12) },
    },
    { upsert: true },
  );
  await migrate();
  console.log("Admin ready");
} finally {
  await mongoose.disconnect();
}
