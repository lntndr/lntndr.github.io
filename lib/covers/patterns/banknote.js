import { buildGuilloche } from "./guilloche.js";
import { cutRuns, lineGroup, renderLines } from "./polyline.js";
import { makeRuledField, ruledRuns } from "./ruled.js";

export const BANKNOTE_LIMIT = 24000;
const ROSETTE_LIMIT = 15000;

// A guilloche rosette on a ground of deformed rules. The ground stops where the rosette passes.
export function banknote(random, box) {
  const rosette = buildGuilloche(random, box);
  const { drawing, kept } = rosette.fit(ROSETTE_LIMIT);
  const field = makeRuledField(random, box);
  const turn = random.float(0, Math.PI);
  let spacing = random.float(9, 14);
  let ground = "";
  for (let attempt = 0; attempt < 8; attempt++) {
    const runs = cutRuns(ruledRuns(field, box, turn, spacing), (x, y) => rosette.occupied(x, y, kept));
    ground = lineGroup(renderLines(runs, 0.35), "cover__ground");
    if (ground.length + drawing.length <= BANKNOTE_LIMIT) break;
    spacing *= 1.15;
  }
  return ground + drawing;
}
