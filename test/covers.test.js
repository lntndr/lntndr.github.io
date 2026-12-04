import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import sharp from "sharp";
import { fingerprint, normalizeWords } from "../lib/covers/fingerprint.js";
import { contrast, CREAM, INK, readableText } from "../lib/covers/contrast.js";
import { graphicCover, inlineSvg } from "../lib/covers/graphic.js";
import { checkMasters, masterProblems, parsePhoto } from "../lib/covers/photo.js";
import { smartApostrophes } from "../lib/typography.js";
import { GENERATORS, patternFor } from "../lib/covers/pattern.js";
import { createRandom } from "../lib/covers/fingerprint.js";
import { fitMother, MOTHERS } from "../lib/covers/patterns/echo.js";
import { buildContours, CHOSEN_PAIRS, familyPoint, SAFE_AMOUNT, SAFE_ANCHORS, SAFE_PAIRS, SIMPLE_PAIRS, trueOrbitPoint } from "../lib/covers/patterns/halo.js";
import { cosineAt, sineAt } from "../lib/covers/patterns/waves.js";
import { GUILLOCHE_LIMIT, MAX_SQUEEZE, warp } from "../lib/covers/patterns/guilloche.js";
import { FLOW_LIMIT } from "../lib/covers/patterns/flow.js";
import { makeRuledField, RULED_LIMIT, RULED_SQUEEZE } from "../lib/covers/patterns/ruled.js";
import { TILE_BELLY, tileRadii } from "../lib/covers/patterns/tiles.js";
import { BANKNOTE_LIMIT } from "../lib/covers/patterns/banknote.js";
import { cutRuns } from "../lib/covers/patterns/polyline.js";
import { CHARACTERS, edgePositions, kindShares, MAX_KIND_SHARE, planWeave, WEAVE_KINDS, WEAVE_LIMIT, weaveMotif } from "../lib/covers/patterns/weave.js";
import { ISOLINE_LIMIT, makeRelief, sampleRelief, traceLevel } from "../lib/covers/patterns/isolines.js";
import { resolveCover } from "../lib/covers/resolve.js";

const title = "Michelangelo Poeta";
const body = "Una copertina del 1964, letta da **Vittorio Gassman**.\n\nCon un [link](https://example.com/a).";

test("cover kind follows the front matter", () => {
  assert.equal(resolveCover({}), "pattern");
  assert.equal(resolveCover({ graphic: "a.webp" }), "graphic");
  assert.equal(resolveCover({ photo: { src: "a.jpg" } }), "photo");
  assert.equal(resolveCover({ photo: { src: "a.jpg" }, cover: "pattern" }), "pattern");
});

test("formatting, spacing and case do not change the fingerprint", () => {
  const reformatted = "UNA   copertina del 1964 letta da Vittorio Gassman\ncon un [link](https://example.com/altro)";
  assert.equal(fingerprint(title, body), fingerprint(title.toUpperCase(), reformatted));
});

test("a different word changes the fingerprint", () => {
  assert.notEqual(fingerprint(title, body), fingerprint(title, body.replace("copertina", "busta")));
  assert.notEqual(fingerprint(title, body), fingerprint("Michelangelo Pittore", body));
});

test("link addresses and tags are not words", () => {
  assert.equal(normalizeWords("", "[testo](https://example.com) <em>due</em>"), "testo due");
});

test("modules can be locked to a style and size", () => {
  const arcs = patternFor("modules", title, body, { style: "arcs", size: 75 });
  const wedges = patternFor("modules", title, body, { style: "wedges", size: 75 });
  assert.match(arcs, /A37\.5 37\.5/);
  assert.match(wedges, /fill="currentColor"/);
  assert.equal(arcs, patternFor("modules", title, body, { style: "arcs", size: 75 }));
});

test("concentric orbits have one to three dots", () => {
  const counts = new Set();
  for (let i = 0; i < 200; i++) {
    counts.add(patternFor("echo", `prova ${i}`, body).match(/<circle/g).length);
  }
  assert.deepEqual([...counts].sort(), [1, 2, 3]);
});

