"use strict";
// The sheets of the Excel file from the content of a file, see output_content.js. The preview shows the same sheets.
globalThis.NavalWeb ??= {};

NavalWeb.outputSheets = (() => {
  const { shownNumber } = NavalWeb.outputValueText;
  const content = NavalWeb.outputContent;
  const KINDS = { ok: "OK", information: "Note", warning: "Warning", error: "Error" };

  const textCell = (text, look = "normal") => ({ text, look });

  // A number stays a number, so Excel can calculate with it. The unit is a part of its format. Only for values: the
  // name "205 m ferry" would become the number 205.
  function valueCell(text, look = "normal") {
    const number = shownNumber(text);
    if (!number) return textCell(text, look);
    const { value, decimals, unit, numberText } = number;
    return { number: { value, decimals, unit, hasGroups: numberText.includes("\u00a0") }, look };
  }

  // Adds rows to one sheet from top to bottom.
  function createSheetWriter(name, columnWidths = { 0: 44, 1: 18 }) {
    const rows = [];
    const addRow = (...cells) => rows.push(cells);
    const addLine = (text, look) => addRow(textCell(text, look));
    const addSpace = () => rows.push([]);

    function addHeading(text) {
      addSpace();
      addLine(text, "heading");
    }

    // Name, value, unit and note
    function addValue({ name: valueName, value, unit = "", note = "", isExplaining, isNumber }) {
      const look = isExplaining ? "muted" : "normal";
      addRow(textCell(`${isExplaining ? "   " : ""}${valueName}`, look), isNumber ? valueCell(value, look) : textCell(value, look),
        textCell(unit, look), textCell(note, "muted"));
    }

    function addGroup({ title, values, notes }) {
      if (title !== "" && title !== "Results") addLine(title, "subheading");  // the heading above says "Results"
      values.forEach(addValue);
      for (const note of notes) addLine(note, "muted");
    }

    function addGroups(title, groups) {
      if (groups.length === 0) return;
      addHeading(title);
      groups.forEach(addGroup);
    }

    function addTable(table) {
      addHeading(table.title);
      if (content.hasValues(table)) {
        addRow(...table.headers.map((header) => textCell(header, "table_header")));
        for (const { cells, isMarked } of table.rows) {
          addRow(...cells.map(({ text, isValue, hasWarning }) =>
            (isValue ? valueCell : textCell)(text, hasWarning ? "warning" : isMarked ? "marked" : "normal")));
        }
      } else {
        addLine("No values.", "muted");
      }
      for (const note of table.notes) addLine(note, "muted");
    }

    function addMessage(message) {
      const look = content.needsAttention(message) ? "warning" : "normal";
      const kind = KINDS[message.mark];
      // The text last, because it runs over the empty cells on its right
      addRow(textCell(message.name === "" ? kind : `${kind}: ${message.name}`, look), textCell(message.text, look));
    }

    return { addRow, addLine, addSpace, addHeading, addGroup, addGroups, addTable, addMessage, sheet: () => ({ name, rows, columnWidths }) };
  }

  // In the summary the number and the unit of each ship have a column of their own.
  function addMainResults(writer, { title, headers, rows }) {
    writer.addHeading(title);
    writer.addRow(...[headers[0], headers[1], ...headers.slice(2).flatMap((ship) => [ship, "Unit"])].map((text) => textCell(text, "table_header")));
    for (const { cells: [calculation, name, ...ofShips] } of rows) {
      writer.addRow(textCell(calculation.text), textCell(name.text), ...ofShips.flatMap(({ text, isValue, hasWarning }) => {
        // "0.52 m, at 45.0°": the angle belongs to this ship and stands beside the unit.
        const [first, ...rest] = text.split(", ");
        const number = isValue ? shownNumber(first) : null;
        return number ? [valueCell(number.numberText), textCell([number.unit, ...rest].join(", "))]
          : [textCell(text, hasWarning ? "warning" : "normal"), textCell("")];
      }));
    }
  }

  function summarySheet(document) {
    const writer = createSheetWriter("Summary", { 0: 24, 1: 48 });
    writer.addLine(content.shownTitle(document.settings), "title");
    writer.addLine("NavalSuite", "muted");
    // As typed: a revision 1.0 must not become the number 1.
    for (const { name, value } of content.titleBlock(document.settings)) writer.addRow(textCell(name), textCell(value));
    addMainResults(writer, content.mainResultsTable(document));
    for (const [table, textWithoutRows] of [[content.warningsTable(document), "None."],
      [content.validationTable(document), "No method gave a result."]]) {
      if (table.rows.length > 0) {
        writer.addTable(table);
      } else {
        writer.addHeading(table.title);
        writer.addLine(textWithoutRows);
      }
    }
    return writer.sheet();
  }

  function commonSheet({ name, common }) {
    const writer = createSheetWriter("Common");
    writer.addLine(`Common, ${name}`, "title");
    for (const group of common) {
      writer.addSpace();
      writer.addGroup(group);
    }
    return writer.sheet();
  }

  function calculationSheet(ship, calculation, settings) {
    const parts = settings.parts[calculation.id];
    const name = content.calculationName(calculation.id);
    const { messages, method, mainResults, changedValues, inputs, inputTables, results } = calculation;
    const isError = ({ mark }) => mark === "error";
    const writer = createSheetWriter(name);
    writer.addLine(`${name}, ${ship.name}`, "title");
    if (method) writer.addLine(method);
    messages.filter(isError).forEach(writer.addMessage);  // why there is no result, also without the checks
    if (mainResults.length > 0) writer.addGroups("Main results", [{ title: "", values: mainResults, notes: [] }]);
    const validation = content.validationTableOf(calculation);
    if (validation.rows.length > 0) writer.addTable(validation);
    if (parts.inputs) {
      writer.addGroups("Inputs", [...(changedValues ? [changedValues] : []), ...inputs]);
      inputTables.forEach(writer.addTable);
    }
    if (parts.results) writer.addGroups("Results", results);
    if (parts.checks) {
      writer.addHeading("Checks and warnings");
      const others = messages.filter((message) => !isError(message));
      others.forEach(writer.addMessage);
      if (others.length === 0) writer.addLine("None.");
    }
    content.chosenTables(calculation, settings).forEach(writer.addTable);
    return writer.sheet();
  }

  function make(document) {
    const { settings, ships } = document;
    const nameEnd = (ship) => (ships.length > 1 ? `, ${ship.name}` : "");
    const sheets = [summarySheet(document), ...ships.flatMap((ship) =>
      [commonSheet(ship), ...settings.calculations.filter((id) => ship.calculations[id])
        .map((id) => calculationSheet(ship, ship.calculations[id], settings))]
        .map((sheet) => ({ ...sheet, name: `${sheet.name}${nameEnd(ship)}` })))];
    const names = NavalWeb.excelFile.sheetNames(sheets.map(({ name }) => name));
    return sheets.map((sheet, i) => ({ ...sheet, name: names[i] }));
  }

  return { make };
})();
