import mongoose from "mongoose";
import { User, Blog, Asset } from "./models";

// Reuse IDs so repeated runs never duplicate or reassign authors.
export async function migrate(seeding = false) {
  await User.init();
  const legacy = await mongoose.connection
    .collection("admins")
    .find()
    .toArray();
  for (const row of legacy) {
    const email = row.email.toLowerCase();
    const found = await User.findOne({ $or: [{ email }, { _id: row._id }] });
    if (found) {
      if (
        found.role !== "admin" ||
        !found._id.equals(row._id) ||
        found.email !== email
      )
        throw Error(
          "Legacy admin conflict. Review account IDs before migration.",
        );
      continue;
    }
    await User.collection.insertOne({
      _id: row._id,
      name: row.name || "Editor",
      email,
      passwordHash: row.passwordHash,
      role: "admin",
      createdAt: row.createdAt || new Date(),
      updatedAt: row.updatedAt || new Date(),
    });
  }
  const admins = await User.find({ role: "admin" }).sort("createdAt");
  const fallback =
    admins.find((a) => a.email === process.env.ADMIN_EMAIL?.toLowerCase()) ||
    admins[0];
  const posts = await Blog.find({ authorId: null }).select("author");
  if (seeding && !fallback) return;
  if (posts.length && !fallback)
    throw Error("Seed an admin to own legacy posts.");
  for (const post of posts) {
    const owner = admins.find((a) => a.name === post.author) || fallback;
    await Blog.collection.updateOne(
      { _id: post._id, authorId: null },
      { $set: { authorId: owner._id } },
    );
  }
  if (fallback)
    await Asset.updateMany(
      { ownerId: null },
      { $set: { ownerId: fallback._id } },
      { timestamps: false },
    );
  if (posts.length) console.log("Linked legacy articles:", posts.length);
}