test("true orbits match the animation formula and close after one cycle", () => {
  for (let m = 1; m <= 7; m++) {
    for (let second = 0; second < 60; second += 0.25) {
      const base = (second / 60) * Math.PI * 2;
      const phase = Math.sin((second * Math.PI * 2) / 30) * 4;
      const [x, y] = trueOrbitPoint(m, base);
      assert.ok(Math.abs(x - Math.cos(base * m)) < 1e-9);
      assert.ok(Math.abs(y - Math.sin(base * m + phase)) < 1e-9);
    }
    const [startX, startY] = trueOrbitPoint(m, 0);
    const [endX, endY] = trueOrbitPoint(m, Math.PI * 2);
    assert.ok(Math.hypot(startX - endX, startY - endY) < 1e-9);
  }
});

test("the seeded family contains the seven real orbits and always closes", () => {
  for (let m = 1; m <= 7; m++) {
    for (let step = 0; step < 240; step++) {
      const theta = (step / 240) * Math.PI * 2;
      const [x, y] = familyPoint({ m, amount: 4, beat: 2, shift: 0 }, theta);
      const [realX, realY] = trueOrbitPoint(m, theta);
      assert.ok(Math.hypot(x - realX, y - realY) < 1e-9);
    }
    for (const beat of [1, 2, 3]) {
      const params = { m, amount: 3.1, beat, shift: 1.2 };
      const [ax, ay] = familyPoint(params, 0);
      const [bx, by] = familyPoint(params, Math.PI * 2);
      assert.ok(Math.hypot(ax - bx, ay - by) < 1e-9);
    }
  }
});

test("simple orbits are mirror-symmetric, gentle and never retrace", () => {
  for (const [m, beat] of SIMPLE_PAIRS) {
    const top = Math.min(2.4, (7 - m) / beat);
    assert.ok(m + top * beat <= 7);
    for (const amount of [1, (1 + top) / 2, top]) {
      const params = { m, beat, amount, shift: 0 };
      const distinct = new Set();
      for (let step = 0; step < 720; step++) {
        const theta = (step / 720) * Math.PI * 2;
        const [x, y] = familyPoint(params, theta);
        const [mx, my] = familyPoint(params, -theta);
        assert.ok(Math.abs(x - mx) < 1e-9 && Math.abs(y + my) < 1e-9);
        distinct.add(`${x.toFixed(3)} ${y.toFixed(3)}`);
      }
      assert.ok(distinct.size > 720 * 0.9, `${m}:${beat} retraces (${distinct.size})`);
    }
  }
});

test("safe orbits hold their guarantees by construction", () => {
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  assert.equal(SAFE_PAIRS.length, 15);
  const floor = Math.sqrt(1 - Math.sin(SAFE_AMOUNT));
  for (const [m, beat] of SAFE_PAIRS) {
    assert.equal(gcd(m, beat), 1);
    for (const amount of [0.35, 0.5, 0.65, SAFE_AMOUNT]) {
      const params = { m, beat, amount, shift: 0 };
      const distinct = new Set();
      for (let step = 0; step < 1440; step++) {
        const theta = (step / 1440) * Math.PI * 2;
        const [x, y] = familyPoint(params, theta);
        const [mx, my] = familyPoint(params, -theta);
        assert.ok(Math.hypot(x, y) >= floor - 1e-9);
        assert.ok(Math.abs(x - mx) < 1e-9 && Math.abs(y + my) < 1e-9);
        distinct.add(`${x.toFixed(3)} ${y.toFixed(3)}`);
      }
      assert.ok(distinct.size > 1440 * 0.85, `${m}:${beat} retraces (${distinct.size})`);
    }
  }
});

