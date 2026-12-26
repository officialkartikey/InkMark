import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { Router, Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { env } from "../config/env";
import { User, Asset, Blog } from "../models";
import { fail } from "../utils/error";

const cookie = {
  httpOnly: true,
  secure: env.FRONTEND_URL.startsWith("https:"),
  sameSite: "lax" as const,
  path: "/",
};
const limit = rateLimit({
  windowMs: 600000,
  limit: 15,
  skipSuccessfulRequests: true,
  message: { error: "Too many attempts. Try again later." },
});
const name = z.string().trim().min(1).max(90);
const credentials = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z
    .string()
    .min(1)
    .refine((p) => Buffer.byteLength(p) <= 72, "Use at most 72 bytes"),
});
function issue(res: Response, user: InstanceType<typeof User>, code = 200) {
  const token = jwt.sign({ sub: user.id }, env.JWT_SECRET, { expiresIn: "8h" });
  res
    .cookie("inkmark", token, { ...cookie, maxAge: 28800000 })
    .status(code)
    .json({ name: user.name, role: user.role });
}
export const auth = Router();
auth.use((_, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
auth.post(
  "/auth/register",
  limit,
  rateLimit({
    windowMs: 600000,
    limit: 12,
    message: { error: "Please wait before registering again." },
  }),
  async (req, res) => {
    const values = credentials
      .extend({ name, confirmPassword: z.string() })
      .parse(req.body);
    if (values.password.length < 8) fail(400, "Use at least 8 characters.");
    if (values.password !== values.confirmPassword)
      fail(400, "Passwords must match.");
    if (await User.exists({ email: values.email }))
      fail(409, "This email is already registered.");
    const user = await User.create({
      name: values.name,
      email: values.email,
      passwordHash: await bcrypt.hash(values.password, 12),
      role: "user",
    });
    issue(res, user, 201);
  },
);
auth.post(["/auth/login", "/admin/login"], limit, async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  const user = await User.findOne({ email }).select("+passwordHash");
  if (!user || !(await bcrypt.compare(password, user.passwordHash)))
    fail(401, "Invalid email or password");
  if (req.path.startsWith("/admin/") && user.role !== "admin")
    fail(403, "Admin access required");
  issue(res, user);
});
auth.post(["/auth/logout", "/admin/logout"], (_, res) => {
  res.clearCookie("inkmark", cookie).json({ ok: true });
});
auth.use(async (req, res, next) => {
  let id;
  try {
    id = jwt.verify(req.cookies.inkmark, env.JWT_SECRET, {
      algorithms: ["HS256"],
    }).sub;
  } catch {
    fail(401, "Sign in required");
  }
  const user = await User.findById(id);
  if (!user) fail(401, "Sign in required");
  res.locals.user = user;
  next();
});
auth.use("/admin", (_, res, next) => {
  if (res.locals.user.role !== "admin") fail(403, "Admin access required");
  next();
});
auth.get(["/auth/me", "/admin/me"], (_, res) =>
  res.json({
    ...res.locals.user.toObject(),
    uploads: !!res.app.locals.uploads,
  }),
);
async function profile(res: Response) {
  const user = res.locals.user;
  const posts = await Blog.find({ authorId: user._id }).select("status").lean();
  const published = posts.filter((p) => p.status === "published").length;
  res.json({
    ...user.toObject(),
    uploads: !!res.app.locals.uploads,
    total: posts.length,
    published,
    drafts: posts.length - published,
  });
}
auth.get("/users/me", async (_, res) => profile(res));
auth.patch("/users/me", async (req, res) => {
  const data = z
    .object({
      name,
      bio: z.string().trim().max(600),
      profileImage: z.object({ secure_url: z.url() }).nullable(),
    })
    .partial()
    .strict()
    .parse(req.body);
  const user = res.locals.user;
  if (data.name !== undefined) user.name = data.name;
  if (data.bio !== undefined) user.bio = data.bio;
  if (data.profileImage === null) user.profileImage = null;
  else if (data.profileImage) {
    const asset = await Asset.findOne({
      secure_url: data.profileImage.secure_url,
    });
    if (!asset) fail(400, "Choose an uploaded image");
    if (!asset.ownerId.equals(user._id)) fail(403, "Choose your own upload");
    user.profileImage = {
      secure_url: asset.secure_url,
      public_id: asset.public_id,
    };
  }
  await user.save();
  await profile(res);
});
