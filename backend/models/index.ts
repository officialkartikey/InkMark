import { Schema, model } from "mongoose";
const photo = { secure_url: String, public_id: String };
export const User = model(
  "User",
  new Schema(
    {
      email: { type: String, unique: true },
      name: { type: String, required: true },
      passwordHash: { type: String, required: true, select: false },
      role: {
        type: String,
        enum: ["admin", "user"],
        default: "user",
        required: true,
      },
      bio: { type: String, default: "" },
      profileImage: { type: new Schema(photo, { _id: false }), default: null },
    },
    { timestamps: true },
  ),
);
const image = new Schema(
  { secure_url: String, public_id: { type: String, required: true } },
  { _id: false },
);
export const Asset = model(
  "Asset",
  new Schema(
    {
      secure_url: { type: String, unique: true },
      public_id: String,
      ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    },
    { timestamps: true },
  ),
);
const blog = new Schema(
  {
    title: String,
    description: String,
    slug: { type: String, unique: true },
    author: String,
    authorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    content: String,
    category: String,
    tags: [String],
    coverImage: image,
    images: [image],
    status: { type: String, enum: ["published", "draft"], default: "draft" },
    publishedAt: Date,
    detection: {
      type: new Schema(
        {
          aiScore: Number,
          humanScore: Number,
          classification: String,
          model: String,
          contentHash: String,
          analyzedAt: Date,
          totalChunks: Number,
          chunkResults: [
            { index: Number, tokenCount: Number, aiScore: Number },
          ],
        },
        { _id: false },
      ),
      default: null,
    },
  },
  { timestamps: true, optimisticConcurrency: true },
);
blog.index({
  title: "text",
  description: "text",
  tags: "text",
  content: "text",
});
blog.index({ status: 1, category: 1, publishedAt: -1 });
export const Blog = model("Blog", blog);
export type Post = InstanceType<typeof Blog>;
