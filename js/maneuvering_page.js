"use strict";
// Puts the parts of the Maneuvering page together: an edit starts a new calculation, and its result
// goes to the graph, the tables, the results and the input boxes.
globalThis.NavalWeb ??= {};

NavalWeb.createManeuveringPage = (core, store, app) => {
  const { element, button, choiceBox, setChoices, table } = NavalWeb.html;
  const { seriesColour, nearestIndex } = NavalWeb.chartScale;
  const { requestFor, calculate } = NavalWeb.maneuverCalculation;
  const { valueText } = NavalWeb.maneuverKeyResults;
  const graphs = NavalWeb.maneuveringGraphs;
  const PAGE_ID = "maneuvering";
  const CALCULATION_DELAY_MS = 200;  // after the last typed character
  const IMO_DELAY_MS = 150;          // the first result is on the screen, and the user may type on

  const models = core.maneuveringModels();
  const methods = core.resistanceMethods();
  const empiricalMethods = core.empiricalMethods();
  const validationReports = new Map(models.map((model) => [model.id, []]));

  let graphId = "path";
  let comparedIds = new Set();
  let shownShip = null;
  let chosenTimeS = null;  // null: the end of the maneuver
  let lines = [];          // the last calculation: [{ name, colour, result }]
  let calculationNumber = 0;
  let timer = 0;

  const ship = () => store.current();
  const model = () => models.find((each) => each.id === ship().modelId);
  const graph = () => graphs.graphsFor(model()).find(({ id }) => id === graphId);
  const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

  // ------------------------------------------------------------------ calculate

  function calculateSoon() {
    clearTimeout(timer);
    timer = setTimeout(calculateNow, CALCULATION_DELAY_MS);
  }

  // First the shown model, then the compared ones, then the IMO tests, which take longest.
  async function calculateNow() {
    clearTimeout(timer);
    calculationNumber += 1;
    const thisCalculation = calculationNumber;
    const isCancelled = () => thisCalculation !== calculationNumber || frame.main.hidden;
    if (frame.main.hidden) return;  // show() calculates when the page is opened again

    const used = store.valuesUsedBy(PAGE_ID);
    const water = NavalWeb.commonFields.waterInUse(used.water, core.waterAt15DegC);
    const lineOf = (each) => ({
      name: each.name, colour: seriesColour(models.indexOf(each)),
      result: calculate(core, methods, each, requestFor(each, ship(), used, water), ship().maneuvering),
    });
    const newLines = [lineOf(model())];
    for (const compared of models.filter((each) => comparedIds.has(each.id))) {
      await wait(0);
      if (isCancelled()) return;
      newLines.push(lineOf(compared));
    }
    lines = newLines;
    showResult();

    const { result } = lines[0];
    if (!result.isCalculated || result.inputs.maneuver === "free_running") return;
    const request = requestFor(model(), ship(), used, water);
    await wait(IMO_DELAY_MS);
    if (isCancelled()) return;
    result.imoCriteria = core.imoCriteria(request);
    showOutput();
    showKeyResults();
  }

  function markedTimeS() {
    const { history } = lines[0].result;
    if (!history) return 0;
    return history.timeS[nearestIndex(history.timeS, chosenTimeS ?? graphs.endTime(history))];
  }

  // The published examples of a model take about a second, so they are calculated only when the
  // user looks at them, and one at a time.
  async function calculateValidation() {
    const shown = model();
    const reports = validationReports.get(shown.id);
    while (reports.length < shown.validationReportCount) {
      showValidation();
      await wait(20);
      if (model() !== shown || frame.main.hidden || !frame.isValidationShown()) return;
      reports.push(core.maneuveringValidationReport(shown.id, reports.length));
    }
    showValidation();
  }

  // ----------------------------------------------------------------------- show

  function showResult() {
    inputs.showResult(lines[0].result);
    showOutput();
    showKeyResults();
    showTable("coefficients", graphs.coefficientsTable(lines[0], empiricalMethods));
    showMoment();
  }

  function showOutput() {
    const [{ result }, ...compared] = lines;
    const comparedWarnings = compared.flatMap((line) =>
      line.result.warnings.map((warning) => `${line.name}: ${warning.text}`));
    NavalWeb.maneuveringResults.show(frame.results, ship().name, result, comparedWarnings);
    if (result.isCalculated) {
      app.showPhoneSummary(NavalWeb.maneuveringResults.mainResults(result).map((row) =>
        element("span", {}, element("span", { class: "muted" }, `${row.name} `), valueText(row))));
    } else {
      app.showPhoneSummary(["No result, see Results"], true);
    }
  }

  const showTable = (id, { headings, rows }) => frame.tables[id].replaceChildren(table(headings, rows));
  const showKeyResults = () => showTable("key_results", graphs.keyResultsTable(lines));

  // The graph and the table with the chosen moment
  function showMoment() {
    const timeS = markedTimeS();
    const showsPath = graph().id === "path";
    pathArea.hidden = !showsPath;
    timeArea.hidden = showsPath;
    const at = lines[0].result.isCalculated ? `At ${graphs.timeText(timeS)} s` : "";
    if (showsPath) {
      const content = graphs.pathContent(lines, timeS);
      pathTimes = content.lines[0]?.times ?? [];
      pathChart.show(content);
      frame.showLegend(content.lines, at);
    } else {
      const content = graphs.timeContent(lines, graph(), timeS);
      timeChart.show(content);
      frame.showLegend(content.columns.map(({ name, colour, isDashed, markedValue }) => ({
        name, colour, isDashed,
        value: markedValue === null ? "-" : `${graph().valueText(markedValue)}${content.unit === "kn" ? " kn" : content.unit}`,
      })), at);
    }
    frame.notes.replaceChildren(...graphs.graphNotes(lines, graph()).map((note) => element("p", {}, note)),
      ...(lines[0].result.isCalculated ? [] : app.exampleButtons(model().id)));
    showTable("time_history", graphs.timeHistoryTable(lines[0], timeS, chooseTime));
  }

  function chooseTime(timeS) {
    chosenTimeS = timeS;
    showMoment();
  }

  function showValidation() {
    const { id, validations, validationReportCount } = model();
    const reports = validationReports.get(id);
    NavalWeb.validationPanel.show(frame.validation, validations, reports, validationReportCount);
    frame.setValidationMark(reports.length === 0 ? "" : NavalWeb.validationPanel.mark(reports, validationReportCount));
  }

  function showChoices() {
    modelChoice.value = model().id;
    if (!graph()) graphId = "path";  // the new model has no speed and no drift
    setChoices(graphChoice, graphs.graphsFor(model()), graphId);
    compareChoice.replaceChildren(...models.filter((each) => each !== model()).map((each) =>
      button(each.name, () => toggleComparedModel(each.id), {
        "aria-pressed": String(comparedIds.has(each.id)), style: `--curve: ${seriesColour(models.indexOf(each))}`,
      })));
  }

  function show() {
    if (shownShip !== ship()) {
      shownShip = ship();
      chosenTimeS = null;
      comparedIds = new Set();
      inputs.forgetValues();
    }
    comparedIds.delete(model().id);
    showChoices();
    inputs.show();
    showValidation();
    if (frame.isValidationShown()) calculateValidation();
    calculateNow();
  }

  // ---------------------------------------------------------- the user does something

  function toggleComparedModel(id) {
    if (!comparedIds.delete(id)) comparedIds.add(id);
    showChoices();
    calculateNow();
  }

  function chooseModel(id) {
    store.change((each) => { each.modelId = id; });
    chosenTimeS = null;
    show();
  }

  function chooseGraph(id) {
    graphId = id;
    showMoment();
  }

  const modelChoice = choiceBox(models.map(({ id, name, group }) => ({ id, text: name, group })), "", chooseModel);
  const graphChoice = choiceBox(graphs.graphsFor(models[0]), graphId, chooseGraph);
  const compareChoice = element("div", { class: "chips" });
  const frame = NavalWeb.createPageFrame(PAGE_ID,
    { Model: modelChoice, Graph: graphChoice, "Compare with": compareChoice },
    [{ id: "key_results", title: "Key results" }, { id: "time_history", title: "Time history" },
      { id: "coefficients", title: "Coefficients" }]);
  frame.onValidationShown(calculateValidation);
  const inputs = NavalWeb.createManeuveringInputs(frame.inputs, core, store, model, calculateSoon);

  const pathArea = frame.addChartArea();
  const timeArea = frame.addChartArea();
  let pathTimes = [];
  const pathChart = NavalWeb.createPathChart(pathArea, (index) => chooseTime(pathTimes[index]));
  const timeChart = NavalWeb.createChart(timeArea, chooseTime);

  return { id: PAGE_ID, title: "Maneuvering", main: frame.main, show, exampleForNewShip: () => model().id };
};
