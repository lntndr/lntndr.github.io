const n = (value) => +value.toFixed(1);
const TAU = Math.PI * 2;

// The two signals that place a dot in the animation. Both pass through the dot.
export const sineAt = (u, dot, { cy, radius, omega, phase }) =>
  cy + radius * Math.sin(omega * (u - dot.x) + dot.angle + phase);
export const cosineAt = (v, dot, { cx, radius, omega }) =>
  cx + radius * Math.cos(omega * (v - dot.y) + dot.angle);

function line(points) {
  return `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}`;
}

// Draws the sine and cosine traces of the animation, crossing at each dot.
export function waves(random, { width, height }, options = {}) {
  const gap = options.gap ?? random.pick([14, 20, 28]);
  const layout = options.layout ?? random.pick(["pair", "rows", "net"]);
  const id = `wave-${layout}-${gap}-${random.int(0, 0x7fffffff).toString(36)}`;
  const seconds = random.float(0, 60);
  const base = (seconds / 60) * TAU;
  const phase = Math.sin((seconds * TAU) / 30) * 4;
  const radius = random.float(60, 78);
  const omega = TAU / random.float(220, 380);
  const cx = n(random.float(372, 450));
  const cy = n(random.float(195, 215));
  const field = { cx, cy, radius, omega, phase };
  const wanted = layout === "pair" ? random.int(1, 3) : 1;

  const dots = [];
  for (let multiplier = 1; multiplier <= 7 && dots.length < wanted; multiplier++) {
    const angle = base * multiplier;
    const x = cx + radius * Math.cos(angle);
    const y = cy + radius * Math.sin(angle + phase);
    if (dots.every((dot) => Math.hypot(dot.x - x, dot.y - y) > 26)) dots.push({ x, y, angle });
  }

  const sinePath = (dot) => {
    const points = [];
    for (let u = -20; u <= width + 20; u += 8) points.push([u, sineAt(u, dot, field)]);
    return line(points);
  };
  const cosinePath = (dot) => {
    const points = [];
    for (let v = -20; v <= height + 20; v += 8) points.push([cosineAt(v, dot, field), v]);
    return line(points);
  };

  let drawing;
  if (layout === "pair") {
    const d = dots.map((dot) => sinePath(dot) + cosinePath(dot)).join("");
    drawing = `<path vector-effect="non-scaling-stroke" d="${d}"/>`;
  } else {
    const [dot] = dots;
    const copies = (from, to, place) => {
      const uses = [];
      for (let k = Math.floor(from / gap); k <= Math.ceil(to / gap); k++) uses.push(place(k * gap));
      return uses.join("");
    };
    const defs = `<path id="${id}-s" vector-effect="non-scaling-stroke" d="${sinePath(dot)}"/>`
      + (layout === "net" ? `<path id="${id}-c" vector-effect="non-scaling-stroke" d="${cosinePath(dot)}"/>` : "");
    const rows = copies(-cy - radius, height - cy + radius, (shift) => `<use href="#${id}-s" transform="translate(0 ${shift})"/>`);
    const columns = layout === "net"
      ? copies(-cx - radius, width - cx + radius, (shift) => `<use href="#${id}-c" transform="translate(${shift} 0)"/>`)
      : "";
    drawing = `<defs>${defs}</defs>${rows}${columns}`;
  }

  const circles = dots.map((dot) => `<circle cx="${n(dot.x)}" cy="${n(dot.y)}" r="9"/>`).join("");
  return `<g class="cover__rings" fill="none" stroke="currentColor" stroke-width="1">${drawing}</g><g fill="currentColor">${circles}</g>`;
}
