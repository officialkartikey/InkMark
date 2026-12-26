import sanitize from "sanitize-html";
import { z } from "zod";
export const clean = (html: string) =>
  sanitize(html, {
    exclusiveFilter: (frame) => frame.tag === "img" && !frame.attribs.src,
    allowedTags:
      "p br strong em s u h1 h2 h3 h4 h5 h6 ul ol li a blockquote pre code hr img".split(
        " ",
      ),
    allowedAttributes: { a: ["href"], img: ["src", "alt"] },
    allowedSchemes: ["https", "http", "mailto"],
    allowedSchemesByTag: { img: ["https"] },
    allowProtocolRelative: false,
  });
const field = z.string().trim().min(1).max(180);
export const input = z.object({
  title: field,
  description: z.string().trim().min(1).max(500),

  category: field,
  tags: z.array(field).max(25).default([]),
  content: z.string().max(250000).transform(clean).pipe(z.string().min(1)),
  coverImage: z.object({ secure_url: z.url() }).nullish(),
  status: z.enum(["draft", "published"]).default("draft"),
});
