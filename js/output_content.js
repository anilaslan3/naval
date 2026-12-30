"use strict";
// What a file of the Output page contains. The PDF and the Excel file are written from the same content.
//
// document: { settings, ships: [{ name, common: [group], calculations: { <id>: calculation } }] }
// settings: what the user chose on the page
//   { format: "pdf" or "excel", title, project, preparedBy, revision, date,
//     calculations: [id], parts: { <id>: { inputs, results, checks } },   each true or false
//     graphs, tables }                                                    "open_one", "all" or "none"
// calculation: everything that one page has about one ship
//   { id, method, methods: [{ id, method, status, reason }],              the methods that gave the result
//     mainResults: [value], changedValues: group or null,                 on this page other than in Common
//     inputs: [group], inputTables: [table], results: [group], graphs: [graph], tables: [table],
//     messages: [message], hasAllHeadings }                               Seakeeping: the slow part too
// group: { title, values: [value], notes: [text] }
// value: { name, value, unit, note, isExplaining,                         explains the value above it
//          isNumber }                                                     otherwise a text, also "2027"
// table: { title, headers, rows: [{ cells: [{ text, isValue, hasWarning }], isMarked }], notes, isOpen,
//          onPage: { rows, notes },                                       when the page shows only a part
//          textColumns: [index] }                                         sentences
// graph: { title, picture, reason, notes, isOpen }                        reason: why it has no curves
// message: { mark: "ok", "information", "warning" or "error", name, text }
globalThis.NavalWeb ??= {};

