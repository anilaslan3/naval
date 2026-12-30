"use strict";
// Writes pages of shapes as a PDF file with the fonts of print_font.js inside. The texts stay texts: they can be
// searched and copied. See ISO 32000-1 for the format, and print_chart.js for the shapes.
globalThis.NavalWeb ??= {};

NavalWeb.pdfFile = (() => {
  const { printFont, PAPER } = NavalWeb;
  const POINTS_PER_UNIT = 0.1;    // the pages have tenths of a point
  const CIRCLE_CONTROL = 0.5523;  // of the radius: four Bézier curves that look like a circle
  const FONTS = [{ name: "F1", isBold: false }, { name: "F2", isBold: true }];

  const bytesOf = (text) => new TextEncoder().encode(text);
  const number = (value) => String(Number(value.toFixed(3)));
  const numbers = (...values) => values.map(number).join(" ");
  const colour = (hex) => numbers(...[1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255));
  const hex = (value) => value.toString(16).padStart(4, "0");
  // A text that is not on a page, for example the title
  const textString = (text) => `<feff${Array.from({ length: text.length }, (_, i) => hex(text.charCodeAt(i))).join("")}>`;

  // ------------------------------------------------------------------- one page

  const rectPath = ({ x, y, width, height }) => `${numbers(x, y, width, height)} re`;

  function circlePath({ x, y, radius }) {
    const control = CIRCLE_CONTROL * radius;
    return [`${numbers(x + radius, y)} m`,
      `${numbers(x + radius, y + control, x + control, y + radius, x, y + radius)} c`,
      `${numbers(x - control, y + radius, x - radius, y + control, x - radius, y)} c`,
      `${numbers(x - radius, y - control, x - control, y - radius, x, y - radius)} c`,
      `${numbers(x + control, y - radius, x + radius, y - control, x + radius, y)} c h`].join(" ");
  }

  // "M1 2L3 4Z" of an SVG
  const linePath = (d) => [...d.matchAll(/([MLZ])([^MLZ]*)/g)].map(([, step, place]) =>
    (step === "Z" ? "h" : `${numbers(...place.trim().split(/[\s,]+/).map(Number))} ${step === "M" ? "m" : "l"}`)).join(" ");

  const strokeStyle = ({ colour: lineColour, lineWidth, dashes }) =>
    `${colour(lineColour)} RG ${number(lineWidth)} w [${dashes ? numbers(...dashes) : ""}] 0 d`;

  // document: what the pages use together, { opacities, glyphs }
  function drawing(shape, document) {
    switch (shape.kind) {
      case "rect":
        return `${transparency(shape, document)}${colour(shape.colour)} rg ${rectPath(shape)} f`;
      case "line":
        return `${strokeStyle(shape)} ${numbers(shape.x1, shape.y1)} m ${numbers(shape.x2, shape.y2)} l S`;
      case "circle":
        return `${colour(shape.colour)} rg ${circlePath(shape)} f`;
      case "path": {
        const clip = shape.clip ? `${rectPath(shape.clip)} W n ` : "";
        if (shape.fill) return `${clip}${transparency(shape, document)}${colour(shape.fill)} rg ${linePath(shape.d)} f`;
        return `${clip}1 j 1 J ${strokeStyle(shape)} ${linePath(shape.d)} S`;
      }
      case "text":
        return textDrawing(shape, document);
      case "drawing":
        return `${numbers(shape.scale, 0, 0, shape.scale, shape.x, shape.y)} cm\n${drawings(shape.shapes, document)}`;
      default:
        throw new Error(`No PDF for ${shape.kind}`);
    }
  }
  // Every shape stands alone: no colour or clip stays for the next one.
  const drawings = (shapes, document) => shapes.map((shape) => `q ${drawing(shape, document)} Q`).join("\n");

  function transparency({ opacity }, { opacities }) {
    if (opacity === undefined) return "";
    if (!opacities.includes(opacity)) opacities.push(opacity);
    return `/G${opacities.indexOf(opacity)} gs `;
  }

  function textDrawing({ x, y, text, size, isBold = false, colour: textColour, anchor }, { glyphs }) {
    const font = printFont.fontOf(isBold);
    const printed = printFont.printable(text);
    const width = printFont.textWidth(printed, { size, isBold });
    const start = x - { start: 0, middle: width / 2, end: width }[anchor];
    const codes = [...printed].map((letter) => {
      const glyph = font.glyphOf(letter);
      glyphs[isBold ? "F2" : "F1"].set(glyph, letter);
      return hex(glyph);
    });
    // The page has its y-axis downwards, so the letters are turned over once more.
    return `BT /${isBold ? "F2" : "F1"} ${number(size)} Tf ${colour(textColour)} rg 1 0 0 -1 ${numbers(start, y)} Tm <${codes.join("")}> Tj ET`;
  }

  // ------------------------------------------------------------------ the fonts

  // Which letter each glyph is, so that a PDF program can search and copy
  function letterTable(glyphs) {
    const lines = [...glyphs].map(([glyph, letter]) =>
      `<${hex(glyph)}> <${Array.from({ length: letter.length }, (_, i) => hex(letter.charCodeAt(i))).join("")}>`);
    const blocks = [];
    for (let i = 0; i < lines.length; i += 100) {
      const block = lines.slice(i, i + 100);
      blocks.push(`${block.length} beginbfchar\n${block.join("\n")}\nendbfchar`);
    }
    return ["/CIDInit /ProcSet findresource begin", "12 dict begin", "begincmap",
      "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def", "/CMapName /Adobe-Identity-UCS def",
      "/CMapType 2 def", "1 begincodespacerange", "<0000> <ffff>", "endcodespacerange", ...blocks,
      "endcmap", "CMapName currentdict /CMap defineresource pop", "end", "end"].join("\n");
  }

  async function addFont(file, { name, isBold }, glyphs) {
    const font = printFont.fontOf(isBold);
    const perThousand = (value) => number(value * 1000);
    const fontName = isBold ? "Inter-Bold" : "Inter-Regular";
    const program = await file.addStream(font.bytes, `/Length1 ${font.bytes.length}`);
    const descriptor = file.add(`<< /Type /FontDescriptor /FontName /${fontName} /Flags 32 /FontBBox [${font.box.map(perThousand).join(" ")}]`
      + ` /ItalicAngle 0 /Ascent ${perThousand(font.ascent)} /Descent ${perThousand(font.descent)} /CapHeight ${perThousand(font.capHeight)}`
      + ` /StemV ${isBold ? 140 : 80} /FontFile2 ${program} >>`);
    const widths = [...glyphs.keys()].sort((a, b) => a - b).map((glyph) => `${glyph} [${perThousand(font.widthOfGlyph(glyph))}]`);
    const letters = file.add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${fontName} /CIDToGIDMap /Identity`
      + ` /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${descriptor} /W [${widths.join(" ")}] >>`);
    const table = await file.addStream(bytesOf(letterTable(glyphs)));
    return `/${name} ${file.add(`<< /Type /Font /Subtype /Type0 /BaseFont /${fontName} /Encoding /Identity-H`
      + ` /DescendantFonts [${letters}] /ToUnicode ${table} >>`)}`;
  }

  // ------------------------------------------------------------------- the file

  // An old browser has no CompressionStream. The file is then larger.
  async function compressed(bytes) {
    if (typeof CompressionStream === "undefined") return null;
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // A PDF is a list of numbered objects that name each other, and a table of where each one starts.
  function createObjectFile() {
    const parts = [bytesOf("%PDF-1.7\n%"), Uint8Array.of(0xe2, 0xe3, 0xcf, 0xd3, 0x0a)];
    const starts = [];  // of the objects 1, 2, …
    let length = parts.reduce((sum, bytes) => sum + bytes.length, 0);
    const write = (bytes) => {
      parts.push(bytes);
      length += bytes.length;
    };
    const writeText = (text) => write(bytesOf(text));

    // A number for an object that others name before it is written
    function reserve() {
      starts.push(null);
      return `${starts.length} 0 R`;
    }
    function begin(reference) {
      starts[parseInt(reference, 10) - 1] = length;
      writeText(`${parseInt(reference, 10)} 0 obj\n`);
    }
    function add(object, reference = reserve()) {
      begin(reference);
      writeText(`${object}\nendobj\n`);
      return reference;
    }
    async function addStream(bytes, entries = "") {
      const smaller = await compressed(bytes);
      const written = smaller ?? bytes;
      const reference = reserve();
      begin(reference);
      writeText(`<< /Length ${written.length}${smaller ? " /Filter /FlateDecode" : ""} ${entries} >>\nstream\n`);
      write(written);
      writeText("\nendstream\nendobj\n");
      return reference;
    }
    function finish(entries) {
      const tableStart = length;
      writeText(`xref\n0 ${starts.length + 1}\n0000000000 65535 f \n${starts.map((start) => `${String(start).padStart(10, "0")} 00000 n \n`).join("")}`);
      writeText(`trailer\n<< /Size ${starts.length + 1} ${entries} >>\nstartxref\n${tableStart}\n%%EOF\n`);
      return parts;
    }
    return { reserve, add, addStream, finish };
  }

  const twoDigits = (value) => String(value).padStart(2, "0");
  const dateText = (time) => `(D:${time.getFullYear()}${[time.getMonth() + 1, time.getDate(), time.getHours(), time.getMinutes(), time.getSeconds()]
    .map(twoDigits).join("")})`;

  // pages: see page_flow.js
  async function make(pages, title, time = new Date()) {
    const file = createObjectFile();
    const used = { opacities: [], glyphs: { F1: new Map(), F2: new Map() } };
    const tree = file.reserve();
    const resources = file.reserve();
    const [width, height] = [PAPER.width, PAPER.height].map((length) => length * POINTS_PER_UNIT);
    const pageObjects = [];
    for (const shapes of pages) {
      const toPoints = `${numbers(POINTS_PER_UNIT, 0, 0, -POINTS_PER_UNIT, 0, height)} cm`;
      const content = await file.addStream(bytesOf(`${toPoints}\n${drawings(shapes, used)}`));
      pageObjects.push(file.add(`<< /Type /Page /Parent ${tree} /MediaBox [0 0 ${numbers(width, height)}] /Resources ${resources} /Contents ${content} >>`));
    }
    const fonts = [];
    for (const font of FONTS) fonts.push(await addFont(file, font, used.glyphs[font.name]));
    const states = used.opacities.map((opacity, i) => `/G${i} << /ca ${number(opacity)} >>`);
    file.add(`<< /Font << ${fonts.join(" ")} >> /ExtGState << ${states.join(" ")} >> >>`, resources);
    file.add(`<< /Type /Pages /Count ${pageObjects.length} /Kids [${pageObjects.join(" ")}] >>`, tree);
    const catalog = file.add(`<< /Type /Catalog /Pages ${tree} /Lang (en) /ViewerPreferences << /DisplayDocTitle true >> >>`);
    const information = file.add(`<< /Title ${textString(title)} /Creator (NavalSuite) /CreationDate ${dateText(time)} >>`);
    return new Blob(file.finish(`/Root ${catalog} /Info ${information}`), { type: "application/pdf" });
  }

  return { make };
})();
