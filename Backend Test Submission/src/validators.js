import { z } from "zod";

export const createSchema = z.object({
  url: z.string().url(),
  validity: z.number().int().positive().max(60 * 24 * 365).optional(), // up to 1y
  shortcode: z.string().regex(/^[A-Za-z0-9_-]{3,32}$/).optional()
});
