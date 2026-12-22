// The tones repeat every four posts, so any four in a row differ. In the mosaic's fixed rhythm touching tiles are
// at most three posts apart: they never share a tone, wherever in the sequence a mosaic starts.
export const TONES = ["ink", "blue", "paper", "cream"];

// A post's tone follows its place among all the posts, so it is the same on the home page and in the archive.
export const toneOf = (post, posts) => TONES[Math.max(0, posts.findIndex(({ url }) => url === post.url)) % TONES.length];
