"use strict";
// Puts the parts of the Maneuvering page together: an edit starts a new calculation, and its result
// goes to the graph, the tables, the results and the input boxes.
globalThis.NavalWeb ??= {};

NavalWeb.createManeuveringPage = (core, store, app) => {
  const { element, choiceBox, setChoices, table } = NavalWeb.html;
  const { seriesColour, nearestIndex } = NavalWeb.chartScale;
  const { needsPropulsion, requestFor, calculate } = NavalWeb.maneuverCalculation;
  const { valueText } = NavalWeb.maneuverKeyResults;
  const graphs = NavalWeb.maneuveringGraphs;
  const { shownName } = NavalWeb.shipFields;
  const PAGE_ID = "maneuvering";
  const CALCULATION_DELAY_MS = 200;  // after the last typed character
  const IMO_DELAY_MS = 150;          // the first result is on the screen, and the user may type on

  const { propulsionLink } = app;
  const models = core.maneuveringModels();
  const mmgModel = models.find(({ id }) => id === "mmg");
  const methods = core.resistanceMethods();
  const empiricalMethods = core.empiricalMethods();
  const validationReports = new Map(models.map((model) => [model.id, []]));

  let graphId = "path";
  let shownFor = null;     // the ship and model of the results on the screen
  let chosenTimeS = null;  // null: the end of the maneuver
  let lines = [];          // the last calculation: [{ name, colour, result }]. Empty: not ready yet
  let calculationNumber = 0;
  let isReady = false;     // the lines have all results of the present inputs
  let timer = 0;

  const ship = () => store.current();
  const model = () => models.find((each) => each.id === ship().modelId);
  const graph = () => graphs.graphsFor(model()).find(({ id }) => id === graphId);
  const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

  // ------------------------------------------------------------------ calculate

  function calculateSoon() {
    isReady = false;
    clearTimeout(timer);
    timer = setTimeout(calculateNow, CALCULATION_DELAY_MS);
  }

  // The open ship with the chosen model is the first line. Then the compared ships or models.
  function linesToCalculate() {
    const lineOf = (name, colour, eachModel, eachShip) => {
      const used = store.valuesUsedBy(PAGE_ID, eachShip);
      const water = NavalWeb.commonFields.waterInUse(used.water, core.waterAt15DegC);
      return {
        name, colour, model: eachModel, ship: eachShip,
        needsPropulsion: needsPropulsion(eachModel, mmgModel, eachShip, used),
        requestWith: (linked) => requestFor(eachModel, eachShip, used, water, linked, ship().maneuvering),
      };
    };
    const comparedShips = compare.comparedShips();
    if (comparedShips.length > 0) {
      return [ship(), ...comparedShips].map((each, i) => lineOf(shownName(each), seriesColour(i), model(), each));
    }
    const comparedIds = compare.comparedMethodIds();
    return [model(), ...models.filter(({ id }) => comparedIds.includes(id))].map((each) =>
      lineOf(each.name, seriesColour(models.indexOf(each)), each, ship()));
  }

  // The propeller of the Propulsion page, when something on the page needs it. Then the shown model, the
  // compared models or ships, and the IMO tests, which take longest.
  async function calculateNow() {
    clearTimeout(timer);
    calculationNumber += 1;
    isReady = false;
    const thisCalculation = calculationNumber;
    const isCancelled = () => thisCalculation !== calculationNumber || frame.main.hidden;
    if (frame.main.hidden) return;  // show() calculates when the page is opened again

    const asked = linesToCalculate();
    const linkedOf = new Map();  // ship -> the result of its Propulsion page
    for (const each of asked.filter((line) => line.needsPropulsion)) {
      if (propulsionLink.resultOf(each.ship) === null) frame.showProgress(true);
      const linked = await propulsionLink.calculate(each.ship);
      if (isCancelled() || linked === null) return;
      linkedOf.set(each.ship, linked);
    }
    frame.showProgress(false);

    const requestOf = (each) => each.requestWith(linkedOf.get(each.ship) ?? null);
    const newLines = [];
    for (const each of asked) {
      if (newLines.length > 0) await wait(0);
      if (isCancelled()) return;
      const result = calculate(core, methods, each.model, requestOf(each), ship().maneuvering);
      newLines.push({ name: each.name, colour: each.colour, result });
    }
    lines = newLines;
    inputs.showResult(lines[0].result);
    showResults();

    const { result } = lines[0];
    if (!result.isCalculated || result.inputs.maneuver === "free_running") {
      isReady = true;
      return;
    }
    const request = requestOf(asked[0]);
    await wait(IMO_DELAY_MS);
    if (isCancelled()) return;
    result.imoCriteria = core.imoCriteria(request);
    showOutput();
    showKeyResults();
    isReady = true;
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

  function showResults() {
    showOutput();
    showKeyResults();
    showTable("coefficients", lines.length === 0 ? null : graphs.coefficientsTable(lines, empiricalMethods));
    showMoment();
  }

  function showOutput() {
    if (lines.length === 0) {
      frame.results.replaceChildren(element("p", { class: "muted" }, "Calculating…"));
      app.showPhoneSummary([element("span", { class: "muted" }, "Calculating…")]);
      return;
    }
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

  // content: { headings, rows }, or null as long as there is no result
  const showTable = (id, content) =>
    frame.tables[id].replaceChildren(...(content ? [table(content.headings, content.rows)] : []));
  const showKeyResults = () => showTable("key_results", lines.length === 0 ? null : graphs.keyResultsTable(lines));

  // The graph and the table with the chosen moment
  function showMoment() {
    const showsPath = graph().id === "path";
    pathArea.hidden = !showsPath;
    timeArea.hidden = showsPath;
    if (lines.length === 0) {
      const emptyText = "Calculating…";
      pathChart.show({ lines: [], emptyText });
      timeChart.show({ xs: [], columns: [], emptyText });
      frame.showLegend([], "");
      frame.notes.replaceChildren();
      showTable("time_history", null);
      return;
    }
    const timeS = markedTimeS();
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
    compare.show();
  }

  function show() {
    if (shownFor?.ship !== ship() || shownFor.model !== model()) {
      // Results of another ship or model must not be seen beside the new choice.
      shownFor = { ship: ship(), model: model() };
      chosenTimeS = null;
      lines = [];
      inputs.forgetResult();
    }
    showChoices();
    inputs.show();
    showResults();
    showValidation();
    if (frame.isValidationShown()) calculateValidation();
    frame.setModuleNotes([
      { id: "model", module: model().id === "mmg" ? "maneuvering/mmg" : "maneuvering/nomoto", text: model().name },
      { module: "maneuvering/maneuvers", text: "Maneuvers and IMO limits" },
      { module: "maneuvering/empirical", text: "Empirical coefficients" }]);
    calculateNow();
  }

  // ---------------------------------------------------------- the user does something

  function chooseModel(id) {
    store.change((each) => { each.modelId = id; });
    show();
  }

  function chooseGraph(id) {
    graphId = id;
    showMoment();
  }

  const modelChoice = choiceBox(models.map(({ id, name, group }) => ({ id, text: name, group })), "", chooseModel);
  const graphChoice = choiceBox(graphs.graphsFor(models[0]), graphId, chooseGraph);
  const compare = NavalWeb.createCompareList(PAGE_ID, store, calculateNow, {
    title: "Models", plural: "models",
    others: () => models.filter((each) => each !== model()).map((each) =>
      ({ id: each.id, name: each.name, colour: seriesColour(models.indexOf(each)) })),
  });
  const frame = NavalWeb.createPageFrame(PAGE_ID,
    { Model: modelChoice, "Compare with": compare.node, Graph: graphChoice },
    [{ id: "key_results", title: "Key results" }, { id: "time_history", title: "Time history" },
      { id: "coefficients", title: "Coefficients" }]);
  frame.onValidationShown(calculateValidation);
  const inputs = NavalWeb.createManeuveringInputs(frame.inputs, core, store, propulsionLink, model, calculateSoon);

  const pathArea = frame.addChartArea();
  const timeArea = frame.addChartArea();
  let pathTimes = [];
  const pathChart = NavalWeb.createPathChart(pathArea, (index) => chooseTime(pathTimes[index]));
  const timeChart = NavalWeb.createChart(timeArea, chooseTime);

  function methodIds() {
    const [{ result }] = lines;
    if (!result.isCalculated) return [];
    return [model().id === "mmg" ? "maneuvering/mmg" : "maneuvering/nomoto",
      ...(result.usesEmpiricalMethods ? ["maneuvering/empirical"] : []), "maneuvering/maneuvers"];
  }

  return {
    id: PAGE_ID, title: "Maneuvering", main: frame.main, show, exampleForNewShip: () => model().id,
    forFiles: {  // see calculation_reader.js
      frame, chooseGraph, methodIds, graphs: () => graphs.graphsFor(model()), graphId: () => graphId, graphTableIds: [],
      drawing: (width) => (graph().id === "path" ? pathChart : timeChart).drawingFor(width),
      isReady: () => isReady,
      ownView: () => ({}),
      showOwnView: () => {},
    },
  };
};