test("safe covers stay valid and light in both modes", () => {
  for (const mode of ["contour", "knot"]) {
    const drawings = new Set();
    for (let i = 0; i < 200; i++) {
      const drawing = patternFor("safeOrbit", `prova ${i}`, body, { mode, gap: 20 });
      drawings.add(drawing);
      assert.doesNotMatch(drawing, /NaN|undefined|Infinity/);
      assert.equal(drawing.match(/<circle/g).length, 1);
      assert.ok(drawing.length < 24000, `${mode}: ${drawing.length} bytes`);
    }
    assert.equal(drawings.size, 200);
  }
});

test("seeded covers use the chosen pairs, every anchor and a visible dot", () => {
  const known = new Set(SAFE_PAIRS.map(String));
  assert.equal(CHOSEN_PAIRS.length, 7);
  assert.ok(CHOSEN_PAIRS.every((pair) => known.has(String(pair))));
  assert.equal(SAFE_ANCHORS.length, 15);
  const anchors = new Set();
  for (let i = 0; i < 1500; i++) {
    const drawing = patternFor("safeOrbit", `prova ${i}`, body, { mode: "knot", gap: 20 });
    anchors.add(drawing.match(/translate\(([\d.]+ [\d.]+)\)/)[1]);
    const [, x, y] = drawing.match(/<circle cx="([\d.]+)" cy="([\d.]+)"/);
    assert.ok(+x >= 40 && +x <= 560, `x ${x}`);
    assert.ok(+y >= 96 && +y <= 304, `y ${y}`);
  }
  assert.equal(anchors.size, 15);
});

test("the catalog can lock a safe orbit to a pair and an amount", () => {
  for (const pair of SAFE_PAIRS) {
    for (const amount of [0.4, 0.6, 0.8]) {
      const options = { mode: "knot", gap: 20, pair, amount };
      const drawing = patternFor("safeOrbit", pair.join(":"), "catalogo", options);
      assert.equal(drawing, patternFor("safeOrbit", pair.join(":"), "catalogo", options));
      assert.match(drawing, new RegExp(`id="safe-knot-${pair.join("-")}-`));
      assert.doesNotMatch(drawing, /NaN|undefined|Infinity/);
    }
  }
});

test("simple family covers stay valid and light", () => {
  const drawings = new Set();
  for (let i = 0; i < 200; i++) {
    const drawing = patternFor("family", `prova ${i}`, body, { simple: true, gap: 20 });
    drawings.add(drawing);
    assert.doesNotMatch(drawing, /NaN|undefined|Infinity/);
    assert.equal(drawing.match(/<circle/g).length, 1);
    assert.ok(drawing.length < 24000, `${drawing.length} bytes`);
  }
  assert.equal(drawings.size, 200);
});

test("seeded family covers stay valid, light and varied", () => {
  const drawings = new Set();
  for (let i = 0; i < 200; i++) {
    const drawing = patternFor("family", `prova ${i}`, body);
    drawings.add(drawing);
    assert.doesNotMatch(drawing, /NaN|undefined|Infinity/);
    assert.equal(drawing.match(/<circle/g).length, 1);
    assert.match(drawing, /r="3\.5"/);
    assert.match(drawing, /stroke-width="1\.9"/);
    assert.ok(drawing.length < 24000, `${drawing.length} bytes`);
  }
  assert.equal(drawings.size, 200);
});

test("true orbit covers stay valid and light", () => {
  for (let multiplier = 1; multiplier <= 7; multiplier++) {
    for (const contour of [false, true]) {
      for (let i = 0; i < 40; i++) {
        const drawing = patternFor("trueOrbit", `prova ${i}`, body, { multiplier, contour, gap: 20 });
        assert.doesNotMatch(drawing, /NaN|undefined|Infinity/);
        assert.equal(drawing.match(/<circle/g).length, 1);
        assert.ok(drawing.length < 24000, `${drawing.length} bytes`);
      }
    }
  }
});

test("sine and cosine traces cross exactly at the dot", () => {
  for (let i = 0; i < 200; i++) {
    const angle = i * 0.37;
    const phase = Math.sin(i) * 4;
    const field = { cx: 400, cy: 200, radius: 70, omega: 0.02, phase };
    const dot = { x: 400 + 70 * Math.cos(angle), y: 200 + 70 * Math.sin(angle + phase), angle };
    assert.ok(Math.abs(sineAt(dot.x, dot, field) - dot.y) < 1e-9);
    assert.ok(Math.abs(cosineAt(dot.y, dot, field) - dot.x) < 1e-9);
  }
});

