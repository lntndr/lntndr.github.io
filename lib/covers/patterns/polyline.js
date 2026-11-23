// Shared helpers that turn dense sampled lines into compact SVG paths.
export const TAU = Math.PI * 2;

const tenths = (value) => Math.round(value * 10);
const text = (value) => String(value / 10).replace(/^(-?)0\./, "$1.");

// Removes points that stay within the tolerance of the line (Ramer-Douglas-Peucker).
export function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    const [ax, ay] = points[first];
    const [bx, by] = points[last];
    const [dx, dy] = [bx - ax, by - ay];
    const span = Math.hypot(dx, dy);
    let farthest = -1;
    let distance = tolerance;
    for (let index = first + 1; index < last; index++) {
      const [px, py] = points[index];
      const gap = span ? Math.abs(dx * (py - ay) - dy * (px - ax)) / span : Math.hypot(px - ax, py - ay);
      if (gap > distance) [farthest, distance] = [index, gap];
    }
    if (farthest >= 0) {
      keep[farthest] = 1;
      stack.push([first, farthest], [farthest, last]);
    }
  }
  return points.filter((_, index) => keep[index]);
}

// Splits a line into the stretches visible in the box, keeping one point past each edge.
export function visibleRuns(points, { width, height }, closed = false, margin = 6) {
  const inside = ([x, y]) => x >= -margin && x <= width + margin && y >= -margin && y <= height + margin;
  const outside = points.findIndex((point) => !inside(point));
  if (outside < 0) return [closed ? [...points, points[0]] : points];
  const ordered = closed
    ? Array.from({ length: points.length + 1 }, (_, i) => points[(outside + i) % points.length])
    : points;
  const runs = [];
  let run = null;
  ordered.forEach((point, index) => {
    if (inside(point)) {
      run ??= index > 0 ? [ordered[index - 1]] : [];
      run.push(point);
    } else if (run) {
      run.push(point);
      runs.push(run);
      run = null;
    }
  });
  if (run) runs.push(run);
  return runs.filter((item) => item.length > 1);
}

// Writes one line with relative coordinates, in tenths of a unit.
export function linePath(points) {
  let [x, y] = [tenths(points[0][0]), tenths(points[0][1])];
  let d = `M${text(x)} ${text(y)}l`;
  let first = true;
  for (const [px, py] of points.slice(1)) {
    const [nx, ny] = [tenths(px), tenths(py)];
    const [dx, dy] = [nx - x, ny - y];
    if (!dx && !dy) continue;
    const a = text(dx);
    const b = text(dy);
    d += `${first || a.startsWith("-") ? "" : " "}${a}${b.startsWith("-") ? "" : " "}${b}`;
    [x, y, first] = [nx, ny, false];
  }
  return first ? "" : d;
}

export function renderLines(runs, tolerance) {
  return runs
    .map((run) => linePath(simplify(run, tolerance)))
    .filter(Boolean)
    .map((d) => `<path vector-effect="non-scaling-stroke" d="${d}"/>`)
    .join("");
}

// Removes the stretches of each line that fall in a hidden area.
export function cutRuns(runs, hidden) {
  const result = [];
  for (const run of runs) {
    let current = [];
    for (const point of run) {
      if (hidden(point[0], point[1])) {
        if (current.length > 1) result.push(current);
        current = [];
      } else current.push(point);
    }
    if (current.length > 1) result.push(current);
  }
  return result;
}

export const lineGroup = (paths, name = "cover__rings") =>
  `<g class="${name}" fill="none" stroke="currentColor" stroke-width="1">${paths}</g>`;
