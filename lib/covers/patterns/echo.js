const n = (value) => +value.toFixed(1);
const TAU = Math.PI * 2;

// Mother orbits with self-crossings. Each returns a closed curve for t in 0..2π.
export const MOTHERS = {
  // A limaçon with one to three inner loops.
  loop(random) {
    const depth = random.float(1.35, 2.1);
    const lobes = random.pick([1, 2, 3]);
    return (t) => {
      const radius = 1 + depth * Math.cos(lobes * t);
      return [radius * Math.cos(t), radius * Math.sin(t)];
    };
  },
  // The flat projection of a torus knot.
  knot(random) {
    const [p, q] = random.pick([[2, 3], [2, 5], [2, 7], [3, 4], [3, 5]]);
    const core = random.float(1.5, 2.4);
    return (t) => {
      const radius = core + Math.cos(q * t);
      return [radius * Math.cos(p * t), radius * Math.sin(p * t)];
    };
  },
  // A hypotrochoid, the curve of a spirograph.
  rosette(random) {
    const [outer, inner] = random.pick([[5, 2], [7, 2], [5, 3], [7, 3], [8, 3]]);
    const arm = inner * random.float(0.6, 1.4);
    const ratio = (outer - inner) / inner;
    return (u) => {
      const t = u * inner;
      return [
        (outer - inner) * Math.cos(t) + arm * Math.cos(ratio * t),
        (outer - inner) * Math.sin(t) - arm * Math.sin(ratio * t),
      ];
    };
  },
};

// Scales a mother orbit to a radius of 100, then turns and slightly flattens it.
export function fitMother(curve, turn, stretch) {
  let farthest = 0;
  for (let step = 0; step < 720; step++) {
    farthest = Math.max(farthest, Math.hypot(...curve((step / 720) * TAU)));
  }
  const unit = 100 / farthest;
  const flat = 0.8 + 0.2 * stretch;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return (t) => {
    const [x, y] = curve(t);
    const [px, py] = [x * unit, y * unit * flat];
    return [px * cos - py * sin, px * sin + py * cos];
  };
}

// One closed orbit repeated in concentric rings, with one to three dots as accents.
export function echo(random, { width, height }, options = {}) {
  const gap = options.gap ?? random.pick([14, 20, 28]);
  const mother = options.mother;
  const id = `echo-${mother ?? "plain"}-${gap}-${random.int(0, 0x7fffffff).toString(36)}`;
  const phase = random.float(-0.9, 0.9);
  const stretch = random.float(0.62, 1);
  const lobes = random.next() < 0.4 ? 0 : random.int(2, 5);
  const amount = lobes ? random.float(0.05, 0.16) : 0;
  const turn = random.float(0, TAU);
  const cx = n(width * random.float(0.4, 0.72));
  const cy = n(height * random.float(0.42, 0.72));

  const shape = mother
    ? fitMother(MOTHERS[mother](random), turn, stretch)
    : (angle) => {
        const radius = 100 * (1 + amount * Math.cos(lobes * angle + turn));
        return [radius * Math.cos(angle), radius * stretch * Math.sin(angle + phase)];
      };

  const samples = mother ? 360 : 120;
  const outline = Array.from({ length: samples }, (_, step) => shape((step / samples) * TAU));
  const corner = Math.max(
    ...[[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => Math.hypot(x - cx, y - cy)),
  );
  let rings;
  if (mother) {
    // Knotted curves pass near their center, so rings are counted from the outer edge.
    rings = Math.min(60, Math.ceil((corner * 1.35) / gap));
  } else {
    const closest = Math.min(...outline.map(([x, y]) => Math.hypot(x, y)));
    rings = Math.ceil((corner * 100) / (gap * closest));
  }
  const scaleOf = (ring) => +((ring * gap) / 100).toFixed(3);

  const uses = Array.from(
    { length: rings },
    (_, index) => `<use href="#${id}" transform="scale(${scaleOf(index + 1)})"/>`,
  ).join("");

  const placeDot = (taken) => {
    for (let attempt = 0; attempt < 40; attempt++) {
      const scale = scaleOf(random.int(2, Math.max(2, rings)));
      const [x, y] = shape(random.float(0, TAU));
      const candidate = [x * scale + cx, y * scale + cy];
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

  const d = `M${outline.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;
  return `<defs><path id="${id}" vector-effect="non-scaling-stroke" d="${d}"/></defs><g class="cover__rings" transform="translate(${cx} ${cy})" fill="none" stroke="currentColor" stroke-width="1">${uses}</g><g fill="currentColor">${circles}</g>`;
}