test("wave layouts stay valid and light", () => {
  for (const layout of ["pair", "rows", "net"]) {
    for (let i = 0; i < 100; i++) {
      const drawing = patternFor("waves", `prova ${i}`, body, { layout, gap: 14 });
      assert.doesNotMatch(drawing, /NaN|undefined|Infinity/);
      assert.ok(drawing.length < 12000, `${layout}: ${drawing.length} bytes`);
    }
  }
});

test("animation orbits keep one to three dots in the safe area", () => {
  const counts = new Set();
  for (let i = 0; i < 400; i++) {
    const circles = [...patternFor("atom", `prova ${i}`, body).matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)];
    counts.add(circles.length);
    for (const [, x, y] of circles) {
      assert.ok(+x >= 49 && +x <= 551, `x ${x}`);
      assert.ok(+y >= 109 && +y <= 303, `y ${y}`);
    }
  }
  assert.deepEqual([...counts].sort(), [1, 2, 3]);
});

for (const mother of ["loop", "knot", "rosette"]) {
  test(`${mother} contours enclose the orbit and never cross`, () => {
    for (let seed = 0; seed < 40; seed++) {
      const random = createRandom(fingerprint(`seme ${seed}`, mother));
      const curve = fitMother(MOTHERS[mother](random), random.float(0, 6), random.float(0.62, 1));
      const contours = buildContours(curve, 20);
      for (let step = 0; step < 720; step++) {
        const [x, y] = curve((step / 720) * Math.PI * 2);
        assert.ok(Math.hypot(x, y) <= contours.radiusAt(Math.atan2(y, x), 0) + 2);
      }
      for (let ring = 0; ring < 40; ring++) {
        for (let step = 0; step < 90; step++) {
          const angle = (step / 90) * Math.PI * 2;
          assert.ok(contours.radiusAt(angle, ring + 1) > contours.radiusAt(angle, ring));
        }
      }
    }
  });

  test(`${mother} contour drawing stays light`, () => {
    for (let i = 0; i < 60; i++) {
      for (const gap of [14, 20, 28]) {
        const drawing = patternFor("halo", `prova ${i}`, body, { mother, gap });
        assert.doesNotMatch(drawing, /NaN|undefined|Infinity/);
        assert.ok(drawing.length < 24000, `${drawing.length} bytes`);
      }
    }
  });

  test(`${mother} mother orbit is deterministic and valid`, () => {
    const options = { mother, gap: 20 };
    assert.equal(patternFor("echo", title, body, options), patternFor("echo", title, body, options));
    for (let i = 0; i < 100; i++) {
      const drawing = patternFor("echo", `prova ${i}`, body, options);
      assert.doesNotMatch(drawing, /NaN|undefined|Infinity/);
      assert.ok(drawing.length < 12000, `${mother} drawing is ${drawing.length} bytes`);
    }
  });
}

test("lines of one guilloche family never touch", () => {
  for (const twist of [-2.4, -1, 0, 1, 2.4]) {
    const wave = { b: MAX_SQUEEZE / (Math.PI + Math.abs(twist)), lobes: 17, phase: 0.7, twist };
    for (let step = 0; step < 720; step++) {
      const angle = (step / 720) * Math.PI * 2;
      for (let i = 0; i < 40; i++) {
        const gap = warp((i + 1) / 40, angle, wave) - warp(i / 40, angle, wave);
        assert.ok(gap >= (1 - MAX_SQUEEZE) / 40 - 1e-9, `gap ${gap}`);
      }
    }
  }
});

