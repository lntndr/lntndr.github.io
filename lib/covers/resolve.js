// Chooses the cover kind from a post's front matter.
export function resolveCover(data = {}) {
  if (data.cover === "pattern") return "pattern";
  if (data.photo) return "photo";
  if (data.graphic) return "graphic";
  return "pattern";
}
