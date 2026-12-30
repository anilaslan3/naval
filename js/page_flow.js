"use strict";
// Puts texts, tables and graphs below each other on paper and starts new pages. It knows nothing about ships.
// Lengths are tenths of a point, from the upper left corner of an A4 page. A page is a list of the shapes that
// print_chart.js describes, the lowest first.
globalThis.NavalWeb ??= {};

NavalWeb.PAPER = { width: 5953, height: 8419 };  // A4

NavalWeb.createPageFlow = () => {
  const { printable, textWidth } = NavalWeb.printFont;
  const { withUnit } = NavalWeb.outputValueText;
  const { needsAttention, fullText, hasValues } = NavalWeb.outputContent;

  const SIDE_MARGIN = 520;
  const TOP_MARGIN = 640;
  const BOTTOM_MARGIN = 600;
  const LINE_HEIGHT = 1.3;       // of the size of the letters
  const BASELINE = 1.01;         // from the upper edge of the line. Capital letters are then in its middle.
  const CELL_PADDING = 45;
  const ROW_PADDING = 26;        // above and below the text
  const MOST_TABLE_NOTES = 8;
  const LONGEST_UNBROKEN_TEXT = 16;  // a number with its unit stays in one line
  const LEGEND_LINE = 110;
  const PAGE_WIDTH = NavalWeb.PAPER.width - 2 * SIDE_MARGIN;
  const LOWEST_Y = NavalWeb.PAPER.height - BOTTOM_MARGIN;

  const COLOURS = {
    text: "#1b1d20", muted: "#555b64", accent: "#1f5fa8", warning: "#a85400", error: "#b3261e", ok: "#1d7a3c",
    rule: "#c3c8cf", headingFill: "#eef1f5", markedFill: "#e3edf9",
  };
  const BODY = { size: 90 };
  const SMALL = { size: 80 };
  const MESSAGE_COLOURS = { ok: COLOURS.ok, warning: COLOURS.warning, error: COLOURS.error, information: COLOURS.accent };
  const MESSAGE_SIGNS = { ok: "✓", warning: "!", error: "!", information: "i" };

  const pages = [];
  let y = 0;

  const add = (shape, page = pages.at(-1)) => page.push(shape);
  const spaceLeft = () => LOWEST_Y - y;

  function startPage() {
    pages.push([]);
    y = TOP_MARGIN;
  }
  function makeRoom(height) {
    if (height > spaceLeft() && y > TOP_MARGIN) startPage();
  }
  function addSpace(height) {
    if (y > TOP_MARGIN) y += height;
  }

  // ------------------------------------------------------------------------- texts

  // The lines of a text. A word that is wider than a line is cut.
  function linesOf(text, font, width) {
    const lines = [];
    for (const part of printable(text).split("\n")) {
      let line = "";
      for (const word of part.split(" ")) {
        const longer = line === "" ? word : `${line} ${word}`;
        if (textWidth(longer, font) <= width) {
          line = longer;
          continue;
        }
        if (line !== "") lines.push(line);
        line = "";
        for (const letter of word) {
          if (line !== "" && textWidth(line + letter, font) > width) {
            lines.push(line);
            line = "";
          }
          line += letter;
        }
      }
      lines.push(line);
    }
    return lines;
  }
  const textHeight = (text, font, width) => (text === "" ? 0 : linesOf(text, font, width).length * font.size * LINE_HEIGHT);

  // place: { x, y, width, height }. align: "start", "middle" or "end". Above and below the text is the same space.
  function addText(place, text, font, colour, align = "start", page = pages.at(-1)) {
    if (text === "") return;
    const lines = linesOf(text, font, place.width);
    const height = font.size * LINE_HEIGHT;
    const top = place.y + (place.height - lines.length * height) / 2;
    const x = place.x + { start: 0, middle: place.width / 2, end: place.width }[align];
    lines.forEach((line, i) => add({
      kind: "text", x, y: top + i * height + font.size * BASELINE, text: line, size: font.size, isBold: Boolean(font.isBold), colour, anchor: align,
    }, page));
  }
  const addFill = (place, colour) => add({ kind: "rect", ...place, colour });
  const addRule = (atY, { colour = COLOURS.rule, lineWidth = 5, page } = {}) =>
    add({ kind: "line", x1: SIDE_MARGIN, y1: atY, x2: SIDE_MARGIN + PAGE_WIDTH, y2: atY, colour, lineWidth }, page);

  // Over the whole width, below what is there already
  function addWideText(text, font, colour, spaceBelow) {
    const height = textHeight(text, font, PAGE_WIDTH);
    addText({ x: SIDE_MARGIN, y, width: PAGE_WIDTH, height }, text, font, colour);
    y += height + spaceBelow;
  }

  function addTitle(text) {
    addWideText("NavalSuite", { size: 110, isBold: true }, COLOURS.accent, 30);
    addWideText(text, { size: 240, isBold: true }, COLOURS.text, 90);
  }

  function addHeading(text) {
    const font = { size: 170, isBold: true };
    makeRoom(textHeight(text, font, PAGE_WIDTH) + 700);  // not alone at the end of a page
    addWideText(text, font, COLOURS.text, 20);
    addRule(y, { colour: COLOURS.accent, lineWidth: 12 });
    y += 60;
  }

  function addSubheading(text) {
    const font = { size: 115, isBold: true };
    makeRoom(textHeight(text, font, PAGE_WIDTH) + 620);
    addSpace(110);
    addWideText(text, font, COLOURS.accent, 35);
  }

  function addParagraph(text, isMuted = false) {
    const font = isMuted ? SMALL : BODY;
    makeRoom(textHeight(text, font, PAGE_WIDTH));
    addWideText(text, font, isMuted ? COLOURS.muted : COLOURS.text, 25);
  }

  function addMainResults(values) {
    if (values.length === 0) return;
    const width = PAGE_WIDTH / values.length;
    const nameHeight = Math.max(...values.map(({ name }) => textHeight(name, BODY, width - 100)));
    const height = 280 + nameHeight;
    makeRoom(height);
    addFill({ x: SIDE_MARGIN, y, width: PAGE_WIDTH, height }, COLOURS.headingFill);
    values.forEach((value, i) => {
      const x = SIDE_MARGIN + i * width + 80;
      addText({ x, y: y + 20, width: width - 100, height: 210 }, withUnit(value), { size: 200, isBold: true }, COLOURS.text);
      addText({ x, y: y + 235, width: width - 100, height: nameHeight }, value.name, BODY, COLOURS.muted);
    });
    y += height + 60;
  }

  function addMessage(message) {
    const MARK_WIDTH = 110;
    const width = PAGE_WIDTH - MARK_WIDTH;
    const height = textHeight(fullText(message), BODY, width);
    makeRoom(height);
    const colour = MESSAGE_COLOURS[message.mark];
    const line = { x: SIDE_MARGIN, y, width: MARK_WIDTH, height: BODY.size * LINE_HEIGHT };  // beside the first line
    addText(line, MESSAGE_SIGNS[message.mark], { ...BODY, isBold: true }, colour);
    addText({ x: SIDE_MARGIN + MARK_WIDTH, y, width, height }, fullText(message), BODY, needsAttention(message) ? colour : COLOURS.text);
    y += height + 28;
  }

  // ------------------------------------------------------------------------ values

  // Name, value, unit and note, one line for each value
  function addValues({ title, values, notes }) {
    if (title !== "" && title !== "Results") {  // the heading above says "Results"
      const font = { size: 95, isBold: true };
      makeRoom(420);
      addSpace(55);
      addWideText(title, font, COLOURS.text, 15);
      addRule(y);
    }
    const hasNotes = values.some(({ note = "" }) => note !== "");
    // Of the page width: the name, the value, the unit and the note
    const [nameWidth, valueWidth, unitWidth] = (hasNotes ? [0.36, 0.18, 0.12] : [0.52, 0.26, 0.22]).map((part) => part * PAGE_WIDTH);
    const noteWidth = PAGE_WIDTH - nameWidth - valueWidth - unitWidth;
    for (const { name, value, unit = "", note = "", isExplaining } of values) {
      const font = isExplaining ? SMALL : BODY;
      const colour = isExplaining ? COLOURS.muted : COLOURS.text;
      const indent = isExplaining ? 120 : 20;
      const usedValueWidth = unit === "" ? valueWidth + unitWidth : valueWidth;  // a choice has no unit and may use that space
      const height = 2 * ROW_PADDING + Math.max(textHeight(name, font, nameWidth - indent - 20),
        textHeight(value, font, usedValueWidth - 40), textHeight(unit, font, unitWidth - 20), textHeight(note, SMALL, noteWidth - 20));
      makeRoom(height);
      const valueX = SIDE_MARGIN + nameWidth;
      addText({ x: SIDE_MARGIN + indent, y, width: nameWidth - indent - 20, height }, name, font, colour);
      addText({ x: valueX + 20, y, width: usedValueWidth - 40, height }, value, font, colour, "middle");
      addText({ x: valueX + valueWidth, y, width: unitWidth - 20, height }, unit, font, colour, "middle");
      addText({ x: valueX + valueWidth + unitWidth, y, width: noteWidth - 20, height }, note, SMALL, COLOURS.muted);
      y += height;
      addRule(y);
    }
    for (const note of notes) {
      addSpace(20);
      addParagraph(note, true);
    }
  }

  // ------------------------------------------------------------------------ tables

  const bold = (font) => ({ ...font, isBold: true });
  const widestWord = (text, font) => Math.max(...text.split(" ").map((word) => textWidth(word, font)));

  // For each column: { smallest: with the longest word, wanted: with the longest text in one line }
  function columnWidths({ headers, rows }, font) {
    return headers.map((header, column) => {
      const headerWidth = widestWord(printable(header), bold(font));  // a heading may always take more lines
      const width = { smallest: headerWidth, wanted: headerWidth };
      for (const { cells, isMarked } of rows) {
        const text = printable(cells[column]?.text ?? "");
        const cellFont = isMarked ? bold(font) : font;
        const wholeWidth = textWidth(text, cellFont);
        width.smallest = Math.max(width.smallest, text.length <= LONGEST_UNBROKEN_TEXT ? wholeWidth : widestWord(text, cellFont));
        width.wanted = Math.max(width.wanted, wholeWidth);
      }
      // A little more, so that a text that just fits is not broken
      return { smallest: width.smallest + 2 * CELL_PADDING + 4, wanted: width.wanted + 2 * CELL_PADDING + 4 };
    });
  }
  const sumOf = (numbers) => numbers.reduce((sum, number) => sum + number, 0);

  // The widths of some of the columns on the page, which they always fill
  function widthsOnPage(all, columns) {
    const used = columns.map((column) => all[column]);
    const smallest = sumOf(used.map((width) => width.smallest));
    const wishes = used.map((width) => width.wanted - width.smallest);
    const wish = sumOf(wishes);
    const spare = Math.max(PAGE_WIDTH - smallest, 0);
    const givenWish = Math.min(spare, wish);
    const rest = (spare - givenWish) / columns.length;
    const scale = Math.min(PAGE_WIDTH / smallest, 1);  // a single word can be wider than the page
    return used.map((width, i) => (width.smallest + (wish > 0 ? wishes[i] / wish * givenWish : 0) + rest) * scale);
  }

  // The columns of each part of a table that is too wide. Every part has the first columns again.
  function partsOfTable(widths, repeatedCount) {
    const repeated = widths.slice(0, repeatedCount).map((_, i) => i);
    const parts = [];
    let next = repeatedCount;
    while (next < widths.length) {
      const columns = [...repeated, next];
      next += 1;
      while (next < widths.length && sumOf([...columns, next].map((column) => widths[column].smallest)) <= PAGE_WIDTH) {
        columns.push(next);
        next += 1;
      }
      parts.push(columns);
    }
    return parts;
  }

  // The heading row comes again on every page.
  function addTable(table, repeatedColumns = 1) {
    if (table.title !== "") addSubheading(table.title);
    if (hasValues(table)) {
      // Slightly smaller letters can save a table from being printed in parts.
      let font = { size: 85 };
      let widths = columnWidths(table, font);
      if (sumOf(widths.map(({ smallest }) => smallest)) > PAGE_WIDTH) {
        font = { size: 75 };
        widths = columnWidths(table, font);
      }
      partsOfTable(widths, Math.min(repeatedColumns, widths.length - 1)).forEach((columns, i) => {
        if (i > 0) {
          addSpace(60);
          makeRoom(600);
          addParagraph("More columns of the same table", true);
        }
        addTablePart(table, columns, widthsOnPage(widths, columns), font);
      });
    } else {
      addParagraph("No values.", true);
    }
    const { notes } = table;
    if (notes.length > 0) addSpace(25);
    for (const note of notes.slice(0, MOST_TABLE_NOTES)) addParagraph(note, true);
    if (notes.length > MOST_TABLE_NOTES) addParagraph(`${notes.length - MOST_TABLE_NOTES} more notes are in the Excel file.`, true);
  }

  function addTablePart({ headers, rows, textColumns = [] }, columns, widths, font) {
    const rowHeight = (texts, rowFont) => 2 * ROW_PADDING
      + Math.max(...texts.map((text, i) => textHeight(text, rowFont, widths[i] - 2 * CELL_PADDING)), font.size * LINE_HEIGHT);
    const addCells = (texts, height, rowFont, colourOf, alignOf) => {
      let x = SIDE_MARGIN;
      texts.forEach((text, i) => {
        addText({ x: x + CELL_PADDING, y, width: widths[i] - 2 * CELL_PADDING, height }, text, rowFont, colourOf(i), alignOf(i));
        x += widths[i];
      });
      y += height;
      addRule(y);
    };
    const headerTexts = columns.map((column) => headers[column]);
    const headerHeight = rowHeight(headerTexts, bold(font));
    const addHeader = () => {
      addFill({ x: SIDE_MARGIN, y, width: PAGE_WIDTH, height: headerHeight }, COLOURS.headingFill);
      addCells(headerTexts, headerHeight, bold(font), () => COLOURS.text, () => "middle");
    };
    rows.forEach(({ cells, isMarked }, index) => {
      const shown = columns.map((column) => cells[column] ?? { text: "" });
      const texts = shown.map(({ text }) => text);
      const rowFont = isMarked ? bold(font) : font;
      const height = rowHeight(texts, rowFont);
      if (index === 0) {
        makeRoom(height + headerHeight);
        addHeader();
      } else if (height > spaceLeft()) {
        startPage();
        addHeader();
      }
      if (isMarked) addFill({ x: SIDE_MARGIN, y, width: PAGE_WIDTH, height }, COLOURS.markedFill);
      addCells(texts, height, rowFont, (i) => (shown[i].hasWarning ? COLOURS.warning : COLOURS.text),
        (i) => (textColumns.includes(columns[i]) ? "start" : "middle"));
    });
    y += 20;
  }

  // ------------------------------------------------------------------------ graphs

  // The names of the curves with their colours, and at the right for which point their values are
  function placeLegend({ legend, at }) {
    const rowHeight = SMALL.size * 1.7;
    const places = [];
    let x = 0;
    let row = 0;
    const next = (width) => {
      if (x > 0 && x + width > PAGE_WIDTH) {
        x = 0;
        row += 1;
      }
      const place = { x: SIDE_MARGIN + x, row };
      x += width + 160;
      return place;
    };
    for (const item of legend) places.push({ item, ...next(LEGEND_LINE + 50 + textWidth(printable(item.text), SMALL)) });
    const atPlace = at === "" ? null : next(textWidth(printable(at), SMALL));
    return { places, atRow: atPlace?.row, rowHeight, height: (row + 1) * rowHeight + 30 };
  }

  function addLegend({ at }, { places, atRow, rowHeight }) {
    for (const { item: { text, colour, isDashed, isArea }, x, row } of places) {
      const rowY = y + row * rowHeight;
      const middle = rowY + rowHeight / 2;
      if (isArea) add({ kind: "rect", x, y: middle - 35, width: LEGEND_LINE, height: 70, colour, opacity: 0.35 });
      else add({ kind: "line", x1: x, y1: middle, x2: x + LEGEND_LINE, y2: middle, colour, lineWidth: 16, dashes: isDashed ? [36, 22] : null });
      addText({ x: x + LEGEND_LINE + 50, y: rowY, width: PAGE_WIDTH, height: rowHeight }, text, SMALL, COLOURS.text);
    }
    if (at !== "") addText({ x: SIDE_MARGIN, y: y + atRow * rowHeight, width: PAGE_WIDTH, height: rowHeight }, at, SMALL, COLOURS.muted, "end");
  }

  function addGraph({ title, picture, reason, notes }) {
    const warn = (note) => addMessage({ mark: "warning", name: "", text: note });
    if (!picture) {
      addSubheading(`Graph: ${title}`);  // an empty frame would only take room
      addParagraph(reason, true);
      notes.filter((note) => !reason.includes(note)).forEach(warn);
      return;
    }
    const scale = PAGE_WIDTH / picture.width;
    const legend = placeLegend(picture);
    const height = legend.height + picture.height * scale;
    makeRoom(height + 320);
    addSubheading(`Graph: ${title}`);
    addLegend(picture, legend);
    add({ kind: "drawing", x: SIDE_MARGIN, y: y + legend.height, scale, shapes: picture.shapes });
    y += height + 25;
    notes.forEach(warn);
  }

  // ----------------------------------------------------------------- header and footer

  // The text, shortened to one line of this width
  function shortened(text, width) {
    const whole = printable(text).replaceAll("\n", " ");
    if (textWidth(whole, SMALL) <= width) return whole;
    const letters = [...whole];
    while (letters.length > 0 && textWidth(`${letters.join("")}…`, SMALL) > width) letters.pop();
    return `${letters.join("").trimEnd()}…`;
  }

  // Adds the line at the top and the bottom of every page and gives the pages.
  function finish(title, revision) {
    const headerY = TOP_MARGIN - 150;
    const footerY = LOWEST_Y + 130;
    const titleWidth = PAGE_WIDTH * 0.7;
    const revisionWidth = PAGE_WIDTH * 0.28;
    const shownRevision = revision.trim() === "" ? "" : `Revision ${revision.trim()}`;
    pages.forEach((page, i) => {
      const addSmall = (x, atY, width, text, align) =>
        addText({ x, y: atY, width, height: 120 }, shortened(text, width), SMALL, COLOURS.muted, align, page);
      addSmall(SIDE_MARGIN, headerY - 130, titleWidth, title, "start");
      addSmall(SIDE_MARGIN + PAGE_WIDTH - revisionWidth, headerY - 130, revisionWidth, shownRevision, "end");
      addSmall(SIDE_MARGIN, footerY + 15, PAGE_WIDTH, `Page ${i + 1} of ${pages.length}`, "end");
      addRule(headerY, { page });
      addRule(footerY, { page });
    });
    return pages;
  }

  startPage();
  return { startPage, addTitle, addHeading, addSubheading, addParagraph, addMainResults, addValues, addMessage, addTable, addGraph, finish };
};