test("contour lines are traced as continuous lines", () => {
  const box = { width: 600, height: 400 };
  for (let seed = 0; seed < 30; seed++) {
    const grid = sampleRelief(makeRelief(createRandom(fingerprint(`rilievo ${seed}`, body)), box), box);
    const lines = traceLevel(grid, (grid.low + grid.high) / 2);
    assert.ok(lines.length > 0);
    assert.ok(lines.every(({ points }) => points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))));
  }
});

test("woven tiles connect on every edge and arcs never meet", () => {
  for (const size of [44, 52, 60, 72, 88, 104]) {
    for (let lines = 2; lines <= 6; lines++) {
      const radii = tileRadii(size, lines);
      radii.forEach((r, i) => assert.ok(Math.abs(size - r - radii[lines - 1 - i]) < 1e-9));
      const reach = Math.max(...radii) * (1 + 2 * TILE_BELLY) / 4;
      assert.ok(reach < size - reach);
    }
  }
});

test("chaotic tiles meet their half-size neighbours on every edge", () => {
  for (const lines of [4, 6, 8, 12]) {
    const size = lines * 10;
    const big = edgePositions(size, lines * 2);
    const small = edgePositions(size / 2, lines);
    const joined = [...small, ...small.map((p) => p + size / 2)];
    joined.forEach((p, i) => assert.ok(Math.abs(p - big[i]) < 1e-9));
    for (const kind of WEAVE_KINDS) assert.doesNotMatch(weaveMotif(kind, size, lines), /NaN|undefined/);
  }
});

