export const INK = "#2f2920";
export const CREAM = "#feedc6";
export const MIN_CONTRAST = 4.5;

export function parseHex(color) {
  const match = String(color).trim().match(/^#([\da-f]{3}|[\da-f]{6})$/i);
  if (!match) throw new Error(`Colore non valido: "${color}". Usa #rgb o #rrggbb.`);
  const hex = match[1].length === 3 ? [...match[1]].map((digit) => digit + digit).join("") : match[1];
  return [0, 2, 4].map((start) => parseInt(hex.slice(start, start + 2), 16));
}

const luminance = (color) => {
  const [r, g, b] = parseHex(color).map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

// Picks the site's ink or cream for a background, and refuses colors where neither is readable.
export function readableText(background) {
  const [best] = [INK, CREAM]
    .map((color) => ({ color, ratio: contrast(background, color) }))
    .sort((a, b) => b.ratio - a.ratio);
  if (best.ratio < MIN_CONTRAST) {
    throw new Error(`Il colore ${background} non è leggibile: il contrasto migliore è ${best.ratio.toFixed(2)}:1, serve almeno ${MIN_CONTRAST}:1.`);
  }
  return best.color;
}
