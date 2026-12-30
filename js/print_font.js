"use strict";
// The letters of the PDF (Inter, see fonts/OFL.txt). The preview uses the same font, so its lines break at the same
// words. The font files are in fonts/print_font_data.js, made by web/tools/make_print_font.py.
globalThis.NavalWeb ??= {};

NavalWeb.printFont = (() => {
  const FAMILY = "NavalSuitePrint";
  const UNKNOWN = "?";

  const bytesOf = (base64) => Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));

  // Reads what is needed from a TrueType file: https://learn.microsoft.com/typography/opentype/spec/
  function readFont(bytes) {
    const view = new DataView(bytes.buffer);
    const tables = {};  // name -> where it starts
    for (let i = 0; i < view.getUint16(4); i += 1) {
      const entry = 12 + 16 * i;
      tables[String.fromCharCode(...bytes.subarray(entry, entry + 4))] = view.getUint32(entry + 8);
    }
    const perEm = (offset) => view.getInt16(offset) / view.getUint16(tables.head + 18);
    const widthCount = view.getUint16(tables.hhea + 34);
    const glyphs = readGlyphs(view, tables.cmap);
    const glyphOf = (letter) => glyphs.get(letter.codePointAt(0)) ?? glyphs.get(UNKNOWN.codePointAt(0));
    const widthOfGlyph = (glyph) => perEm(tables.hmtx + 4 * Math.min(glyph, widthCount - 1));
    return {
      bytes, glyphOf, widthOfGlyph,
      hasLetter: (letter) => glyphs.has(letter.codePointAt(0)),
      // In parts of the font size
      ascent: perEm(tables.hhea + 4), descent: perEm(tables.hhea + 6), capHeight: perEm(tables["OS/2"] + 88),
      box: [36, 38, 40, 42].map((offset) => perEm(tables.head + offset)),
    };
  }

  // Letter (its code) -> glyph, from a table of format 4: ranges of codes
  function readGlyphs(view, cmap) {
    const start = cmap + view.getUint32(cmap + 8);
    if (view.getUint16(start) !== 4) throw new Error("The print font has another table of letters.");
    const doubledCount = view.getUint16(start + 6);
    const ends = start + 14;
    const starts = ends + doubledCount + 2;
    const steps = starts + doubledCount;
    const offsets = steps + doubledCount;
    const glyphs = new Map();
    for (let i = 0; i < doubledCount; i += 2) {
      const offset = view.getUint16(offsets + i);
      for (let code = view.getUint16(starts + i); code <= view.getUint16(ends + i) && code !== 0xffff; code += 1) {
        const listed = offset === 0 ? code : view.getUint16(offsets + i + offset + 2 * (code - view.getUint16(starts + i)));
        const glyph = listed === 0 ? 0 : (listed + view.getInt16(steps + i)) & 0xffff;
        if (glyph !== 0) glyphs.set(code, glyph);
      }
    }
    return glyphs;
  }

  let known = null;
  const fonts = () => (known ??= {
    regular: readFont(bytesOf(NavalWeb.printFontData.regular)), bold: readFont(bytesOf(NavalWeb.printFontData.bold)) });
  const fontOf = (isBold) => (isBold ? fonts().bold : fonts().regular);

  // A letter that the font does not have becomes "?". A name can have any letter.
  const printable = (text) => [...text].map((letter) => (fonts().regular.hasLetter(letter) ? letter : UNKNOWN)).join("");

  function textWidth(text, { size, isBold }) {
    const font = fontOf(isBold);
    let width = 0;
    for (const letter of text) width += font.widthOfGlyph(font.glyphOf(letter));
    return width * size;
  }

  // Makes the letters known to the browser, for the preview.
  let loading = null;
  const loadForPreview = () => (loading ??= Promise.all([["regular", "400"], ["bold", "700"]].map(async ([name, weight]) => {
    document.fonts.add(await new FontFace(FAMILY, fonts()[name].bytes.buffer, { weight }).load());
  })));

  return { FAMILY, fontOf, printable, textWidth, loadForPreview };
})();
