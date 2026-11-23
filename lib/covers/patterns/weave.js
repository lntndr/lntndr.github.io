import { TAU } from "./polyline.js";

export const WEAVE_LIMIT = 13000;
export const WEAVE_KINDS = ["arcs", "flipped", "cross", "over", "under", "caps"];
const n = (value) => +value.toFixed(1);

// Lines cross every edge at a constant pitch, so a tile always meets its half-size neighbours.
export const edgePositions = (size, lines) =>
  Array.from({ length: lines }, (_, index) => ((index + 0.5) * size) / lines);

function arcs(size, positions, mirror) {
  const x = (value) => n(mirror ? size - value : value);
  let d = "";
  for (const r of positions) {
    // The bend fades toward the far corner, keeping arcs evenly spaced along the diagonal.
    const c = r / 2 + (0.45 * r * (size - r)) / size;
    d += `M${x(r)} 0Q${x(c)} ${n(c)} ${x(0)} ${n(r)}`;
    d += `M${x(size - r)} ${n(size)}Q${x(size - c)} ${n(size - c)} ${x(size)} ${n(size - r)}`;
  }
  return d;
}

function weaveLines(size, positions, gap, swap) {
  const point = (a, b) => (swap ? `${n(b)} ${n(a)}` : `${n(a)} ${n(b)}`);
  let d = "";
  for (const p of positions) d += `M${point(p, 0)}L${point(p, size)}`;
  for (const p of positions) {
    let start = 0;
    for (const crossing of positions) {
      d += `M${point(start, p)}L${point(crossing - gap, p)}`;
      start = crossing + gap;
    }
    d += `M${point(start, p)}L${point(size, p)}`;
  }
  return d;
}

function caps(size, positions) {
  let d = "";
  for (const y of positions.slice(0, positions.length / 2)) {
    const depth = n((size / 2 - y) * 0.96);
    const [near, far, mid, end] = [n(y), n(size - y), n(size / 2), n(size)];
    d += `M0 ${near}Q${depth} ${mid} 0 ${far}`;
    d += `M${end} ${near}Q${n(size - depth)} ${mid} ${end} ${far}`;
    d += `M${near} 0Q${mid} ${depth} ${far} 0`;
    d += `M${near} ${end}Q${mid} ${n(size - depth)} ${far} ${end}`;
  }
  return d;
}

export function weaveMotif(kind, size, lines) {
  const positions = edgePositions(size, lines);
  const gap = Math.min(2.4, (size / lines) * 0.22);
  if (kind === "arcs") return arcs(size, positions, false);
  if (kind === "flipped") return arcs(size, positions, true);
  if (kind === "over") return weaveLines(size, positions, gap, false);
  if (kind === "under") return weaveLines(size, positions, gap, true);
  if (kind === "caps") return caps(size, positions);
  return positions.map((p) => `M${n(p)} 0V${n(size)}M0 ${n(p)}H${n(size)}`).join("");
}

// Each cover mixes a main character with a smaller share of a second one.
export const CHARACTERS = {
  labirinto: { arcs: 1, flipped: 0.7 },
  circuito: { arcs: 0.8, flipped: 0.8, cross: 0.5 },
  cesto: { over: 1, under: 1, arcs: 0.15, flipped: 0.15 },
  cellule: { caps: 1, arcs: 0.5, flipped: 0.5 },
  reticolo: { cross: 1, caps: 0.3, arcs: 0.2, flipped: 0.2 },
};
// No kind of tile can take more than this share of a cover.
export const MAX_KIND_SHARE = 0.6;
const LINE_STEPS = [[8, 4], [12, 6], [16, 8, 4]];
const MAX_ROOT = 230;
const TURNS = [0, 0, 0, 0, 15, 30, 45, 45, 60, 75];

const makeRegions = (random) => {
  const waves = Array.from({ length: 3 }, () => {
    const angle = random.float(0, TAU);
    const frequency = TAU / random.float(180, 620);
    return { fx: Math.cos(angle) * frequency, fy: Math.sin(angle) * frequency, phase: random.float(0, TAU) };
  });
  return (x, y) => waves.reduce((sum, w) => sum + Math.sin(w.fx * x + w.fy * y + w.phase), 0) / 3;
};

// Blends two characters and caps every kind, moving the excess to the others.
export function kindShares(main, accent, amount) {
  const shares = new Map();
  const add = (character, part) => {
    const total = Object.values(character).reduce((sum, value) => sum + value, 0);
    for (const [kind, value] of Object.entries(character)) {
      shares.set(kind, (shares.get(kind) ?? 0) + (part * value) / total);
    }
  };
  add(main, 1 - amount);
  add(accent, amount);
  for (let pass = 0; pass < WEAVE_KINDS.length; pass++) {
    const excess = [...shares.values()].reduce((sum, value) => sum + Math.max(0, value - MAX_KIND_SHARE), 0);
    if (excess < 1e-9) break;
    const room = [...shares.values()].reduce((sum, value) => sum + Math.max(0, MAX_KIND_SHARE - value), 0);
    for (const [kind, value] of shares) {
      shares.set(kind, value > MAX_KIND_SHARE ? MAX_KIND_SHARE : value + (excess * (MAX_KIND_SHARE - value)) / room);
    }
  }
  return shares;
}

// Takes items in score order until they cover the wanted share of the visible area.
function takeShare(items, share) {
  const total = items.reduce((sum, item) => sum + item.seen, 0);
  const ordered = [...items].sort((a, b) => b.score - a.score);
  const taken = [];
  let area = 0;
  for (const item of ordered) {
    if (taken.length && area >= total * share) break;
    if (taken.length === ordered.length - 1 && taken.length) break;
    taken.push(item);
    area += item.seen;
  }
  return new Set(taken);
}

