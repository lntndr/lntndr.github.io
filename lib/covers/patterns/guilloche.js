import { lineGroup, renderLines, TAU, visibleRuns } from "./polyline.js";

export const GUILLOCHE_LIMIT = 24000;
// Lines of one family may tighten to 38% of their spacing, and never touch.
export const MAX_SQUEEZE = 0.62;
const MAX_SLOPE = 1.4;
const SAMPLES = 720;
const TOLERANCES = [0.25, 0.4, 0.6, 0.85];

const harmonics = (random, count, limit) =>
  Array.from({ length: count }, () => ({
    k: random.int(1, 7),
    amp: (random.float(0.25, 1) * limit) / count,
    phase: random.float(0, TAU),
  }));

const sum = (terms, angle) => terms.reduce((total, { k, amp, phase }) => total + amp * Math.cos(k * angle + phase), 0);

// Moves a line across the band. For b(π + |c|) < 1 the map grows with t, so lines keep their order.
export function warp(t, angle, { b, lobes, phase, twist }) {
  return t + b * Math.sin(Math.PI * t) * Math.sin(lobes * angle + phase + twist * t);
}

function makeBand(random, radius, width) {
  const twist = random.float(-2.4, 2.4);
  const strongest = random.float(0.65, 1) * (MAX_SQUEEZE / (Math.PI + Math.abs(twist)));
  // Fewer lobes on tight bands keep the waves deep instead of flattening them.
  const lobes = Math.max(4, Math.min(random.int(5, 28), Math.floor((MAX_SLOPE * radius) / (width * strongest))));
  const b = Math.min(strongest, (MAX_SLOPE * radius) / (width * lobes));
  const phase = random.float(0, TAU);
  return {
    inner: harmonics(random, random.int(1, 3), 0.12),
    breadth: harmonics(random, random.int(1, 3), 0.3),
    radius,
    width,
    count: Math.max(4, Math.round(width / random.float(12, 18))),
    a: { b, lobes, phase, twist },
    c: { b, lobes, phase: phase + Math.PI + random.float(-0.7, 0.7), twist: -twist },
  };
}

function bandLines(band, place) {
  const line = (t, wave) =>
    Array.from({ length: SAMPLES }, (_, step) => {
      const angle = (step / SAMPLES) * TAU;
      const inner = band.radius * (1 + sum(band.inner, angle));
      const breadth = band.width * (1 + sum(band.breadth, angle));
      return place(inner + breadth * warp(t, angle, wave), angle);
    });
  const lines = [];
  for (let i = 0; i <= band.count; i++) lines.push(line(i / band.count, band.a));
  for (let i = 1; i < band.count; i++) lines.push(line(i / band.count, band.c));
  return lines;
}

// Builds the bands and knows which points of the tile they occupy.
export function buildGuilloche(random, box) {
  const { width, height } = box;
  const cx = width * random.float(0.25, 1);
  const cy = height * random.float(0.1, 0.95);
  const turn = random.float(0, TAU);
  const flat = random.float(0.78, 1);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const place = (radius, angle) => {
    const [x, y] = [radius * Math.cos(angle), radius * flat * Math.sin(angle)];
    return [cx + x * cos - y * sin, cy + x * sin + y * cos];
  };

  const bands = [];
  let radius = random.float(70, 130);
  const total = random.int(1, 3);
  for (let index = 0; index < total; index++) {
    const breadth = random.float(70, 150);
    bands.push(makeBand(random, radius, breadth));
    // The widest reach of this band stays inside the narrowest reach of the next.
    radius = (radius * 1.12 + breadth * 1.3 + random.float(8, 30)) / 0.88;
  }
  const runsByBand = bands.map((band) =>
    bandLines(band, place).flatMap((line) => visibleRuns(line, box, true)),
  );

  const fit = (limit) => {
    let drawing = "";
    for (let kept = runsByBand.length; kept > 0; kept--) {
      const runs = runsByBand.slice(0, kept).flat();
      for (const tolerance of TOLERANCES) {
        drawing = lineGroup(renderLines(runs, tolerance));
        if (drawing.length <= limit || (kept === 1 && tolerance === TOLERANCES.at(-1))) return { drawing, kept };
      }
    }
    return { drawing, kept: 1 };
  };

  // True when a point lies on one of the first bands, with a small clear margin.
  const occupied = (x, y, kept, margin = 5) => {
    const [dx, dy] = [x - cx, y - cy];
    const [u, v] = [dx * cos + dy * sin, (-dx * sin + dy * cos) / flat];
    const angle = Math.atan2(v, u);
    const distance = Math.hypot(u, v);
    return bands.slice(0, kept).some((band) => {
      const inner = band.radius * (1 + sum(band.inner, angle));
      const breadth = band.width * (1 + sum(band.breadth, angle));
      return distance >= inner - margin && distance <= inner + breadth + margin;
    });
  };
  return { fit, occupied };
}

// One to three concentric bands, each filled by two opposed families of waves.
export function guilloche(random, box) {
  return buildGuilloche(random, box).fit(GUILLOCHE_LIMIT).drawing;
}
