const n = (value) => +value.toFixed(1);

// Motifs are drawn as paths, so they do not depend on any font.
const MOTIFS = {
  leaf: [["M", 0, -1], ["C", 0.62, -0.5, 0.62, 0.5, 0, 1], ["C", -0.62, 0.5, -0.62, -0.5, 0, -1], ["Z"]],
  lozenge: [["M", 0, -1], ["L", 0.58, 0], ["L", 0, 1], ["L", -0.58, 0], ["Z"]],
  bar: [["M", -1, -0.1], ["L", 1, -0.1], ["L", 1, 0.1], ["L", -1, 0.1], ["Z"]],
  dot: [["M", 0, -0.34], ["C", 0.19, -0.34, 0.34, -0.19, 0.34, 0], ["C", 0.34, 0.19, 0.19, 0.34, 0, 0.34], ["C", -0.19, 0.34, -0.34, 0.19, -0.34, 0], ["C", -0.34, -0.19, -0.19, -0.34, 0, -0.34], ["Z"]],
  sprig: [
    ["M", 0, -1], ["C", 0.34, -0.45, 0.34, 0.45, 0, 1], ["C", -0.34, 0.45, -0.34, -0.45, 0, -1], ["Z"],
    ["M", 0.2, 0.1], ["C", 0.5, -0.45, 0.85, -0.5, 1, -0.55], ["C", 0.95, -0.15, 0.65, 0.2, 0.2, 0.1], ["Z"],
    ["M", -0.2, 0.1], ["C", -0.5, -0.45, -0.85, -0.5, -1, -0.55], ["C", -0.95, -0.15, -0.65, 0.2, -0.2, 0.1], ["Z"],
  ],
};

function place(motif, x, y, scale, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return MOTIFS[motif].map(([command, ...values]) => {
    const points = [];
    for (let i = 0; i < values.length; i += 2) {
      const px = values[i] * scale;
      const py = values[i + 1] * scale;
      points.push(`${n(px * cos - py * sin + x)} ${n(px * sin + py * cos + y)}`);
    }
    return command + points.join(" ");
  }).join("");
}

// Rows of printer's ornaments, composed like a decorated page.
export function ornaments(random, { width, height }) {
  const names = Object.keys(MOTIFS);
  const primary = random.pick(["leaf", "lozenge", "sprig"]);
  const secondary = random.pick(names.filter((name) => name !== primary));
  const rowHeight = random.pick([66, 80, 100]);
  const step = primary === "sprig" ? random.pick([90, 110]) : random.pick([60, 75, 90]);
  const scale = rowHeight * random.float(0.3, 0.42);
  const turn = random.pick([0, Math.PI / 4, Math.PI / 2]);
  const alternate = random.next() > 0.5;
  let d = "";
  let row = 0;

  for (let y = rowHeight / 2; y < height + rowHeight; y += rowHeight, row++) {
    const motif = row % 2 === 0 ? primary : secondary;
    const offset = alternate && row % 2 ? step / 2 : 0;
    let column = 0;
    for (let x = offset - step; x < width + step; x += step, column++) {
      const angle = turn + (motif === primary && column % 2 ? Math.PI : 0);
      d += place(motif, n(x), n(y), n(scale), angle);
    }
  }

  return `<path fill="currentColor" d="${d}"/>`;
}