NavalWeb.outputContent = (() => {
  const { withUnit } = NavalWeb.outputValueText;

  const CALCULATIONS = [  // in the order of the pages and of the file
    { id: "hydrostatics", name: "Hydrostatics" }, { id: "loading_conditions", name: "Loading conditions" },
    { id: "stability", name: "Stability" }, { id: "resistance", name: "Resistance" }, { id: "propulsion", name: "Propulsion" },
    { id: "shaft", name: "Shaft" }, { id: "maneuvering", name: "Maneuvering" }, { id: "rudder", name: "Rudder" },
    { id: "seakeeping", name: "Seakeeping" }];
  const calculationName = (id) => CALCULATIONS.find((each) => each.id === id).name;

  const USUAL_TITLE = "Calculation results";
  const shownTitle = ({ title }) => title.trim() || USUAL_TITLE;
  const needsAttention = ({ mark }) => mark === "warning" || mark === "error";
  const fullText = ({ name, text }) => (name === "" ? text : `${name}: ${text}`);
  const hasValues = ({ rows }) => rows.some(({ cells }) => cells.slice(1).some(({ text }) => text !== ""));
  const plainRow = (texts) => ({ cells: texts.map((text) => ({ text })) });
  const calculationsOf = ({ settings, ships }, id) => ships.map((ship) => ship.calculations[id]);

  // The project, the person, the revision and the date, without the empty ones
  const titleBlock = ({ project, preparedBy, revision, date }) =>
    [["Project", project], ["Prepared by", preparedBy], ["Revision", revision], ["Date", date]]
      .map(([name, text]) => ({ name, value: text.trim() })).filter(({ value }) => value !== "");

  // ------------------------------------------------------------------- main results

  // "Largest GZ, at 45.2°": the angle belongs to one ship, so only the first part names the row.
  const rowName = ({ name }) => name.split(",")[0];
  const restOfName = ({ name }) => name.split(",").slice(1).join(",").trim();
  const findValue = (calculation, name) => calculation?.mainResults.find((value) => rowName(value) === name);

  function mainResultCell(calculation, name, isRestOfAll) {
    const value = findValue(calculation, name);
    if (!value) {
      const hasOthers = calculation?.mainResults.length > 0;
      return { text: hasOthers ? "-" : "No result", hasWarning: !hasOthers };
    }
    const rest = isRestOfAll ? "" : restOfName(value);
    return { text: withUnit(value) + (rest && `, ${rest}`), isValue: Boolean(value.isNumber) };
  }

  // The main results of every calculation, with one column for each ship
  function mainResultsTable(document) {
    const rowsOf = (id) => {
      const calculations = calculationsOf(document, id);
      const names = [...new Set(calculations.flatMap((each) => each?.mainResults.map(rowName) ?? []))];
      if (names.length === 0) {  // no ship has a result, and the file says so
        return [{ cells: [{ text: calculationName(id) }, { text: "-" }, ...calculations.map(() => ({ text: "No result", hasWarning: true }))] }];
      }
      return names.map((name) => {
        const rests = calculations.map((each) => findValue(each, name)).filter(Boolean).map(restOfName);
        const isRestOfAll = rests.every((rest) => rest === rests[0]);
        const shownName = isRestOfAll && rests[0] ? `${name}, ${rests[0]}` : name;
        return { cells: [{ text: calculationName(id) }, { text: shownName },
          ...calculations.map((each) => mainResultCell(each, name, isRestOfAll))] };
      });
    };
    return {
      title: "Main results", headers: ["Calculation", "Result", ...document.ships.map(({ name }) => name)],
      rows: document.settings.calculations.flatMap(rowsOf), notes: [],
    };
  }

  // --------------------------------------------------------- warnings and validation

  function warningsTable(document) {
    const hasShips = document.ships.length > 1;
    const rows = document.settings.calculations.flatMap((id) => document.ships.flatMap((ship) =>
      (ship.calculations[id]?.messages ?? []).filter(needsAttention).map((message) => {
        const row = plainRow([calculationName(id), ...(hasShips ? [ship.name] : [])]);
        row.cells.push({ text: fullText(message), hasWarning: true });
        return row;
      })));
    const headers = ["Calculation", ...(hasShips ? ["Ship"] : []), "Warning"];
    return { title: "Warnings", headers, rows, notes: [], textColumns: [headers.length - 1] };
  }

  function validationRow({ method, status, reason }, firstTexts) {
    const row = plainRow([...firstTexts, method, status, reason]);
    row.cells.at(-2).hasWarning = status !== "validated";
    return row;
  }

  // The status of every method that was used, from the calculation core
  const validationTable = (document) => ({
    title: "Validation", headers: ["Calculation", "Method", "Status", "Reason"], notes: [], textColumns: [3],
    rows: document.settings.calculations.flatMap((id) => {
      const methods = new Map(calculationsOf(document, id).flatMap((each) => each?.methods ?? []).map((method) => [method.id, method]));
      return [...methods.values()].map((method) => validationRow(method, [calculationName(id)]));
    }),
  });
  const validationTableOf = ({ methods }) => ({
    title: "Validation", headers: ["Method", "Status", "Reason"], notes: [], textColumns: [2],
    rows: methods.map((method) => validationRow(method, [])),
  });

  // -------------------------------------------------------------- graphs and tables

  const isChosen = (amount, { isOpen }) => amount === "all" || (amount === "open_one" && isOpen);
  const chosenGraphs = ({ graphs }, settings) => graphs.filter((graph) => isChosen(settings.graphs, graph));

  // Excel always gets whole tables. The PDF gets the rows that the page shows, unless all are wanted.
  const chosenTables = ({ tables }, settings) => tables.filter((table) => isChosen(settings.tables, table)).map((table) => {
    const { onPage, rows } = table;
    if (!onPage || settings.format === "excel" || settings.tables === "all") return table;
    return { ...table, rows: onPage.rows,
      notes: [`${onPage.rows.length} of ${rows.length} rows, as on the page. For all rows choose Tables: All, or Excel.`, ...onPage.notes] };
  });

  return {
    CALCULATIONS, USUAL_TITLE, calculationName, shownTitle, needsAttention, fullText, hasValues, titleBlock,
    mainResultsTable, warningsTable, validationTable, validationTableOf, chosenGraphs, chosenTables,
  };
})();
