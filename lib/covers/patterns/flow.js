import { lineGroup, renderLines, TAU } from "./polyline.js";

export const FLOW_LIMIT = 24000;
const STEP = 3;

export function makeFlowField(random) {
  const base = random.float(0, TAU);
  const strength = random.float(0.5, 1.9);
  const waves = Array.from({ length: random.int(2, 5) }, () => {
    const angle = random.float(0, TAU);
    const frequency = TAU / random.float(190, 640);
    return { fx: Math.cos(angle) * frequency, fy: Math.sin(angle) * frequency, amp: random.float(0.3, 1), phase: random.float(0, TAU) };
  });
  const total = waves.reduce((sum, wave) => sum + wave.amp, 0);
  return (x, y) => {
    let value = 0;
    for (const w of waves) value += w.amp * Math.sin(w.fx * x + w.fy * y + w.phase);
    return base + (strength * Math.PI * value) / total;
  };
}

// Evenly spaced streamlines: a line stops as soon as it gets too close to any other.
export function traceFlow(field, { width, height }, separation) {
  const stopAt = separation * 0.62;
  const cell = separation;
  const columns = Math.ceil((width + 40) / cell) + 1;
  const buckets = new Map();
  const slot = (x, y) => Math.floor((y + 20) / cell) * columns + Math.floor((x + 20) / cell);
  const inside = (x, y) => x >= -12 && x <= width + 12 && y >= -12 && y <= height + 12;
  const add = (x, y, line, order) => {
    const key = slot(x, y);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push([x, y, line, order]);
  };
  const clear = (x, y, limit, line = -1, order = 0) => {
    const [row, column] = [Math.floor((y + 20) / cell), Math.floor((x + 20) / cell)];
    const span = Math.ceil(limit / cell);
    const ownGap = Math.ceil((limit * 2.2) / STEP);
    for (let r = row - span; r <= row + span; r++) {
      for (let c = column - span; c <= column + span; c++) {
        for (const [px, py, owner, index] of buckets.get(r * columns + c) ?? []) {
          if (owner === line && Math.abs(index - order) < ownGap) continue;
          if (Math.hypot(px - x, py - y) < limit) return false;
        }
      }
    }
    return true;
  };

  const lines = [];
  const seeds = [[width * 0.5, height * 0.5]];
  for (let y = separation; y < height; y += separation * 3) {
    for (let x = separation; x < width; x += separation * 3) seeds.push([x, y]);
  }
  let lineId = 0;
  const grow = (start) => {
    if (!inside(...start) || !clear(start[0], start[1], separation)) return;
    const id = lineId++;
    add(start[0], start[1], id, 0);
    const walk = (sign) => {
      const points = [];
      let [x, y] = start;
      for (let order = 1; order < 1400; order++) {
        const half = field(x, y);
        const angle = field(x + (sign * STEP * Math.cos(half)) / 2, y + (sign * STEP * Math.sin(half)) / 2);
        x += sign * STEP * Math.cos(angle);
        y += sign * STEP * Math.sin(angle);
        if (!inside(x, y) || !clear(x, y, stopAt, id, sign * order)) break;
        add(x, y, id, sign * order);
        points.push([x, y]);
      }
      return points;
    };
    const forward = walk(1);
    const backward = walk(-1);
    const line = [...backward.reverse(), start, ...forward];
    if (line.length * STEP >= separation * 3) lines.push(line);
    for (let index = 0; index < line.length; index += 4) {
      const [x, y] = line[index];
      const angle = field(x, y);
      seeds.push([x - Math.sin(angle) * separation, y + Math.cos(angle) * separation]);
      seeds.push([x + Math.sin(angle) * separation, y - Math.cos(angle) * separation]);
    }
  };
  for (let index = 0; index < seeds.length; index++) grow(seeds[index]);
  return lines;
}

export function flow(random, box) {
  const field = makeFlowField(random);
  let separation = random.float(8.5, 14);
  let drawing = "";
  for (let attempt = 0; attempt < 6; attempt++) {
    drawing = lineGroup(renderLines(traceFlow(field, box, separation), 0.3));
    if (drawing.length <= FLOW_LIMIT) return drawing;
    separation *= 1.15;
  }
  return drawing;
}
