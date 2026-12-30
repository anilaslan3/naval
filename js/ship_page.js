"use strict";
// What the pages have in common that show one ship and compare it with other ships: an edit starts a new
// calculation, and its results go to the graph, the tables, the results and the input boxes.
globalThis.NavalWeb ??= {};

// settings: { id, title, exampleId, graphs: [{ id, text }], choices: { <title>: element }, tableParts,
//             charts: { <kind>: function(container) },    besides "curves", which is chart.js
//             comparesShips,                              false: no list of the other ships
//             graphTableIds,                              the tables that change with the graph
//             notes: [{ module, text }] }                 see notes_panel.js
// makeParts({ frame, calculateSoon, calculateNow, redraw, chooseGraph, showResult }) gives what is special.
// showResult(result) shows a first result of the open ship while calculate() still works.
//   inputs            show(), showResult(result or null), forgetResult()
//   calculate(ship, openShip)   a promise of the result { failure, warnings, ... }, or of null after stop()
//   stop()                      optional: ends the running calculations
//   viewChanged(lines, graphId) optional: there are new results, or the user looks at another graph or table. A
//                               page can start a calculation here that only this view needs, and then redraw()
//   startShip()                 optional: another ship is open now
//   graphOf(lines, graphId)     { kind, chart, at, notes, table: { headings, rows, note } }, or `tables`
//                               with one for each of the tableParts
//   ownTables                   optional: { <id of a table part>: element } that the page fills itself
//   showResults(container, lines)
//   summary(result)             the parts of the line below a phone's graph
//   methodIds(lines)            the methods of the core that gave the result of the open ship, for a file
//   ownView, showOwnView(own)   optional: what the user looks at besides the graph and the table, see calculation_reader.js
//   isBusy()                    optional: something is being calculated that viewChanged() started
//   validation        { validations, reportCount, report(index), isSlow, provesTheResult }    report() may give
//                               a promise. provesTheResult: see validation_panel.js
// A line is one ship: { ship, name, colour, result }. The open ship is the first one. `ship` has the values
// that the result was calculated with.
NavalWeb.createShipPage = (store, app, settings, makeParts) => {
  const { element, choiceBox, table } = NavalWeb.html;
  const { seriesColour } = NavalWeb.chartScale;
  const { id: PAGE_ID, graphs } = settings;
  const CALCULATION_DELAY_MS = 200;  // after the last typed character
  const SHOWN_NOTES = 4;

  let graphId = graphs[0].id;
  let shownShip = null;
  let lines = [];
  let calculationNumber = 0;
  let isReady = false;  // the lines have all results of the present inputs
  let timer = 0;
  const reports = [];  // the published examples that have been calculated
  let isValidating = false;

  const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

  // ------------------------------------------------------------------ calculate

  function stop() {
    clearTimeout(timer);
    calculationNumber += 1;  // the running calculation is out of date
    isReady = false;
    parts.stop?.();
  }

  function calculateSoon() {
    stop();
    timer = setTimeout(calculateNow, CALCULATION_DELAY_MS);
  }

  async function calculateNow() {
    stop();
    if (frame.main.hidden) return;  // show() calculates when the page is opened again
    const thisCalculation = calculationNumber;
    const isCancelled = () => thisCalculation !== calculationNumber || frame.main.hidden;
    frame.showProgress(true);
    const newLines = [];
    // Copies, because the user can change the ships while the page calculates. The results are of these.
    const ships = structuredClone([store.current(), ...(compare?.comparedShips() ?? [])]);
    for (const ship of ships) {
      const result = await parts.calculate(ship, ships[0]);
      if (result === null || isCancelled()) return;
      newLines.push(lineOf(ship, newLines.length, result));
    }
    frame.showProgress(false);
    showLines(newLines);
    isReady = true;
  }

  const lineOf = (ship, index, result) => ({ ship, name: NavalWeb.shipFields.shownName(ship), colour: seriesColour(index), result });
  const showResult = (result) => showLines([lineOf(store.current(), 0, result)]);

  function showLines(newLines) {
    lines = newLines;
    parts.inputs.showResult(lines[0].result);
    redraw();
    viewChanged();
  }

  function viewChanged() {
    if (lines.length > 0) parts.viewChanged?.(lines, graphId);
  }

  // ----------------------------------------------------------------------- show

  function redraw() {
    showGraph();
    if (lines.length === 0) {
      frame.results.replaceChildren(element("p", { class: "muted" }, "Calculating…"));
      app.showPhoneSummary([element("span", { class: "muted" }, "Calculating…")]);
      return;
    }
    const [{ result }] = lines;
    parts.showResults(frame.results, lines);
    if (result.failure) app.showPhoneSummary(["No result, see Results"], true);
    else app.showPhoneSummary(parts.summary(result).map((part) => element("span", {}, part)));
  }

  function showGraph() {
    const { kind = "curves", chart, at = "", notes = [], ...content } = lines.length > 0
      ? parts.graphOf(lines, graphId) : { chart: { xs: [], columns: [], emptyText: "Calculating…" } };
    for (const [id, each] of Object.entries(charts)) each.area.hidden = id !== kind;
    charts[kind].show(chart);
    const legendOf = ({ name, colour, isDashed, text, markedValue }) => ({
      name, colour, isDashed,
      value: text && (markedValue === null ? "-" : NavalWeb.numberText.withUnit(text(markedValue), chart.unit ?? "")),
    });
    frame.showLegend([...chart.columns.map(legendOf), ...(chart.areas ?? []).map(({ name, colour }) => ({ name, colour, isArea: true }))], at);
    if (lines[0]?.result.failure) frame.notes.replaceChildren(...app.exampleButtons(settings.exampleId));
    else showNotes(notes);
    const shownTables = content.tables ?? { [Object.keys(tablePlaces)[0]]: content.table };
    for (const [id, place] of Object.entries(tablePlaces)) {
      if (parts.ownTables?.[id]) continue;
      const { headings, rows = [], note } = shownTables[id] ?? {};
      place.replaceChildren(...(note ? [element("p", { class: "table-note" }, note)] : []),
        ...(rows.length === 0 ? [] : [table(headings, rows)]));
    }
  }

  function showNotes(notes) {
    const paragraphs = notes.map((note) => element("p", {}, note));
    const more = paragraphs.splice(SHOWN_NOTES);
    frame.notes.replaceChildren(...paragraphs, ...(more.length === 0 ? [] : [
      element("details", {}, element("summary", {}, `${more.length} more messages`), ...more)]));
  }

  // Published examples that take a second or more (isSlow) are calculated when the user looks at them.
  async function showValidation() {
    const { validations, reportCount, report, isSlow = false,
      provesTheResult = validations.some(({ status }) => status !== "not validated") } = parts.validation;
    const showReports = () => {
      NavalWeb.validationPanel.show(frame.validation, validations, reports, reportCount, provesTheResult);
      const mark = reports.length === 0 ? "" : NavalWeb.validationPanel.mark(reports, reportCount);
      frame.setValidationMark(!provesTheResult && mark !== "✗" ? "!" : mark);
    };
    if (app.isForFiles) return;
    showReports();
    if (isValidating) return;
    isValidating = true;
    // One after the other, so that the page stays usable
    while (reports.length < reportCount && !frame.main.hidden && (!isSlow || frame.isValidationShown())) {
      reports.push(await report(reports.length));
      showReports();
      await wait(20);
    }
    isValidating = false;
  }

  function show() {
    if (shownShip !== store.current()) {
      shownShip = store.current();
      lines = [];  // results of another ship must not be seen beside the new name
      parts.inputs.forgetResult();
      parts.startShip?.();
    }
    compare?.show();
    parts.inputs.show();
    redraw();
    showValidation();
    calculateNow();
  }

  function chooseGraph(id) {
    graphId = id;
    graphChoice.value = id;
    showGraph();
    viewChanged();
  }

  const graphChoice = choiceBox(graphs, graphId, chooseGraph);
  const compare = settings.comparesShips === false ? null : NavalWeb.createCompareList(PAGE_ID, store, calculateNow);
  const frame = NavalWeb.createPageFrame(PAGE_ID,
    { ...settings.choices, Graph: graphChoice, ...(compare && { "Compare with": compare.node }) }, settings.tableParts);
  frame.onValidationShown(showValidation);
  frame.setModuleNotes(settings.notes);
  frame.onTableShown(viewChanged);
  const tablePlaces = frame.tables ?? { table: frame.table };
  const charts = Object.fromEntries(Object.entries({ curves: NavalWeb.createChart, ...settings.charts })
    .map(([kind, create]) => {
      const area = frame.addChartArea();
      return [kind, { area, ...create(area) }];
    }));
  const parts = makeParts({ frame, calculateSoon, calculateNow, redraw, chooseGraph, showResult });
  for (const [id, table] of Object.entries(parts.ownTables ?? {})) tablePlaces[id].append(table);

  return {
    id: PAGE_ID, title: settings.title, main: frame.main, show, exampleForNewShip: () => settings.exampleId,
    forFiles: {  // see calculation_reader.js
      frame, chooseGraph, graphs: () => graphs, graphId: () => graphId, graphTableIds: settings.graphTableIds ?? [],
      drawing: (width) => Object.values(charts).find(({ area }) => !area.hidden).drawingFor(width),
      isReady: () => isReady && !parts.isBusy?.(),
      methodIds: () => parts.methodIds(lines),
      ownView: () => (shownShip === store.current() && parts.ownView?.()) || {},
      showOwnView: (own) => parts.showOwnView?.(own),
    },
  };
};
