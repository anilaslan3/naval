"use strict";
// Writes cells copied from Excel into the weights and tanks of a loading condition, as in the desktop
// program (ui/src/data/loading_inputs.cpp).
globalThis.NavalWeb ??= {};

// { columns, newWeight, newTank }: from core.loadingConditionsDefinitions()
NavalWeb.createLoadingText = ({ columns, newWeight, newTank }) => {
  const { parse } = NavalWeb.numberText;
  const COLUMN_COUNT = columns.length + 1;  // the first one has the name
  const VOLUME_COLUMN = columns.findIndex(({ key }) => key === "volume_m3") + 1;

  const newItem = (kind) => structuredClone(kind === "weight" ? newWeight : newTank);
  const isUsedBy = ({ isForWeights, isForTanks }, kind) => (kind === "weight" ? isForWeights : isForTanks);

  // Excel separates the cells with tabs. Without the empty lines
  const rowsOf = (text) => text.split(/\r\n|\r|\n/).filter((line) => line.trim() !== "")
    .map((line) => line.split("\t").map((cell) => cell.trim()));

  // Writes one copied cell. Gives what is wrong with it, or nothing.
  function writeCell(item, column, cell) {
    if (cell === "" || cell === "-") return "";
    if (column === 0) {
      item.name = cell;
      return "";
    }
    const definition = columns[column - 1];
    const number = parse(cell);
    if (number === null) return `"${cell.slice(0, 20)}" is not a number for ${definition.name.toLowerCase()}.`;
    if (isUsedBy(definition, item.kind)) {
      item.numbers[definition.key] = number;
      return "";
    }
    // The mass of a tank is calculated, so a copied one is not needed.
    return item.kind === "tank" || number === 0 ? ""
      : `"${item.name}" is a weight, so it has no ${definition.name.toLowerCase()}.`;
  }

  // From a row and a column on. Rows below the last item become new items: a tank when they have a volume,
  // otherwise a weight. Gives { items }, or { problem }: nothing can be used, and this says why.
  function paste(items, firstRow, firstColumn, text) {
    const rows = rowsOf(text);
    const hasNoNumber = (cells) => cells.every((cell) => parse(cell) === null);
    if (rows.length > 1 && rows[0].length > 1 && hasNoNumber(rows[0])) rows.shift();  // the names of the columns
    if (rows.length === 0) return { problem: "There is no text to paste." };

    const changed = structuredClone(items);
    for (const [i, cells] of rows.entries()) {
      const place = `Row ${i + 1}: `;
      if (firstColumn + cells.length > COLUMN_COUNT) {
        return { problem: `${place}too many columns. The order is that of this table.` };
      }
      if (firstRow + i >= changed.length) {
        changed.push(newItem(parse(cells[VOLUME_COLUMN - firstColumn] ?? "") === null ? "weight" : "tank"));
      }
      const item = changed[Math.min(firstRow + i, changed.length - 1)];
      for (const [j, cell] of cells.entries()) {
        const problem = writeCell(item, firstColumn + j, cell);
        if (problem) return { problem: place + problem };
      }
    }
    return { items: changed };
  }

  return { newItem, isUsedBy, paste };
};
