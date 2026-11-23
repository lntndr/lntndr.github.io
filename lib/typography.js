// Turns straight apostrophes after a letter or digit into typographic ones.
export const smartApostrophes = (text = "") => String(text).replace(/(?<=[\p{L}\p{N}])'/gu, "’");