test("the same text never reuses tile ids across weave characters", () => {
  const variants = [undefined, ...Object.keys(CHARACTERS)];
  const ids = variants.flatMap((character) => [...patternFor("weave", title, body, { character }).matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  assert.equal(new Set(ids).size, ids.length);
});

test("curves inside a weave tile never cross", () => {
  const curves = (d) => [...d.matchAll(/M([\d.-]+) ([\d.-]+)Q([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+)/g)].map((m) => {
    const [a, b, c, e, f, g] = m.slice(1).map(Number);
    return Array.from({ length: 33 }, (_, i) => {
      const [t, u] = [i / 32, 1 - i / 32];
      return [u * u * a + 2 * u * t * c + t * t * f, u * u * b + 2 * u * t * e + t * t * g];
    });
  });
  const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const meet = (A, B) => A.slice(1).some((q, i) => B.slice(1).some((s, j) =>
    side(A[i], q, B[j]) * side(A[i], q, s) < 0 && side(B[j], s, A[i]) * side(B[j], s, q) < 0));
  for (const kind of ["arcs", "flipped", "caps"]) {
    for (const lines of [4, 6, 8, 12, 16, 24]) {
      const drawn = curves(weaveMotif(kind, lines * 14, lines));
      drawn.forEach((curve, i) => drawn.slice(i + 1).forEach((other) => assert.ok(!meet(curve, other), `${kind} ${lines}`)));
    }
  }
});

test("kind shares always sum to one and respect the cap", () => {
  for (const main of Object.values(CHARACTERS)) {
    for (const accent of Object.values(CHARACTERS)) {
      if (main === accent) continue;
      for (const amount of [0.15, 0.25, 0.35]) {
        const shares = [...kindShares(main, accent, amount).values()];
        assert.ok(Math.abs(shares.reduce((a, b) => a + b, 0) - 1) < 1e-9);
        assert.ok(Math.max(...shares) <= MAX_KIND_SHARE + 1e-9);
      }
    }
  }
});

test("every weave plan mixes tile sizes and kinds without any retry", () => {
  const box = { width: 600, height: 400 };
  let worst = 0;
  for (let i = 0; i < 3000; i++) {
    const { tiles } = planWeave(createRandom(fingerprint(`piano ${i}`, body)), box);
    const seen = tiles.filter((tile) => tile.seen > 0);
    assert.ok(new Set(seen.map((tile) => tile.size)).size >= 2, `cover ${i} has one tile size`);
    const areas = new Map();
    for (const tile of seen) areas.set(tile.kind, (areas.get(tile.kind) ?? 0) + tile.seen);
    assert.ok(areas.size >= 2, `cover ${i} has one kind`);
    const total = [...areas.values()].reduce((a, b) => a + b, 0);
    worst = Math.max(worst, Math.max(...areas.values()) / total);
  }
  assert.ok(worst < 0.9, `largest kind share ${worst}`);
});

test("every weave character stays valid and light", () => {
  for (const character of Object.keys(CHARACTERS)) {
    const drawings = new Set();
    for (let i = 0; i < 150; i++) {
      const drawing = patternFor("weave", `prova ${i}`, body, { character });
      drawings.add(drawing);
      assert.doesNotMatch(drawing, /NaN|undefined|Infinity/);
      assert.ok(drawing.length <= WEAVE_LIMIT, `${character}: ${drawing.length} bytes`);
    }
    assert.equal(drawings.size, 150);
  }
});

test("deformed rules keep their order", () => {
  const box = { width: 600, height: 400 };
  for (let seed = 0; seed < 25; seed++) {
    const field = makeRuledField(createRandom(fingerprint(`righe ${seed}`, body)), box);
    for (let u = -field.reach; u <= field.reach; u += 13) {
      for (let v = -field.span; v < field.span; v += 7) {
        assert.ok(field.shift(u, v + 7) - field.shift(u, v) >= 7 * (1 - RULED_SQUEEZE) * 0.9);
      }
    }
  }
});

test("the ground stops where the rosette passes", () => {
  const line = Array.from({ length: 11 }, (_, x) => [x, 0]);
  assert.deepEqual(cutRuns([line], (x) => x >= 4 && x <= 6).map((run) => run.length), [4, 4]);
  for (let i = 0; i < 100; i++) {
    const drawing = patternFor("banknote", `prova ${i}`, body);
    assert.match(drawing, /class="cover__ground"/);
    assert.match(drawing, /class="cover__rings"/);
  }
});

for (const [name, limit] of [["weave", WEAVE_LIMIT], ["banknote", BANKNOTE_LIMIT], ["guilloche", GUILLOCHE_LIMIT], ["ruled", RULED_LIMIT], ["tiles", 24000], ["flow", FLOW_LIMIT], ["isolines", ISOLINE_LIMIT]]) {
  test(`${name} covers stay light and all differ`, () => {
    const drawings = new Set();
    for (let i = 0; i < 300; i++) {
      const drawing = patternFor(name, `prova ${i}`, body);
      drawings.add(drawing);
      assert.doesNotMatch(drawing, /NaN|undefined|Infinity/);
      assert.ok(drawing.length < limit + 200, `${drawing.length} bytes`);
      assert.ok((drawing.match(/<path|<use/g) ?? []).length > 3, "too few lines");
    }
    assert.equal(drawings.size, 300);
  });
}

for (const name of Object.keys(GENERATORS)) {
  test(`${name} is deterministic and varies with the text`, () => {
    assert.equal(patternFor(name, title, body), patternFor(name, title, body));
    const drawings = new Set(Array.from({ length: 24 }, (_, i) => patternFor(name, `titolo ${i}`, body)));
    assert.equal(drawings.size, 24);
  });

  test(`${name} produces valid coordinates`, () => {
    for (let i = 0; i < 100; i++) assert.doesNotMatch(patternFor(name, `prova ${i}`, body), /NaN|undefined|Infinity/);
  });
}

test("text color is the most readable one, and unreadable colors stop the build", () => {
  assert.equal(readableText("#1b98e0"), INK);
  assert.equal(readableText("#2f2920"), CREAM);
  assert.ok(contrast("#000", "#fff") > 20.9);
  assert.throws(() => readableText("#8f7f66"), /non è leggibile/);
  assert.throws(() => readableText("blu"), /Colore non valido/);
});

test("inlined SVGs inherit color, stay private and refuse active content", () => {
  const source = '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="10" height="10" viewBox="0 0 10 10"><defs><path id="a" d="M0 0"/></defs><use xlink:href="#a" fill="url(#a)"/></svg>';
  const html = inlineSvg(source, { scope: "s1" });
  assert.match(html, /^<svg class="cover__graphic" viewBox="0 0 10 10" aria-hidden="true">/);
  assert.match(html, /id="s1-a"/);
  assert.match(html, /href="#s1-a"/);
  assert.match(html, /url\(#s1-a\)/);
  assert.doesNotMatch(html, /xlink|width="10"/);
  assert.match(inlineSvg(source, { scope: "s", alt: 'Un "segno"' }), /role="img" aria-label="Un &quot;segno&quot;"/);
  assert.throws(() => inlineSvg('<svg viewBox="0 0 1 1"><script>x</script></svg>', { scope: "s" }), /script/);
  assert.throws(() => inlineSvg('<svg viewBox="0 0 1 1" onload="x()"></svg>', { scope: "s" }), /script/);
  assert.throws(() => inlineSvg("<svg></svg>", { scope: "s" }), /viewBox/);
});

test("graphic covers require a color, a media folder and a supported file", () => {
  const input = "./test/fixtures/grafica.njk";
  const root = "test/fixtures";
  const valid = { title: "Prova", graphic: "./media/colline.svg", color: "#1b98e0" };
  const cover = graphicCover(valid, input, root);
  assert.equal(cover.text, INK);
  assert.match(cover.html, /class="cover__graphic"/);
  assert.match(graphicCover({ ...valid, graphic: "./media/archi.webp", alt: "Archi" }, input, root).html, /src="\/media\/archi\.webp" alt="Archi"/);
  assert.throws(() => graphicCover({ ...valid, color: undefined }, input, root), /richiede un colore/);
  assert.throws(() => graphicCover({ ...valid, color: "#8f7f66" }, input, root), /non è leggibile/);
  assert.throws(() => graphicCover({ ...valid, graphic: "./media/manca.svg" }, input, root), /non trovato/);
  assert.throws(() => graphicCover({ ...valid, graphic: "../../package.json" }, input, root), /cartella media/);
});

test("photo settings need a description and valid focus and corner", () => {
  const photo = { src: "./media/a.jpg", alt: "Una foto" };
  assert.deepEqual(parsePhoto({ title: "T", photo }), { src: photo.src, alt: photo.alt, focus: "50% 50%", label: "bottom-left" });
  assert.throws(() => parsePhoto({ title: "T", photo: { src: photo.src } }), /descrizione/);
  assert.throws(() => parsePhoto({ title: "T", photo: { ...photo, alt: "  " } }), /descrizione/);
  assert.throws(() => parsePhoto({ title: "T", photo: { ...photo, focus: "120% 10%" } }), /punto focale/);
  assert.throws(() => parsePhoto({ title: "T", photo: { ...photo, label: "center" } }), /etichetta/);
  assert.throws(() => parsePhoto({ title: "T", photo: { ...photo, src: "./media/a.gif" } }), /JPEG o PNG/);
});

test("masters with personal metadata or oversized sides stop the build", async () => {
  const folder = mkdtempSync(join(tmpdir(), "covers-"));
  try {
    const base = { create: { width: 40, height: 30, channels: 3, background: "#336699" } };
    const clean = join(folder, "pulita.jpg");
    await sharp(base).jpeg().toFile(clean);
    assert.deepEqual(await masterProblems(clean), []);
    await checkMasters([folder]);
    const located = join(folder, "gps.jpg");
    await sharp(base).withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "45/1 28/1 0/1" } }).jpeg().toFile(located);
    assert.ok((await masterProblems(located)).includes("dati EXIF"));
    await assert.rejects(checkMasters([folder]), /gps\.jpg: dati EXIF/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("titles get typographic apostrophes and covers ignore the difference", () => {
  assert.equal(smartApostrophes("L'idea dell'anno, un po' tardi"), "L’idea dell’anno, un po’ tardi");
  assert.equal(smartApostrophes("Nessun apostrofo"), "Nessun apostrofo");
  assert.equal(fingerprint("L'idea", "un'altra"), fingerprint("L’idea", "un’altra"));
});
