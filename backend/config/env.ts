import "dotenv/config";
import { z } from "zod";
export const env = z
  .object({
    PORT: z.coerce.number().int().positive().default(5000),
    MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//),
    JWT_SECRET: z.string().min(32),
    FRONTEND_URL: z.url(),
    AI_SERVICE_URL: z.url(),
    AI_SERVICE_KEY: z.string().min(1).optional(),
    AI_SERVICE_TIMEOUT_MS: z.coerce.number().int().positive().max(145000).default(140000),
  })
  .parse(process.env);