// Everything is decided once, from the seed: scale, what splits, and which kind goes where.
export function planWeave(random, { width, height }, options = {}) {
  const names = Object.keys(CHARACTERS);
  const main = options.character ?? random.pick(names);
  const accent = random.pick(names.filter((name) => name !== main));
  const steps = main === "cesto" ? LINE_STEPS[0] : random.pick(LINE_STEPS);
  const pitch = random.int(12, Math.min(19, Math.floor(MAX_ROOT / steps[0])));
  const rootSize = pitch * steps[0];
  const turn = random.pick(TURNS);
  const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const [cx, cy] = [width * random.float(0.3, 0.7), height * random.float(0.3, 0.7)];
  const kindRegion = makeRegions(random);
  const splitRegion = makeRegions(random);

  const toBox = (u, v) => [cx + u * cos - v * sin, cy + u * sin + v * cos];
  const visible = (u, v, size) => {
    const [x, y] = toBox(u + size / 2, v + size / 2);
    const margin = size * 0.75;
    return x > -margin && x < width + margin && y > -margin && y < height + margin;
  };
  // The share of a tile the reader can see, leaving out the corner under the title.
  const seenArea = (u, v, size) => {
    let hits = 0;
    for (let a = 0; a < 6; a++) {
      for (let b = 0; b < 6; b++) {
        const [x, y] = toBox(u + ((a + 0.5) * size) / 6, v + ((b + 0.5) * size) / 6);
        if (x >= 0 && x <= width && y >= 0 && y <= height && !(x < 330 && y < 90)) hits++;
      }
    }
    return (hits / 36) * size * size;
  };
  const makeTile = (u, v, size, lines) => ({ u, v, size, lines, seen: seenArea(u, v, size) });

  const reach = Math.ceil(Math.hypot(width, height) / rootSize) + 1;
  let tiles = [];
  for (let row = -reach; row <= reach; row++) {
    for (let column = -reach; column <= reach; column++) {
      const [u, v] = [column * rootSize, row * rootSize];
      if (visible(u, v, rootSize)) tiles.push(makeTile(u, v, rootSize, steps[0]));
    }
  }

  for (const [index, lines] of steps.slice(0, -1).entries()) {
    const candidates = tiles.filter((tile) => tile.lines === lines && tile.seen > 0);
    for (const tile of candidates) {
      tile.score = splitRegion(...toBox(tile.u + tile.size / 2, tile.v + tile.size / 2)) + random.float(-0.25, 0.25);
    }
    const chosen = takeShare(candidates, random.float(0.35, 0.75));
    const nextLines = steps[index + 1];
    tiles = tiles.flatMap((tile) => {
      if (!chosen.has(tile)) return [tile];
      const half = tile.size / 2;
      return [[0, 0], [half, 0], [0, half], [half, half]]
        .filter(([du, dv]) => visible(tile.u + du, tile.v + dv, half))
        .map(([du, dv]) => makeTile(tile.u + du, tile.v + dv, half, nextLines));
    });
  }

  const shares = kindShares(CHARACTERS[main], CHARACTERS[accent], random.float(0.15, 0.35));
  const kinds = [...shares.keys()];
  for (let index = kinds.length - 1; index > 0; index--) {
    const other = random.int(0, index);
    [kinds[index], kinds[other]] = [kinds[other], kinds[index]];
  }
  for (const tile of tiles) {
    tile.score = kindRegion(...toBox(tile.u + tile.size / 2, tile.v + tile.size / 2)) + random.float(-0.15, 0.15);
  }
  // Tiles in score order are cut into runs of the wanted area, so neighbours tend to share a kind.
  const total = tiles.reduce((sum, tile) => sum + tile.seen, 0) || 1;
  let covered = 0;
  for (const tile of [...tiles].sort((a, b) => a.score - b.score)) {
    const middle = (covered + tile.seen / 2) / total;
    covered += tile.seen;
    let edge = 0;
    tile.kind = kinds.at(-1);
    for (const kind of kinds) {
      edge += shares.get(kind);
      if (middle <= edge) {
        tile.kind = kind;
        break;
      }
    }
    // Over-and-under detail is only legible, and affordable, on small tiles.
    if ((tile.kind === "over" || tile.kind === "under") && tile.lines > 8) tile.kind = "cross";
  }
  return { tiles, cx, cy, turn, character: main };
}

// A multi-scale Truchet weave, drawn in one pass from its plan.
export function weave(random, box, options = {}) {
  const { tiles, cx, cy, turn } = planWeave(random, box, options);
  // Locked characters get their own prefix, so one text can appear in several variants on a page.
  const id = `w${options.character ?? ""}${random.int(0, 0x7fffffff).toString(36)}-`;
  const used = new Map();
  let uses = "";
  for (const tile of tiles) {
    const key = `${tile.size}${tile.kind}`;
    if (!used.has(key)) used.set(key, { ref: `${id}${used.size}`, d: weaveMotif(tile.kind, tile.size, tile.lines) });
    uses += `<use href="#${used.get(key).ref}" x="${n(tile.u)}" y="${n(tile.v)}"/>`;
  }
  const defs = [...used.values()].map(({ ref, d }) => `<path id="${ref}" vector-effect="non-scaling-stroke" d="${d}"/>`).join("");
  return `<defs>${defs}</defs><g class="cover__rings" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" transform="translate(${n(cx)} ${n(cy)}) rotate(${n(turn)})">${uses}</g>`;
}
