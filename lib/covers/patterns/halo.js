import { fitMother, MOTHERS } from "./echo.js";

const n = (value) => +value.toFixed(1);
const TAU = Math.PI * 2;
const HARMONICS = 8;

// Outer radius of a curve for each direction around its center.
function outerRadius(curve, bins = 360) {
  const radii = new Array(bins).fill(0);
  for (let step = 0; step < bins * 8; step++) {
    const [x, y] = curve((step / (bins * 8)) * TAU);
    const bin = Math.floor((((Math.atan2(y, x) / TAU) % 1) + 1) % 1 * bins) % bins;
    radii[bin] = Math.max(radii[bin], Math.hypot(x, y));
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let bin = 0; bin < bins; bin++) {
      if (!radii[bin]) radii[bin] = radii[(bin + bins - 1) % bins];
    }
  }
  return radii;
}

// Builds smooth contours around a curve. Higher rings lose detail and become rounder.
export function buildContours(curve, gap, margin = 6) {
  const radii = outerRadius(curve);
  const bins = radii.length;
  const terms = [];
  let mean = radii.reduce((sum, value) => sum + value, 0) / bins;

  for (let h = 1; h <= HARMONICS; h++) {
    let a = 0;
    let b = 0;
    radii.forEach((value, bin) => {
      const angle = (bin + 0.5) / bins * TAU;
      a += value * Math.cos(h * angle);
      b += value * Math.sin(h * angle);
    });
    terms.push({ h, a: (a * 2) / bins, b: (b * 2) / bins });
  }

  const wave = (angle, ring, softness) => terms.reduce(
    (sum, { h, a, b }) => sum + (a * Math.cos(h * angle) + b * Math.sin(h * angle)) * Math.exp(-h * h * ring * softness),
    0,
  );

  // The first contour must enclose the whole curve.
  let shortfall = 0;
  radii.forEach((value, bin) => {
    const angle = (bin + 0.5) / bins * TAU;
    shortfall = Math.max(shortfall, value - (mean + wave(angle, 0, 0)));
  });
  mean += shortfall + margin;

  // Picks the fastest rounding that keeps neighboring rings well apart.
  const keepsApart = (softness) => {
    for (let ring = 0; ring < 12; ring++) {
      for (let step = 0; step < 180; step++) {
        const angle = (step / 180) * TAU;
        if (gap + wave(angle, ring + 1, softness) - wave(angle, ring, softness) < gap * 0.55) return false;
      }
    }
    return true;
  };
  const softness = [0.16, 0.12, 0.09, 0.06, 0.04, 0.025, 0.015, 0.01, 0.005, 0.002].find(keepsApart) ?? 0.001;

  const radiusAt = (angle, ring) => mean + ring * gap + wave(angle, ring, softness);
  const detail = (ring) => terms.reduce(
    (highest, { h, a, b }) => (Math.hypot(a, b) * Math.exp(-h * h * ring * softness) >= 0.8 ? h : highest),
    0,
  );
  return { radiusAt, detail, mean };
}

function ringMarkup(contours, ring) {
  const active = contours.detail(ring);
  if (!active) {
    const r = n(contours.radiusAt(0, ring));
    return `M${r} 0A${r} ${r} 0 1 0 ${-r} 0A${r} ${r} 0 1 0 ${r} 0Z`;
  }
  const nodes = Math.min(30, Math.max(12, active * 5));
  const points = Array.from({ length: nodes }, (_, index) => {
    const angle = (index / nodes) * TAU;
    const radius = contours.radiusAt(angle, ring);
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  });
  const middle = (index) => {
    const [a, b] = [points[index], points[(index + 1) % nodes]];
    return [n((a[0] + b[0]) / 2), n((a[1] + b[1]) / 2)];
  };
  let [px, py] = middle(nodes - 1);
  let d = `M${px} ${py}`;
  for (let index = 0; index < nodes; index++) {
    const [cx, cy] = points[index].map(n);
    const [ex, ey] = middle(index);
    d += `q${n(cx - px)} ${n(cy - py)} ${n(ex - px)} ${n(ey - py)}`;
    [px, py] = [ex, ey];
  }
  return `${d}z`;
}

