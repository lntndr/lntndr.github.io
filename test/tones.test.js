import assert from "node:assert/strict";
import test from "node:test";
import { TONES, toneOf } from "../lib/tones.js";

const posts = Array.from({ length: 12 }, (_, i) => ({ url: `/${i}/` }));

test("any four posts in a row have different tones", () => {
  for (let i = 0; i + 4 <= posts.length; i++) {
    assert.equal(new Set(posts.slice(i, i + 4).map((post) => toneOf(post, posts))).size, 4);
  }
});

test("a post's tone depends on the whole list, not on the group it is shown in", () => {
  assert.equal(toneOf(posts[5], posts), TONES[1]);
});
