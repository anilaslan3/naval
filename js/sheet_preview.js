"use strict";
// Shows the sheets of the Excel file like Excel: a grid with letters and numbers, and the names of the sheets below it.
globalThis.NavalWeb ??= {};

NavalWeb.createSheetPreview = () => {
  const { element, button } = NavalWeb.html;
  const { USUAL_COLUMN_WIDTH, columnName, isEmpty, shownText } = NavalWeb.excelFile;
  const PIXELS_PER_CHARACTER = 7;
  const NUMBER_COLUMN_WIDTH = 44;
  const FEWEST_COLUMNS = 12;  // a narrow sheet looks like a sheet too
  const FEWEST_ROWS = 40;

  const grid = element("div", { class: "sheet-frame", tabindex: "0", role: "tabpanel", "aria-label": "Preview of the Excel file" });
  const names = element("div", { class: "sheet-names", role: "tablist", "aria-label": "Sheets" });
  const main = element("div", { class: "sheet-preview" }, grid, names);
  let sheets = [];
  let openName = "";

  // As in Excel, a long text runs over the empty cells on its right.
  function rowOf(cells, number, columnCount) {
    const used = cells.slice(0, cells.findLastIndex((cell) => !isEmpty(cell)) + 1);
    const lastIsText = used.length > 0 && !used.at(-1).number && used.at(-1).look !== "table_header";
    const freeColumns = columnCount - used.length;
    return element("tr", {},
      element("th", { scope: "row" }, String(number)),
      ...used.map((cell, i) => element("td", {
        class: `is-${cell.look ?? "normal"}${cell.number ? " is-number" : ""}`,
        colspan: lastIsText && i === used.length - 1 ? freeColumns + 1 : null,
      }, shownText(cell))),
      ...Array.from({ length: lastIsText ? 0 : freeColumns }, () => element("td")));
  }

  function showSheet(name) {
    openName = name;
    const { rows, columnWidths } = sheets.find((sheet) => sheet.name === name);
    for (const tab of names.children) tab.setAttribute("aria-selected", String(tab.textContent === name));
    const columnCount = Math.max(FEWEST_COLUMNS, ...rows.map((cells) => cells.length));
    const columns = Array.from({ length: columnCount }, (_, i) => i);
    const widths = columns.map((column) => PIXELS_PER_CHARACTER * (columnWidths[column] ?? USUAL_COLUMN_WIDTH));
    const width = NUMBER_COLUMN_WIDTH + widths.reduce((sum, each) => sum + each, 0);
    const shownRows = [...rows, ...Array.from({ length: Math.max(FEWEST_ROWS - rows.length, 0) }, () => [])];
    grid.replaceChildren(element("table", { style: `width: ${width}px` },
      element("colgroup", {}, ...[NUMBER_COLUMN_WIDTH, ...widths].map((each) => element("col", { style: `width: ${each}px` }))),
      element("thead", {}, element("tr", {}, element("td"), ...columns.map((column) => element("th", { scope: "col" }, columnName(column))))),
      element("tbody", {}, ...shownRows.map((cells, i) => rowOf(cells, i + 1, columnCount)))));
  }

  return {
    main,
    show(newSheets) {
      sheets = newSheets;
      const isSameSheet = sheets.some(({ name }) => name === openName);
      const { scrollTop, scrollLeft } = grid;
      names.replaceChildren(...sheets.map(({ name }) => button(name, () => {
        showSheet(name);
        grid.scrollTo(0, 0);
      }, { role: "tab" })));
      showSheet(isSameSheet ? openName : sheets[0].name);
      grid.scrollTo(isSameSheet ? scrollLeft : 0, isSameSheet ? scrollTop : 0);
    },
  };
};
