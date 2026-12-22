import { feedPlugin } from "@11ty/eleventy-plugin-rss";
import { fingerprint } from "./lib/covers/fingerprint.js";
import { graphicCover } from "./lib/covers/graphic.js";
import { patternFor } from "./lib/covers/pattern.js";
import { checkMasters, photoCover } from "./lib/covers/photo.js";
import { resolveCover } from "./lib/covers/resolve.js";
import { excerpt } from "./lib/excerpt.js";
import { toneOf } from "./lib/tones.js";
import { sideNotes } from "./lib/notes.js";
import { containers } from "./lib/containers.js";
import { figures } from "./lib/figures.js";
import { quotes } from "./lib/quotes.js";
import { headingIds, sectionsFrom } from "./lib/sections.js";
import { smartApostrophes } from "./lib/typography.js";

const dateFormatter = new Intl.DateTimeFormat("it-IT", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export default function (eleventyConfig) {
  // Everything in src/static is published as is at the site root, including
  // the podcast feed at /viaggioinitalia.xml, whose URL must not change.
  eleventyConfig.addPassthroughCopy({ "src/static": "/" });
  // Photo masters stay out of the published site: only their generated sizes are served.
  const publicMedia = { filter: ["**/*.svg", "**/*.webp"] };
  eleventyConfig.addPassthroughCopy({ "src/blog/posts/media": "media" }, publicMedia);
  eleventyConfig.on("eleventy.before", () => checkMasters(["src/blog/posts/media"]));

  const photoCovers = new Map();
  const photoKey = (inputPath, title) => `${inputPath}\n${title}`;
  const preparePhoto = async (data, inputPath) => {
    const cover = await photoCover(data, inputPath, eleventyConfig.directories.output);
    photoCovers.set(photoKey(inputPath, data.title), cover);
  };

  // Drafts appear with `npm run dev` and are left out of `npm run build`.
  eleventyConfig.addPreprocessor("drafts", "*", (data) => {
    if (data.draft && process.env.ELEVENTY_RUN_MODE === "build" && !process.env.INCLUDE_DRAFTS) {
      return false;
    }
  });

  eleventyConfig.addCollection("posts", async (api) => {
    const posts = api.getFilteredByGlob("src/blog/posts/*.md").reverse();
    for (const post of posts) {
      if (resolveCover(post.data) === "photo") await preparePhoto(post.data, post.inputPath);
    }
    return posts;
  });

  // The project pages, in the order of their front matter key `ordine`, then by title: the menu and the index both use it.
  eleventyConfig.addCollection("progetti", (api) =>
    api
      .getFilteredByGlob("src/progetti/*.{md,njk}")
      .filter((page) => page.url && page.url !== "/progetti/")
      .sort((a, b) => (a.data.ordine ?? Infinity) - (b.data.ordine ?? Infinity) || a.data.title.localeCompare(b.data.title, "it")),
  );

  // Italian quotes and typographic apostrophes in the text, without other automatic replacements.
  eleventyConfig.amendLibrary("md", (md) => {
    md.set({ typographer: true, quotes: "«»‘’" });
    md.disable("replacements");
    md.use(headingIds, eleventyConfig.getFilter("slugify"));
    md.use(sideNotes);
    md.use(quotes);
    md.use(containers);
    md.use(figures);
  });
  eleventyConfig.addFilter("sections", sectionsFrom);
  eleventyConfig.addFilter("smartApostrophes", smartApostrophes);

  eleventyConfig.addFilter("dateIt", (date) => dateFormatter.format(date));
  eleventyConfig.addFilter("dateIso", (date) => date.toISOString().slice(0, 10));
  eleventyConfig.addFilter("toneOf", toneOf);
  // The opening words of a post, as the description of a page whose front matter has none.
  eleventyConfig.addFilter("postExcerpt", (page, posts = []) => excerpt(posts.find((post) => post.url === page.url)?.rawInput));
  eleventyConfig.addFilter("coverPattern", ({ title, body }, name, options) => patternFor(name, title, body, options));
  eleventyConfig.addFilter("coverKind", resolveCover);
  eleventyConfig.addFilter("coverDrawing", (post) => patternFor("weave", post.data.title, post.rawInput));
  eleventyConfig.addFilter("coverGraphic", (post) => graphicCover(post.data, post.inputPath));
  eleventyConfig.addFilter("coverPhoto", (post) => photoCovers.get(photoKey(post.inputPath, post.data.title)));
  eleventyConfig.addFilter("coverPrint", ({ title, body }) => fingerprint(title, body).slice(0, 8));
  eleventyConfig.addFilter("byYear", (posts = []) => {
    const years = new Map();
    for (const post of posts) {
      const year = post.date.getUTCFullYear();
      if (!years.has(year)) years.set(year, []);
      years.get(year).push(post);
    }
    return [...years].map(([year, items]) => ({ year, items }));
  });

  eleventyConfig.addPlugin(feedPlugin, {
    type: "atom",
    outputPath: "/feed.xml",
    collection: { name: "posts", limit: 20 },
    metadata: {
      language: "it",
      title: "Andrea Lanterna",
      subtitle: "Note, link e articoli.",
      base: "https://andrealanterna.com/",
      author: { name: "Andrea Lanterna" },
    },
  });

  return {
    dir: { input: "src", output: "_site" },
    templateFormats: ["njk", "md"],
    htmlTemplateEngine: "njk",
    markdownTemplateEngine: false,
  };
}
