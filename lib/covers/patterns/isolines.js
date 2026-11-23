import { lineGroup, renderLines, TAU, visibleRuns } from "./polyline.js";

export const ISOLINE_LIMIT = 24000;
const CELL = 5;

// An invisible relief: broad waves plus a few hills and basins.
export function makeRelief(random, { width, height }) {
  const waves = Array.from({ length: random.int(2, 5) }, () => {
    const angle = random.float(0, TAU);
    const frequency = TAU / random.float(170, 620);
    return {
      fx: Math.cos(angle) * frequency,
      fy: Math.sin(angle) * frequency,
      amp: random.float(0.25, 1),
      phase: random.float(0, TAU),
    };
  });
  const hills = Array.from({ length: random.int(1, 5) }, () => ({
    x: random.float(-0.1, 1.1) * width,
    y: random.float(-0.1, 1.1) * height,
    size: random.float(55, 190) ** 2,
    amp: random.float(0.6, 2) * (random.next() < 0.5 ? -1 : 1),
  }));
  const bend = { amount: random.float(0, 42), scale: TAU / random.float(220, 520), phase: random.float(0, TAU) };
  return (px, py) => {
    const x = px + bend.amount * Math.sin(py * bend.scale + bend.phase);
    const y = py + bend.amount * Math.cos(px * bend.scale + bend.phase);
    let value = 0;
    for (const w of waves) value += w.amp * Math.sin(w.fx * x + w.fy * y + w.phase);
    for (const h of hills) value += h.amp * Math.exp(-((x - h.x) ** 2 + (y - h.y) ** 2) / h.size);
    return value;
  };
}

export function sampleRelief(relief, { width, height }) {
  const columns = Math.ceil(width / CELL) + 3;
  const rows = Math.ceil(height / CELL) + 3;
  const values = new Float64Array(columns * rows);
  let [low, high, steepest] = [Infinity, -Infinity, 0];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const value = relief((column - 1) * CELL, (row - 1) * CELL);
      const at = row * columns + column;
      values[at] = value;
      low = Math.min(low, value);
      high = Math.max(high, value);
      if (column) steepest = Math.max(steepest, Math.abs(value - values[at - 1]) / CELL);
      if (row) steepest = Math.max(steepest, Math.abs(value - values[at - columns]) / CELL);
    }
  }
  return { values, columns, rows, low, high, steepest: steepest * Math.SQRT2 };
}

// Traces one level with marching squares and joins the segments into lines.
export function traceLevel({ values, columns, rows }, level) {
  const at = (column, row) => values[row * columns + column];
  const crossing = (a, b) => (level - a) / (b - a);
  const position = new Map();
  const links = new Map();
  const horizontal = (column, row) => {
    const key = 2 * (row * columns + column);
    if (!position.has(key)) {
      const t = crossing(at(column, row), at(column + 1, row));
      position.set(key, [(column - 1 + t) * CELL, (row - 1) * CELL]);
    }
    return key;
  };
  const vertical = (column, row) => {
    const key = 2 * (row * columns + column) + 1;
    if (!position.has(key)) {
      const t = crossing(at(column, row), at(column, row + 1));
      position.set(key, [(column - 1) * CELL, (row - 1 + t) * CELL]);
    }
    return key;
  };
  const connect = (a, b) => {
    links.set(a, [...(links.get(a) ?? []), b]);
    links.set(b, [...(links.get(b) ?? []), a]);
  };

  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      const corners = [at(column, row), at(column + 1, row), at(column + 1, row + 1), at(column, row + 1)];
      const code = corners.reduce((mask, value, index) => mask | ((value >= level ? 1 : 0) << index), 0);
      if (code === 0 || code === 15) continue;
      const top = () => horizontal(column, row);
      const right = () => vertical(column + 1, row);
      const bottom = () => horizontal(column, row + 1);
      const left = () => vertical(column, row);
      const center = (corners[0] + corners[1] + corners[2] + corners[3]) / 4 >= level;
      const pairs = {
        1: [[left, top]], 2: [[top, right]], 3: [[left, right]], 4: [[right, bottom]],
        5: center ? [[left, bottom], [top, right]] : [[left, top], [right, bottom]],
        6: [[top, bottom]], 7: [[left, bottom]], 8: [[bottom, left]], 9: [[top, bottom]],
        10: center ? [[left, top], [right, bottom]] : [[top, right], [bottom, left]],
        11: [[right, bottom]], 12: [[left, right]], 13: [[top, right]], 14: [[left, top]],
      }[code];
      for (const [from, to] of pairs) connect(from(), to());
    }
  }

  const seen = new Set();
  const walk = (start) => {
    const keys = [start];
    seen.add(start);
    let current = start;
    for (;;) {
      const next = (links.get(current) ?? []).find((key) => !seen.has(key));
      if (next === undefined) break;
      seen.add(next);
      keys.push(next);
      current = next;
    }
    return keys;
  };
  const lines = [];
  for (const [key, neighbours] of links) if (neighbours.length === 1 && !seen.has(key)) lines.push({ keys: walk(key), closed: false });
  for (const key of links.keys()) if (!seen.has(key)) lines.push({ keys: walk(key), closed: true });
  return lines.map(({ keys, closed }) => ({ points: keys.map((key) => position.get(key)), closed }));
}

// The level step follows the steepest slope, so even the tightest lines keep their distance.
export function isolines(random, box) {
  const grid = sampleRelief(makeRelief(random, box), box);
  const spacing = random.float(7, 13);
  const offset = random.next();
  let step = Math.max(grid.steepest * spacing, (grid.high - grid.low) / 42);
  let drawing = "";
  for (let attempt = 0; attempt < 8; attempt++) {
    const runs = [];
    for (let level = grid.low + step * (offset + 0.001); level < grid.high; level += step) {
      for (const { points, closed } of traceLevel(grid, level)) {
        if (points.length > 2) runs.push(...visibleRuns(points, box, closed));
      }
    }
    drawing = lineGroup(renderLines(runs, 0.3));
    if (drawing.length <= ISOLINE_LIMIT) return drawing;
    step *= 1.2;
  }
  return drawing;
}
