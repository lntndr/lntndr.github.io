const n = (value) => +value.toFixed(1);
const TAU = Math.PI * 2;

// The animated circle's motion at a given second of its 60-second cycle.
function instant(seconds) {
  return {
    base: (seconds / 60) * TAU,
    phase: Math.sin((seconds * TAU) / 30) * 4,
  };
}

const position = (angle, phase, radius, cx, cy) => [
  Math.cos(angle) * radius + cx,
  Math.sin(angle + phase) * radius + cy,
];

function ellipse(phase, radius, cx, cy) {
  const points = [];
  for (let step = 0; step < 72; step++) {
    const [x, y] = position((step / 72) * TAU, phase, radius, cx, cy);
    points.push(`${n(x)} ${n(y)}`);
  }
  return `M${points.join("L")}Z`;
}

// A filled shape that narrows along the path behind a dot.
function trail(angle, phase, radius, cx, cy, width) {
  const span = 1.6;
  const samples = 14;
  const left = [];
  const right = [];
  for (let step = 0; step <= samples; step++) {
    const at = angle - (step / samples) * span;
    const [x, y] = position(at, phase, radius, cx, cy);
    const [ax, ay] = position(at + 0.01, phase, radius, cx, cy);
    const length = Math.hypot(ax - x, ay - y) || 1;
    const half = (width / 2) * (1 - step / samples);
    const nx = (-(ay - y) / length) * half;
    const ny = ((ax - x) / length) * half;
    left.push(`${n(x + nx)} ${n(y + ny)}`);
    right.unshift(`${n(x - nx)} ${n(y - ny)}`);
  }
  return `M${left.join("L")}L${right.join("L")}Z`;
}

const dot = ([x, y], r) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}"/>`;

// One still of the animation: a single ellipse with seven dots.
export function frame(random, { width, height }) {
  const { base, phase } = instant(random.float(0, 60));
  const radius = height * random.float(0.42, 0.95);
  const cx = width * random.float(0.38, 0.72);
  const cy = height * random.float(0.38, 0.68);
  const dotSize = Math.max(6, radius * 0.1);
  const mode = random.next();
  const angles = Array.from({ length: 7 }, (_, index) => base * (index + 1));
  const dots = angles.map((angle) => dot(position(angle, phase, radius, cx, cy), dotSize)).join("");

  if (mode < 0.6) {
    const trails = angles.map((angle) => trail(angle, phase, radius, cx, cy, dotSize * 1.1)).join("");
    return `<g fill="currentColor"><path d="${trails}"/>${dots}</g>`;
  }
  if (mode < 0.85) {
    return `<path fill="none" stroke="currentColor" stroke-width="1.5" d="${ellipse(phase, radius, cx, cy)}"/><g fill="currentColor">${dots}</g>`;
  }
  return `<g fill="currentColor">${dots}</g>`;
}

// A contact sheet: consecutive instants of the animation in a grid.
export function sheet(random, { width, height }) {
  const cell = random.pick([100, 120, 150]);
  const step = random.float(0.4, 2.5);
  let seconds = random.float(0, 60);
  const radius = cell * 0.34;
  const size = Math.max(2.5, cell * 0.035);
  let dots = "";

  for (let y = cell / 2; y < height + cell / 2; y += cell) {
    for (let x = cell / 2; x < width + cell / 2; x += cell) {
      const { base, phase } = instant(seconds % 60);
      for (let m = 1; m <= 7; m++) dots += dot(position(base * m, phase, radius, x, y), size);
      seconds += step;
    }
  }
  return `<g fill="currentColor">${dots}</g>`;
}
