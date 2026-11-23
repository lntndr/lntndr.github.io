import { SAFE_PAIRS } from "../../lib/covers/patterns/halo.js";

// Every frequency pair of the safe family, for the development-only catalog page.
export default SAFE_PAIRS.map(([m, k]) => ({ m, k, id: `o${m}-${k}`, label: `${m}:${k}` }));
