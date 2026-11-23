const n = (value) => +value.toFixed(1);

// Curves and dots from the same formula as the animated circle.
export function orbits(random, { width, height }) {
  const cx = width / 2;
  const cy = height / 2;
  const curves = random.int(2, 4);
  const dx = width * random.float(0.3, 0.47);
  const dy = height * random.float(0.3, 0.47);
  const fx = random.pick([1, 2, 3]);
  const fy = random.pick([2, 3, 4, 5]);
  const phase = random.float(0, Math.PI * 2);
  const drift = random.float(0.25, 0.9);
  const shrink = random.float(0.08, 0.2);
  const paths = [];

  for (let curve = 0; curve < curves; curve++) {
    const scale = 1 - curve * shrink;
    const shift = phase + curve * drift;
    const points = [];
    for (let step = 0; step <= 90; step++) {
      const angle = (step / 90) * Math.PI * 2;
      points.push(`${n(Math.cos(angle * fx) * dx * scale + cx)} ${n(Math.sin(angle * fy + shift) * dy * scale + cy)}`);
    }
    paths.push(`<path d="M${points.join("L")}Z"/>`);
  }

  const base = random.float(0, Math.PI * 2);
  const dots = Array.from({ length: 7 }, (_, index) => {
    const m = index + 1;
    const x = n(Math.cos(base * m * fx) * dx + cx);
    const y = n(Math.sin(base * m * fy + phase) * dy + cy);
    return `<circle cx="${x}" cy="${y}" r="7"/>`;
  });

  return `<g fill="none" stroke="currentColor" stroke-width="1.5">${paths.join("")}</g><g fill="currentColor">${dots.join("")}</g>`;
}
