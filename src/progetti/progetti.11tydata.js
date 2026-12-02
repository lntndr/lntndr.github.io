// Projects written in Markdown take the project layout and live at /progetti/<file name>/.
// Pages that set their own layout or permalink in front matter (the index, the .njk drafts) keep theirs.
export default {
  layout: "progetto.njk",
  permalink: (data) => `/progetti/${data.page.fileSlug}/`,
};
