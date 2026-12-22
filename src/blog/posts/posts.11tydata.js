// Posts live at the site root, without a date or a section in the address; a clash with another page stops the build.
export default {
  layout: "post.njk",
  eleventyComputed: {
    permalink: (data) => `/${data.page.fileSlug}/`,
  },
};
