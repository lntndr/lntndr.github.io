// Grid of rotated tiles in three styles: arcs, diagonals and wedges.
export function modules(random, { width, height }, options = {}) {
  const size = options.size ?? random.pick([30, 40, 60]);
  const style = options.style ?? random.pick(["arcs", "diagonals", "wedges"]);
  const half = size / 2;
  let d = "";

  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      const turn = random.int(0, 3);
      const flip = turn % 2 === 1;
      if (style === "arcs") {
        d += flip
          ? `M${x + half} ${y}A${half} ${half} 0 0 0 ${x + size} ${y + half}M${x} ${y + half}A${half} ${half} 0 0 1 ${x + half} ${y + size}`
          : `M${x + half} ${y}A${half} ${half} 0 0 1 ${x} ${y + half}M${x + size} ${y + half}A${half} ${half} 0 0 0 ${x + half} ${y + size}`;
      } else if (style === "diagonals") {
        d += flip ? `M${x} ${y}L${x + size} ${y + size}` : `M${x + size} ${y}L${x} ${y + size}`;
      } else {
        const corners = [[x, y], [x + size, y], [x + size, y + size], [x, y + size]];
        const [a, b, c] = [0, 1, 2].map((offset) => corners[(turn + offset) % 4]);
        d += `M${a[0]} ${a[1]}L${b[0]} ${b[1]}L${c[0]} ${c[1]}Z`;
      }
    }
  }

  return style === "wedges"
    ? `<path fill="currentColor" d="${d}"/>`
    : `<path fill="none" stroke="currentColor" stroke-width="1" vector-effect="non-scaling-stroke" d="${d}"/>`;
}
