import { env } from "./config/env";
const base = "http://127.0.0.1:" + env.PORT + "/api/admin";
const login = await fetch(base + "/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  }),
});
if (!login.ok)
  throw Error(
    "Check ADMIN_EMAIL and ADMIN_PASSWORD and run npm run seed first.",
  );
const headers = {
  "Content-Type": "application/json",
  Cookie: login.headers.get("set-cookie")!.split(";")[0],
};
const existing = (await (await fetch(base + "/blogs", { headers })).json()) as {
  title: string;
}[];
const articles = [
  [
    "Design",
    "Mira Roy",
    "The quiet work of margins",
    "What a page can teach us about leaving space for the reader.",
    "Fold a sheet of paper in half and draw a line a thumb’s width from the fold. Open it again. That line marks the place where the reader’s fingers will sit, or where a sentence might disappear into a binding.",
    "On a screen the thumb has moved. It runs along the edge of a phone, pausing at the end of a paragraph. When I sketch a new reading layout I still begin with that sheet of paper.",
  ],
  [
    "Culture",
    "Leon Vale",
    "A library of small sounds",
    "An experiment in recording the everyday rhythms of a neighborhood.",
    "The first entry in my new library lasts seven seconds. A gate squeaks, a bicycle freewheel clicks and someone drops a handful of keys. I was trying to record the rain.",
    "Now I carry the recorder on dry days too. At the end of each week I label the files by street and hour. The same corner at six and at noon sounds like two different towns.",
  ],
  [
    "Writing",
    "Asha Sen",
    "In praise of the second draft",
    "A practical ritual for finding the opening line of an essay.",
    "Print the essay, put the first page aside and start reading from the second. Somewhere in that middle stretch you may find the sentence you were looking for when you began.",
    "Circle that sentence. Write it at the top of a clean page, then tell the story aloud to someone who knows nothing about the subject. Keep the details that make them interrupt.",
  ],
  [
    "Travel",
    "June Ellis",
    "Where the mountains meet the sea",
    "A slow walk along the coast, following a trail that disappears with the tide.",
    "The path behind the post office drops between two gardens and ends abruptly at a ladder. From the top rung we could see the whole northern bay, a line of dark firs and one sail moving steadily across the water.",
    "We took the long way home. By the time we reached the ridge the tide had covered the beach and the ladder looked like a small invitation to swim. On the map that stretch of shore was still a solid line.",
  ],
];
for (const [category, author, title, description, first, last] of articles) {
  if (existing.some((p) => p.title === title)) continue;
  const response = await fetch(base + "/blogs", {
    method: "POST",
    headers,
    body: JSON.stringify({
      title,
      description,
      author,
      category,
      content: "<p>" + first + "</p><p>" + last + "</p>",
      tags: ["Demo", category],
      status: "published",
    }),
  });
  if (!response.ok)
    throw Error(((await response.json()) as { error: string }).error);
  console.log("Published", title);
}
