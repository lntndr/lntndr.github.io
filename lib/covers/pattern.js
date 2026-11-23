import { banknote } from "./patterns/banknote.js";
import { createRandom, fingerprint } from "./fingerprint.js";
import { echo } from "./patterns/echo.js";
import { flow } from "./patterns/flow.js";
import { frame, sheet } from "./patterns/frame.js";
import { guilloche } from "./patterns/guilloche.js";
import { atom, family, halo, safeOrbit, trueOrbit } from "./patterns/halo.js";
import { isolines } from "./patterns/isolines.js";
import { ruled } from "./patterns/ruled.js";
import { tiles } from "./patterns/tiles.js";
import { waves } from "./patterns/waves.js";
import { weave } from "./patterns/weave.js";
import { modules } from "./patterns/modules.js";
import { orbits } from "./patterns/orbits.js";
import { ornaments } from "./patterns/ornaments.js";

export const GENERATORS = { weave, banknote, guilloche, ruled, tiles, flow, isolines, safeOrbit, family, trueOrbit, waves, atom, halo, echo, frame, sheet, orbits, modules, ornaments };

const BOX = { width: 600, height: 400 };

export function renderPattern(name, hash, options) {
  const inner = GENERATORS[name](createRandom(hash), BOX, options);
  const modifier = ["atom", "banknote", "echo", "family", "flow", "guilloche", "halo", "isolines", "ruled", "safeOrbit", "tiles", "weave", "trueOrbit", "waves"].includes(name) ? " cover__pattern--echo" : "";
  return `<svg class="cover__pattern${modifier}" viewBox="0 0 ${BOX.width} ${BOX.height}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${inner}</svg>`;
}

export function patternFor(name, title, markdown, options) {
  return renderPattern(name, fingerprint(title, markdown), options);
}
