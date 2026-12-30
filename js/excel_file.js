"use strict";
// Writes sheets as an .xlsx file: numbers and texts with a few looks, no formulas and no graphs.
//
// sheet: { name, rows: [[cell]], columnWidths: { <column from 0>: characters } }
// cell: { text, number: { value, decimals, hasGroups, unit }, look }       without text and number: empty
//   decimals: -1: as Excel likes. hasGroups: 12 345. unit: behind the number in the same cell
//   look: "normal" (also when missing), "title", "heading", "subheading", "table_header", "muted", "warning" or "marked"
globalThis.NavalWeb ??= {};

NavalWeb.excelFile = (() => {
  const SHEET_FORMAT = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const RELATION_FORMAT = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const PACKAGE_FORMAT = "http://schemas.openxmlformats.org/package/2006/";
  const LONGEST_SHEET_NAME = 31;
  const LONGEST_CELL_TEXT = 32767;
  const FIRST_OWN_NUMBER_FORMAT = 164;  // the numbers below belong to Excel
  const USUAL_COLUMN_WIDTH = 15;

  // -------------------------------------------------------------------------- XML

  const NOT_IN_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g;
  const SIGNS = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  const cleanText = (text) => text.replace(NOT_IN_XML, "").slice(0, LONGEST_CELL_TEXT);
  const escaped = (text) => String(text).replace(/[&<>"]/g, (sign) => SIGNS[sign]);
  const xml = (name, attributes = {}, ...children) => {
    const start = `<${name}${Object.entries(attributes).map(([key, value]) => ` ${key}="${escaped(value)}"`).join("")}`;
    return children.length === 0 ? `${start}/>` : `${start}>${children.join("")}</${name}>`;
  };
  const part = (name, content) =>
    ({ name, content: new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${content}`) });

  // ------------------------------------------------------------------------- looks

  // The places in the lists of fonts and fills below
  const LOOKS = {
    normal: { font: 0 }, title: { font: 1 }, heading: { font: 2 }, subheading: { font: 3 },
    table_header: { font: 3, fill: 2, isCentred: true, hasLine: true, isWrapped: true },
    muted: { font: 4 }, warning: { font: 5 }, marked: { font: 3, fill: 3 },
  };
  const FONTS = [
    { size: 11, colour: "FF1B1D20" }, { size: 16, colour: "FF1B1D20", isBold: true }, { size: 13, colour: "FF1F5FA8", isBold: true },
    { size: 11, colour: "FF1B1D20", isBold: true }, { size: 11, colour: "FF555B64" }, { size: 11, colour: "FFA85400" }];
  const FILL_COLOURS = ["FFEEF1F5", "FFE3EDF9"];  // after the two that Excel has fixed

  // A unit such as ° or % stands right behind its number.
  const isCloseUnit = (unit) => unit === "°" || unit === "%";

  function numberFormat({ decimals, hasGroups, unit = "" }) {
    if (decimals < 0) return "General";
    const digits = (hasGroups ? "#,##0" : "0") + (decimals > 0 ? `.${"0".repeat(decimals)}` : "");
    return unit === "" ? digits : `${digits}"${isCloseUnit(unit) ? "" : " "}${unit.replaceAll('"', "")}"`;
  }

  // Every pair of a look and a number format that the sheets use gets a number.
  function createStyles() {
    const styles = [{ look: "normal", format: "General" }];  // the first style is the one of an empty cell
    const formats = [];

    function numberOf({ look = "normal", number }) {
      const format = number ? numberFormat(number) : "General";
      const known = styles.findIndex((style) => style.look === look && style.format === format);
      if (known >= 0) return known;
      if (format !== "General" && !formats.includes(format)) formats.push(format);
      return styles.push({ look, format }) - 1;
    }

    const font = ({ size, colour, isBold }) => xml("font", {}, ...(isBold ? [xml("b")] : []), xml("sz", { val: size }),
      xml("color", { rgb: colour }), xml("name", { val: "Calibri" }));
    const fills = [
      ...["none", "gray125"].map((patternType) => xml("fill", {}, xml("patternFill", { patternType }))),
      ...FILL_COLOURS.map((rgb) => xml("fill", {}, xml("patternFill", { patternType: "solid" }, xml("fgColor", { rgb }))))];
    const border = (bottom) => xml("border", {}, xml("left"), xml("right"), xml("top"), bottom);
    const borders = [border(xml("bottom")), border(xml("bottom", { style: "thin" }, xml("color", { rgb: "FFC3C8CF" })))];

    function cellStyle({ look, format }) {
      const { font: fontId, fill: fillId = 0, isCentred, hasLine, isWrapped } = LOOKS[look];
      const place = formats.indexOf(format);
      return xml("xf", {
        numFmtId: place < 0 ? 0 : FIRST_OWN_NUMBER_FORMAT + place, fontId, fillId, borderId: hasLine ? 1 : 0, xfId: 0,
        applyNumberFormat: 1, applyFont: 1, applyFill: 1, applyBorder: 1, applyAlignment: 1,
      }, xml("alignment", { vertical: "center", ...(isCentred || format !== "General" ? { horizontal: "center" } : {}),
        ...(isWrapped ? { wrapText: 1 } : {}) }));
    }

    const list = (name, items) => xml(name, { count: items.length }, ...items);
    const content = () => xml("styleSheet", { xmlns: SHEET_FORMAT },
      ...(formats.length === 0 ? [] : [list("numFmts", formats.map((formatCode, i) =>
        xml("numFmt", { numFmtId: FIRST_OWN_NUMBER_FORMAT + i, formatCode })))]),
      list("fonts", FONTS.map(font)), list("fills", fills), list("borders", borders),
      list("cellStyleXfs", [xml("xf", { numFmtId: 0, fontId: 0, fillId: 0, borderId: 0 })]),
      list("cellXfs", styles.map(cellStyle)), list("cellStyles", [xml("cellStyle", { name: "Normal", xfId: 0, builtinId: 0 })]));

    return { numberOf, content };
  }

  // ------------------------------------------------------------------------ sheets

  // 0 is A, 26 is AA
  function columnName(column) {
    let name = "";
    for (let rest = column + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) name = String.fromCharCode(65 + (rest - 1) % 26) + name;
    return name;
  }

  const isEmpty = ({ text = "", number }) => !number && text === "";

  function cellPart(cell, place, style) {
    if (cell.number) return xml("c", { r: place, s: style }, xml("v", {}, String(cell.number.value)));
    return xml("c", { r: place, s: style, t: "inlineStr" },
      xml("is", {}, xml("t", { "xml:space": "preserve" }, escaped(cleanText(cell.text)))));
  }

  function sheetPart({ rows, columnWidths }, styles) {
    const rowParts = rows.map((cells, row) => xml("row", { r: row + 1 }, ...cells.flatMap((cell, column) =>
      (isEmpty(cell) ? [] : [cellPart(cell, `${columnName(column)}${row + 1}`, styles.numberOf(cell))]))));
    const columns = Object.entries(columnWidths).map(([column, width]) =>
      xml("col", { min: Number(column) + 1, max: Number(column) + 1, width, customWidth: 1 }));
    return xml("worksheet", { xmlns: SHEET_FORMAT },
      xml("sheetPr", {}, xml("pageSetUpPr", { fitToPage: 1 })),
      xml("sheetFormatPr", { defaultColWidth: USUAL_COLUMN_WIDTH, defaultRowHeight: 15 }),
      ...(columns.length === 0 ? [] : [xml("cols", {}, ...columns)]),
      xml("sheetData", {}, ...rowParts),
      // One page wide when somebody prints it
      xml("pageSetup", { paperSize: 9, orientation: "landscape", fitToHeight: 0 }));
  }

  // Names that Excel accepts: short enough, without its special characters, and each only once
  function sheetNames(wantedNames) {
    const used = new Set();  // Excel does not see a difference between A and a
    return wantedNames.map((wanted) => {
      const allowed = wanted.replace(/[[\]:*?/\\\u0000-\u001f]/g, "-").trim();
      const name = allowed.slice(0, LONGEST_SHEET_NAME).trim().replace(/^'+|'+$/g, "") || "Sheet";
      let unique = name;
      for (let number = 2; used.has(unique.toLowerCase()); number += 1) {
        const ending = ` (${number})`;
        unique = name.slice(0, LONGEST_SHEET_NAME - ending.length).trim() + ending;
      }
      used.add(unique.toLowerCase());
      return unique;
    });
  }

  // -------------------------------------------------------------------------- file

  const relations = (typesAndTargets) => xml("Relationships", { xmlns: `${PACKAGE_FORMAT}relationships` },
    ...typesAndTargets.map(([type, target], i) => xml("Relationship", { Id: `rId${i + 1}`, Type: type, Target: target })));

  function contentTypes(sheetPaths) {
    const excel = (type) => `application/vnd.openxmlformats-officedocument.spreadsheetml.${type}+xml`;
    const override = (path, type) => xml("Override", { PartName: `/${path}`, ContentType: type });
    return xml("Types", { xmlns: `${PACKAGE_FORMAT}content-types` },
      xml("Default", { Extension: "rels", ContentType: "application/vnd.openxmlformats-package.relationships+xml" }),
      xml("Default", { Extension: "xml", ContentType: "application/xml" }),
      override("xl/workbook.xml", excel("sheet.main")), override("xl/styles.xml", excel("styles")),
      override("docProps/core.xml", "application/vnd.openxmlformats-package.core-properties+xml"),
      ...sheetPaths.map((path) => override(`xl/${path}`, excel("worksheet"))));
  }

  const properties = (title, time) => xml("cp:coreProperties", {
    "xmlns:cp": `${PACKAGE_FORMAT}metadata/core-properties`, "xmlns:dc": "http://purl.org/dc/elements/1.1/",
    "xmlns:dcterms": "http://purl.org/dc/terms/", "xmlns:xsi": "http://www.w3.org/2001/XMLSchema-instance",
  }, xml("dc:title", {}, escaped(cleanText(title))), xml("dc:creator", {}, "NavalSuite"),
  xml("dcterms:created", { "xsi:type": "dcterms:W3CDTF" }, `${time.toISOString().slice(0, 19)}Z`));

  // The file as a Blob
  function make(sheets, title) {
    const time = new Date();
    const styles = createStyles();
    const paths = sheets.map((_, i) => `worksheets/sheet${i + 1}.xml`);
    const sheetParts = sheets.map((sheet, i) => part(`xl/${paths[i]}`, sheetPart(sheet, styles)));
    const workbook = xml("workbook", { xmlns: SHEET_FORMAT, "xmlns:r": RELATION_FORMAT },
      xml("sheets", {}, ...sheets.map(({ name }, i) => xml("sheet", { name: cleanText(name), sheetId: i + 1, "r:id": `rId${i + 1}` }))));
    const parts = [
      part("[Content_Types].xml", contentTypes(paths)),
      part("_rels/.rels", relations([[`${RELATION_FORMAT}/officeDocument`, "xl/workbook.xml"],
        [`${PACKAGE_FORMAT}relationships/metadata/core-properties`, "docProps/core.xml"]])),
      part("docProps/core.xml", properties(title, time)),
      part("xl/workbook.xml", workbook),
      part("xl/_rels/workbook.xml.rels", relations([...paths.map((path) => [`${RELATION_FORMAT}/worksheet`, path]),
        [`${RELATION_FORMAT}/styles`, "styles.xml"]])),
      part("xl/styles.xml", styles.content()),
      ...sheetParts];
    return new Blob(NavalWeb.makeZip(parts, time), { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }

  // The text that Excel shows in the cell
  function shownText({ text = "", number }) {
    if (!number) return text;
    const { value, decimals, hasGroups, unit = "" } = number;
    const digits = decimals < 0 ? String(value) : value.toFixed(decimals);
    const [whole, rest] = digits.split(".");
    const grouped = hasGroups ? whole.replace(/\B(?=(\d{3})+$)/g, ",") : whole;
    return `${grouped}${rest === undefined ? "" : `.${rest}`}${unit === "" || isCloseUnit(unit) ? "" : " "}${unit}`;
  }

  return { USUAL_COLUMN_WIDTH, isEmpty, columnName, sheetNames, make, shownText };
})();
