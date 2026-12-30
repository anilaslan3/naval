"use strict";
// Reads the offsets of a hull from a text: cells copied from Excel, or a .csv or .txt file. As in the
// desktop program (ui/src/data/offsets_text.cpp).
//   Waterline table: the heights in the first row, the station positions in the first column.
//   Points by station: three columns with station position, height and half-breadth.
globalThis.NavalWeb ??= {};

NavalWeb.offsetsText = (() => {
  const { parse } = NavalWeb.numberText;

  function separatorOf(text) {
    if (text.includes("\t")) return "\t";
    if (text.includes(";")) return ";";
    // "0,5 1,2" has decimal commas and spaces between the columns. In "0, 5, 1.2" the commas separate
    // the columns.
    const hasSpaceBetweenNumbers = /[\d.][ ]+[-\d.,]/.test(text);
    return text.includes(",") && (!hasSpaceBetweenNumbers || /,\s/.test(text)) ? "," : " ";
  }

  function cellsOf(line, separator) {
    if (separator === " ") return line.split(/\s+/).filter((cell) => cell !== "");
    const cells = [];
    let cell = "";
    let isQuoted = false;  // Excel writes "1,5" when the comma is also the separator
    for (const character of line) {
      if (character === "\"") isQuoted = !isQuoted;
      else if (character === separator && !isQuoted) {
        cells.push(cell.trim());
        cell = "";
      } else cell += character;
    }
    return [...cells, cell.trim()];
  }

  // Without the empty rows
  const rowsOf = (text, separator) => text.replaceAll("\uFEFF", "").split(/\r\n|\r|\n/)
    .map((line) => cellsOf(line, separator)).filter((row) => row.some((cell) => cell !== ""));

  // Excel can copy empty columns on the right too.
  function withoutEmptyLastColumns(rows) {
    const width = Math.max(1, ...rows.map((row) => row.findLastIndex((cell) => cell !== "") + 1));
    return rows.map((row) => Array.from({ length: width }, (_, i) => row[i] ?? ""));
  }

  function notANumber(cell, row, column) {
    const place = `Row ${row + 1}, column ${column + 1}`;
    return { problem: cell === "" ? `${place} is empty.` : `${place} is not a number: "${cell.slice(0, 20)}".` };
  }

  function readTable(rows, separator) {
    // The corner above the station positions is empty, so it is missing between spaces.
    const isBetweenSpaces = separator === " ";
    if (isBetweenSpaces && rows.length > 1 && rows[0].length === rows[1].length - 1) rows[0].unshift("");
    if (isBetweenSpaces && rows.some((row) => row.length !== rows[0].length)) {
      return { problem: "The rows do not have the same number of columns. Between spaces an empty cell cannot be seen: "
        + "use tabs or semicolons." };
    }
    const cells = withoutEmptyLastColumns(rows);
    if (cells.length < 2 || cells[0].length < 2) {
      return { problem: "A waterline table needs the heights in the first row and the station positions in the first column." };
    }
    for (const [i, row] of cells.entries()) {
      for (const [j, cell] of row.entries()) {
        const isCorner = i === 0 && j === 0;  // it may have any text
        const mayBeEmpty = i > 0 && j > 0;
        if (!isCorner && parse(cell) === null && !(mayBeEmpty && cell === "")) return notANumber(cell, i, j);
      }
    }
    const [heights, ...stations] = cells.map((row) => row.map(parse));
    return { offsets: {
      form: "waterline_table", stations: [],
      table: {
        waterlineHeightsM: heights.slice(1), stationPositionsM: stations.map(([position]) => position),
        halfBreadthsM: stations.map((row) => row.slice(1)),
      },
    } };
  }

  function readPoints(rows) {
    const cells = withoutEmptyLastColumns(rows);
    if (cells[0].every((cell) => parse(cell) === null)) cells.shift();  // the names of the columns
    if (cells.length === 0 || cells[0].length !== 3) {
      return { problem: "Points need three columns: station position, height, half-breadth." };
    }
    const stations = new Map();
    for (const [i, row] of cells.entries()) {
      const numbers = row.map(parse);
      const wrong = numbers.indexOf(null);
      if (wrong >= 0) return notANumber(row[wrong], i, wrong);
      const [positionM, heightM, halfBreadthM] = numbers;
      if (!stations.has(positionM)) stations.set(positionM, { positionM, points: [] });
      stations.get(positionM).points.push({ heightM, halfBreadthM });
    }
    return { offsets: {
      form: "points_by_station", table: { stationPositionsM: [], waterlineHeightsM: [], halfBreadthsM: [] },
      stations: [...stations.values()].sort((a, b) => a.positionM - b.positionM),  // from aft to forward
    } };
  }

  // { offsets }, or { problem }: nothing can be used, and this says why
  function read(text, form) {
    const separator = separatorOf(text);
    const rows = rowsOf(text, separator);
    if (rows.length === 0) return { problem: "There is no text." };
    return form === "waterline_table" ? readTable(rows, separator) : readPoints(rows);
  }

  return { read };
})();
