import { lineGroup, renderLines, TAU, visibleRuns } from "./polyline.js";

export const RULED_LIMIT = 24000;
// Neighbouring rules may tighten to 38% of their spacing, and never touch.
export const RULED_SQUEEZE = 0.62;

// A smooth displacement, scaled so that the order of the rules can never change.
export function makeRuledField(random, { width, height }) {
  const reach = Math.hypot(width, height) / 2 + 30;
  const waves = Array.from({ length: random.int(1, 3) }, () => {
    const angle = random.float(0, TAU);
    const frequency = TAU / random.float(150, 520);
    return { fu: Math.cos(angle) * frequency, fv: Math.sin(angle) * frequency, amp: random.float(0.2, 1), phase: random.float(0, TAU) };
  });
  const bumps = Array.from({ length: random.int(1, 4) }, () => ({
    u: random.float(-0.7, 0.7) * reach,
    v: random.float(-0.7, 0.7) * reach,
    size: random.float(50, 170) ** 2,
    amp: random.float(0.8, 2.2) * (random.next() < 0.5 ? -1 : 1),
  }));
  const raw = (u, v) => {
    let value = 0;
    for (const w of waves) value += w.amp * Math.sin(w.fu * u + w.fv * v + w.phase);
    for (const b of bumps) value += b.amp * Math.exp(-((u - b.u) ** 2 + (v - b.v) ** 2) / b.size);
    return value;
  };

  let [slopeU, slopeV, largest] = [0, 0, 0];
  const step = 4;
  for (let u = -reach * 1.6; u <= reach * 1.6; u += step) {
    for (let v = -reach * 1.6; v <= reach * 1.6; v += step) {
      const value = raw(u, v);
      largest = Math.max(largest, Math.abs(value));
      slopeU = Math.max(slopeU, Math.abs(raw(u + step, v) - value) / step);
      slopeV = Math.max(slopeV, Math.abs(raw(u, v + step) - value) / step);
    }
  }
  const amount = Math.min(RULED_SQUEEZE / slopeV, 1.25 / slopeU);
  return { reach, span: reach + amount * largest, shift: (u, v) => v + amount * raw(u, v) };
}

// The visible stretches of the rules, at one angle and spacing.
export function ruledRuns(field, box, turn, spacing) {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const place = (u, v) => [box.width / 2 + u * cos - v * sin, box.height / 2 + u * sin + v * cos];
  const runs = [];
  for (let v = -field.span; v <= field.span; v += spacing) {
    const line = [];
    for (let u = -field.reach; u <= field.reach; u += 3) line.push(place(u, field.shift(u, v)));
    runs.push(...visibleRuns(line, box));
  }
  return runs;
}

// Parallel rules pushed by an invisible relief, at any angle.
export function ruled(random, box) {
  const field = makeRuledField(random, box);
  const turn = random.float(0, Math.PI);
  let spacing = random.float(7.5, 13);
  let drawing = "";
  for (let attempt = 0; attempt < 6; attempt++) {
    drawing = lineGroup(renderLines(ruledRuns(field, box, turn, spacing), 0.3));
    if (drawing.length <= RULED_LIMIT) return drawing;
    spacing *= 1.15;
  }
  return drawing;
}