// A mother orbit wrapped in smooth contours that spread to the edges of the tile.
export function halo(random, { width, height }, options = {}) {
  const gap = options.gap ?? random.pick([14, 20, 28]);
  const kind = options.mother ?? random.pick(["knot", "loop", "rosette"]);
  const stretch = random.float(0.62, 1);
  const turn = random.float(0, TAU);
  const size = random.float(0.62, 0.95);
  const cx = n(width * random.float(0.42, 0.7));
  const cy = n(height * random.float(0.46, 0.68));
  const fitted = fitMother(MOTHERS[kind](random), turn, stretch);
  const curve = (t) => fitted(t).map((value) => value * size);
  const contours = buildContours(curve, gap);
  const corner = Math.max(
    ...[[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => Math.hypot(x - cx, y - cy)),
  );

  const rings = [];
  for (let ring = 0; ring < 70; ring++) {
    rings.push(ringMarkup(contours, ring));
    if (contours.mean + ring * gap > corner + gap * 3) break;
  }

  const mother = Array.from({ length: 180 }, (_, step) => curve((step / 180) * TAU).map(n).join(" "));

  const placeDot = (taken) => {
    for (let attempt = 0; attempt < 60; attempt++) {
      const angle = random.float(0, TAU);
      const radius = contours.radiusAt(angle, random.int(0, Math.max(0, rings.length - 1)));
      const candidate = [radius * Math.cos(angle) + cx, radius * Math.sin(angle) + cy];
      const inside = candidate[0] > 240 && candidate[0] < width - 20 && candidate[1] > 140 && candidate[1] < height - 20;
      if (inside && taken.every(([a, b]) => Math.hypot(a - candidate[0], b - candidate[1]) > 70)) return candidate;
    }
    return null;
  };
  const dots = [placeDot([]) ?? [cx, cy]];
  const count = random.int(1, 3);
  while (dots.length < count) {
    const next = placeDot(dots);
    if (!next) break;
    dots.push(next);
  }
  const circles = dots.map(([x, y]) => `<circle cx="${n(x)}" cy="${n(y)}" r="9"/>`).join("");

  return `<g class="cover__rings" transform="translate(${cx} ${cy})" fill="none" stroke="currentColor" stroke-width="1"><path vector-effect="non-scaling-stroke" d="M${mother.join("L")}Z${rings.join("")}"/></g><g fill="currentColor">${circles}</g>`;
}

// The animated circle's own orbit at one instant, with its dots and smooth contours.
export function atom(random, { width, height }, options = {}) {
  const gap = options.gap ?? random.pick([14, 20, 28]);
  const seconds = random.float(0, 60);
  const base = (seconds / 60) * TAU;
  const phase = Math.sin((seconds * TAU) / 30) * 4;
  const radius = random.float(60, 78);
  const cx = n(random.float(372, 450));
  const cy = n(random.float(195, 215));
  const curve = (t) => [Math.cos(t) * radius, Math.sin(t + phase) * radius];
  const contours = buildContours(curve, gap);
  const corner = Math.max(
    ...[[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => Math.hypot(x - cx, y - cy)),
  );

  const rings = [];
  for (let ring = 0; ring < 70; ring++) {
    rings.push(ringMarkup(contours, ring));
    if (contours.mean + ring * gap > corner + gap * 3) break;
  }

  const orbit = Array.from({ length: 120 }, (_, step) => curve((step / 120) * TAU).map(n).join(" "));
  const count = random.int(1, 3);
  const dots = [];
  for (let multiplier = 1; multiplier <= 7 && dots.length < count; multiplier++) {
    const [x, y] = curve(base * multiplier);
    if (dots.every(([a, b]) => Math.hypot(a - x, b - y) > 26)) dots.push([x, y]);
  }
  const circles = dots.map(([x, y]) => `<circle cx="${n(x + cx)}" cy="${n(y + cy)}" r="9"/>`).join("");

  return `<g class="cover__rings" transform="translate(${cx} ${cy})" fill="none" stroke="currentColor" stroke-width="1"><path vector-effect="non-scaling-stroke" d="M${orbit.join("L")}Z${rings.join("")}"/></g><g fill="currentColor">${circles}</g>`;
}

// The real path of dot m in the animation over its 60-second cycle.
export const trueOrbitPoint = (multiplier, theta) => [
  Math.cos(multiplier * theta),
  Math.sin(multiplier * theta + 4 * Math.sin(2 * theta)),
];

// One of the seven real orbits, with one dot on it and optional smooth contours.
export function trueOrbit(random, { width, height }, options = {}) {
  const gap = options.gap ?? random.pick([14, 20, 28]);
  const multiplier = options.multiplier ?? random.int(1, 7);
  const contour = options.contour ?? true;
  const radius = random.float(80, 88);
  const cx = n(random.float(372, 450));
  const cy = n(random.float(196, 204));
  const curve = (t) => trueOrbitPoint(multiplier, t).map((value) => value * radius);

  let instant = random.float(0, TAU);
  for (let attempt = 0; attempt < 32; attempt++) {
    const [x, y] = curve(instant);
    if (x >= -10 && y >= -30) break;
    instant = random.float(0, TAU);
  }
  const [dotX, dotY] = curve(instant);

  const orbit = Array.from({ length: 420 }, (_, step) => curve((step / 420) * TAU).map(n).join(" "));
  let rings = "";
  if (contour) {
    const contours = buildContours(curve, gap);
    const corner = Math.max(
      ...[[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => Math.hypot(x - cx, y - cy)),
    );
    for (let ring = 0; ring < 70; ring++) {
      rings += ringMarkup(contours, ring);
      if (contours.mean + ring * gap > corner + gap * 3) break;
    }
  }

  return `<g class="cover__rings" transform="translate(${cx} ${cy})" fill="none" stroke="currentColor" stroke-width="1"><path vector-effect="non-scaling-stroke" d="M${orbit.join("L")}Z${rings}"/></g><g fill="currentColor"><circle cx="${n(dotX + cx)}" cy="${n(dotY + cy)}" r="9"/></g>`;
}

// The animation's family of curves. With m in 1..7, amount 4, beat 2 and shift 0
// it is exactly the real path of a dot.
export const familyPoint = ({ m, amount, beat, shift }, theta) => [
  Math.cos(m * theta),
  Math.sin(m * theta + amount * Math.sin(beat * theta) + shift),
];

// Coprime frequency pairs, so no curve retraces itself.
export const SIMPLE_PAIRS = [[1, 1], [1, 2], [1, 3], [2, 1], [2, 3], [3, 1], [3, 2], [4, 1], [4, 3], [5, 1], [5, 2]];

// With no shift, the curve mirrors itself: theta and -theta give the same x and opposite y.
function simpleParams(random) {
  const [m, beat] = random.pick(SIMPLE_PAIRS);
  return { m, beat, amount: random.float(1, Math.min(2.4, (7 - m) / beat)), shift: 0 };
}

// An orbit of the family drawn from the seed, with contours that thin out as they spread.
export function family(random, { width, height }, options = {}) {
  const gap = options.gap ?? 20;
  let params;
  if (options.simple) {
    params = simpleParams(random);
  } else {
    const beat = random.int(1, 3);
    params = {
      m: random.int(1, 7),
      beat,
      amount: random.float(1.5, Math.min(5, 10 / beat)),
      shift: random.float(0, TAU),
    };
  }
  const upright = options.simple ? random.next() < 0.5 : false;
  const radius = random.float(50, 62);
  const cx = n(random.float(380, 450));
  const cy = n(random.float(192, 212));
  const curve = (t) => {
    const [x, y] = familyPoint(params, t).map((value) => value * radius);
    return upright ? [y, x] : [x, y];
  };

  let instant = random.float(0, TAU);
  for (let attempt = 0; attempt < 32; attempt++) {
    const [x, y] = curve(instant);
    if (x >= -10 && y >= -20) break;
    instant = random.float(0, TAU);
  }
  const [dotX, dotY] = curve(instant);

  const contours = buildContours(curve, gap, gap * 0.7);
  const corner = Math.max(
    ...[[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => Math.hypot(x - cx, y - cy)),
  );
  const tiers = new Map();
  for (let ring = 0; ring < 70; ring++) {
    const weight = Math.max(1, +(1.7 - ring * 0.12).toFixed(1));
    tiers.set(weight, (tiers.get(weight) ?? "") + ringMarkup(contours, ring));
    if (contours.mean + ring * gap > corner + gap * 3) break;
  }
  const contourPaths = [...tiers]
    .map(([weight, d]) => `<path vector-effect="non-scaling-stroke" stroke-width="${weight}" d="${d}"/>`)
    .join("");
  const samples = options.simple ? 240 : 420;
  const orbit = Array.from({ length: samples }, (_, step) => curve((step / samples) * TAU).map(n).join(" "));

  return `<g class="cover__rings" transform="translate(${cx} ${cy})" fill="none" stroke="currentColor"><path vector-effect="non-scaling-stroke" stroke-width="1.9" d="M${orbit.join("L")}Z"/>${contourPaths}</g><g fill="currentColor"><circle cx="${n(dotX + cx)}" cy="${n(dotY + cy)}" r="3.5"/></g>`;
}

// Safe by construction: coprime frequencies never retrace, no shift gives a mirror axis,
// and an amount below pi/2 keeps the radius at least sqrt(1 - sin(amount)).
export const SAFE_PAIRS = [
  [1, 1], [1, 2], [1, 3], [1, 4], [1, 5],
  [2, 1], [2, 3], [2, 5],
  [3, 1], [3, 2], [3, 4], [3, 5],
  [4, 1], [4, 3], [4, 5],
];
export const SAFE_AMOUNT = 0.8;

// The pairs chosen by eye from the catalog.
export const CHOSEN_PAIRS = [[1, 1], [1, 3], [1, 4], [1, 5], [2, 1], [2, 3], [2, 5]];
// Orbit centers that keep the dot visible in every tile crop.
export const SAFE_ANCHORS = [290, 335, 380, 425, 470].flatMap((x) => [170, 195, 215].map((y) => [x, y]));

export function safeParams(random) {
  const [m, beat] = random.pick(CHOSEN_PAIRS);
  return { m, beat, amount: random.float(0.35, SAFE_AMOUNT), shift: 0 };
}

// An orbit from the safe family, wrapped in smooth contours or in knotted copies of itself.
export function safeOrbit(random, { width, height }, options = {}) {
  const gap = options.gap ?? 20;
  const mode = options.mode ?? "contour";
  const fixed = options.pair;
  const id = `safe-${mode}-${fixed ? `${fixed.join("-")}-${String(options.amount).replace(".", "")}` : random.int(0, 0x7fffffff).toString(36)}`;
  const params = fixed
    ? { m: fixed[0], beat: fixed[1], amount: options.amount, shift: 0 }
    : safeParams(random);
  const turn = fixed ? 0 : random.float(0, TAU);
  const radius = fixed ? 56 : random.float(50, 62);
  const [cx, cy] = fixed ? [width / 2, height / 2] : random.pick(SAFE_ANCHORS);
  const [cosTurn, sinTurn] = [Math.cos(turn), Math.sin(turn)];
  const curve = (t) => {
    const [x, y] = familyPoint(params, t).map((value) => value * radius);
    return [x * cosTurn - y * sinTurn, x * sinTurn + y * cosTurn];
  };

  let instant = random.float(0, TAU);
  for (let attempt = 0; attempt < 32; attempt++) {
    const [x, y] = curve(instant);
    if (x >= -10 && y >= -20) break;
    instant = random.float(0, TAU);
  }
  const [dotX, dotY] = curve(instant);
  const dot = `<g fill="currentColor"><circle cx="${n(dotX + cx)}" cy="${n(dotY + cy)}" r="3.5"/></g>`;

  const outline = Array.from({ length: 240 }, (_, step) => curve((step / 240) * TAU));
  const orbit = `M${outline.map((point) => point.map(n).join(" ")).join("L")}Z`;
  const corner = Math.max(
    ...[[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => Math.hypot(x - cx, y - cy)),
  );
  const open = `<g class="cover__rings" transform="translate(${cx} ${cy})" fill="none" stroke="currentColor">`;

  if (mode === "contour") {
    const contours = buildContours(curve, gap, gap * 0.7);
    const tiers = new Map();
    for (let ring = 0; ring < 70; ring++) {
      const weight = Math.max(1, +(1.7 - ring * 0.12).toFixed(1));
      tiers.set(weight, (tiers.get(weight) ?? "") + ringMarkup(contours, ring));
      if (contours.mean + ring * gap > corner + gap * 3) break;
    }
    const paths = [...tiers]
      .map(([weight, d]) => `<path vector-effect="non-scaling-stroke" stroke-width="${weight}" d="${d}"/>`)
      .join("");
    return `${open}<path vector-effect="non-scaling-stroke" stroke-width="1.9" d="${orbit}"/>${paths}</g>${dot}`;
  }

  const distances = outline.map(([x, y]) => Math.hypot(x, y));
  const closest = Math.min(...distances);
  const step = gap / Math.max(...distances);
  const tiers = new Map();
  let copies = 0;
  for (let index = -Math.floor(0.6 / step); copies < 70; index++) {
    if (index === 0) continue;
    const scale = 1 + index * step;
    const weight = index > 0 ? Math.max(1, +(1.7 - index * 0.12).toFixed(1)) : 1;
    tiers.set(weight, `${tiers.get(weight) ?? ""}<use href="#${id}" transform="scale(${scale.toFixed(3)})"/>`);
    copies++;
    if (scale * closest > corner + gap) break;
  }
  const groups = [...tiers].map(([weight, uses]) => `<g stroke-width="${weight}">${uses}</g>`).join("");
  return `<defs><path id="${id}" vector-effect="non-scaling-stroke" d="${orbit}"/></defs>${open}${groups}<use href="#${id}" stroke-width="1.9"/></g>${dot}`;
}
