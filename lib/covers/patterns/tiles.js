const n = (value) => +value.toFixed(1);
// With this spread and a belly below 0.82, arcs from opposite corners cannot meet.
export const TILE_SPREAD = 0.24;
export const TILE_BELLY = 0.82;

// A square tile: nested arcs around two opposite corners, meeting every edge at the same points.
export function tileMotif(size, lines, belly) {
  const arc = (r, flip) => {
    const [a, b] = flip ? [size - r, size] : [r, 0];
    const [c, d] = flip ? [size, size - r] : [0, r];
    const pull = flip ? size - r * belly : r * belly;
    return `M${n(a)} ${n(b)}Q${n(pull)} ${n(pull)} ${n(c)} ${n(d)}`;
  };
  let d = "";
  for (const r of tileRadii(size, lines)) d += arc(r, false) + arc(r, true);
  return d;
}

// Radii symmetric around half the tile, so every line continues into the next tile.
export function tileRadii(size, lines) {
  const spread = size * TILE_SPREAD;
  return Array.from({ length: lines }, (_, line) => size / 2 + spread * ((2 * line) / (lines - 1) - 1));
}

// Decides which way each tile turns: pure chance, or a small block repeated with a symmetry.
export function makeLayout(random) {
  const symmetry = random.pick(["free", "mirror", "mirror", "turn", "shift", "stripe"]);
  const block = random.int(2, 5);
  const bits = Array.from({ length: block * block }, () => random.int(0, 1));
  const free = Array.from({ length: 2048 }, () => random.int(0, 1));
  const at = (x, y) => bits[y * block + x];
  const fold = (value) => {
    const place = ((value % (2 * block)) + 2 * block) % (2 * block);
    return place < block ? [place, 0] : [2 * block - 1 - place, 1];
  };
  const wrap = (value) => ((value % block) + block) % block;
  const orient = {
    free: (c, r) => free[(((c * 67 + r * 131) % 2048) + 2048) % 2048],
    mirror: (c, r) => {
      const [x, flipX] = fold(c);
      const [y, flipY] = fold(r);
      return at(x, y) ^ flipX ^ flipY;
    },
    turn: (c, r) => {
      const [x, flipX] = fold(c);
      const [y, flipY] = fold(r);
      return at(Math.min(x, y), Math.max(x, y)) ^ flipX ^ flipY;
    },
    shift: (c, r) => at(wrap(c + r), wrap(r)),
    stripe: (c, r) => at(wrap(c), wrap(r + Math.floor(c / block))) ^ (Math.floor(c / block) & 1),
  }[symmetry];
  return { symmetry, orient };
}

// A Truchet weave drawn from one reused tile, so it stays very light.
export function tiles(random, { width, height }) {
  const size = random.pick([44, 52, 60, 72, 88, 104]);
  const lines = random.int(2, Math.min(6, 1 + Math.floor((size * 2 * TILE_SPREAD) / 7)));
  const belly = random.float(0.5, TILE_BELLY);
  const turn = random.pick([0, 0, 45, 30, 60]);
  const { orient } = makeLayout(random);
  const id = `tile-${random.int(0, 0x7fffffff).toString(36)}`;
  const [cx, cy] = [width / 2, height / 2];
  const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const reach = Math.ceil(Math.hypot(width, height) / 2 / size) + 1;
  let uses = "";
  for (let r = -reach; r < reach; r++) {
    for (let c = -reach; c < reach; c++) {
      const [u, v] = [(c + 0.5) * size, (r + 0.5) * size];
      const [x, y] = [cx + u * cos - v * sin, cy + u * sin + v * cos];
      if (x < -size || x > width + size || y < -size || y > height + size) continue;
      const flip = orient(c, r) ? ` transform="matrix(-1 0 0 1 ${c * 2 * size + size} 0)"` : "";
      uses += `<use href="#${id}" x="${c * size}" y="${r * size}"${flip}/>`;
    }
  }
  const frame = turn ? `translate(${cx} ${cy}) rotate(${turn})` : `translate(${cx} ${cy})`;
  return `<defs><path id="${id}" vector-effect="non-scaling-stroke" d="${tileMotif(size, lines, belly)}"/></defs><g class="cover__rings" fill="none" stroke="currentColor" stroke-width="1" transform="${frame}">${uses}</g>`;
}
