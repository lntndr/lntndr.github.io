import { feedPlugin } from "@11ty/eleventy-plugin-rss";
import { toneAt } from "./lib/tones.js";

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

  // Drafts appear with `npm run dev` and are left out of `npm run build`.
  eleventyConfig.addPreprocessor("drafts", "*", (data) => {
    if (data.draft && process.env.ELEVENTY_RUN_MODE === "build" && !process.env.INCLUDE_DRAFTS) {
      return false;
    }
  });

  eleventyConfig.addCollection("posts", (api) =>
    api.getFilteredByGlob("src/blog/posts/*.md").reverse(),
  );

  eleventyConfig.addFilter("dateIt", (date) => dateFormatter.format(date));
  eleventyConfig.addFilter("dateIso", (date) => date.toISOString().slice(0, 10));
  eleventyConfig.addFilter("toneAt", toneAt);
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
