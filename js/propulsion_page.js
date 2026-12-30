"use strict";
// Puts the parts of the Propulsion page together: an edit starts a new calculation, and its result
// goes to the graph, the propeller list, the results and the input boxes.
globalThis.NavalWeb ??= {};

NavalWeb.createPropulsionPage = (core, store, app) => {
  const { element, choiceBox, table } = NavalWeb.html;
  const { seriesColour } = NavalWeb.chartScale;
  const { fixed, power, speed: speedText } = NavalWeb.numberText;
  const { curveSpeeds, tableSpeeds, shownName } = NavalWeb.shipFields;
  const { SERIES, requestFor, withFailureText, pointAtSpeed, pickedPropeller } = NavalWeb.propulsionCalculation;
  const { GRAPHS, contentOf } = NavalWeb.propulsionGraphs;
  const PAGE_ID = "propulsion";
  const CALCULATION_DELAY_MS = 200;  // after the last typed character
  const SHOWN_NOTES = 4;

  const methods = core.resistanceMethods();
  const { choices } = core.propulsionDefinitions();
  const modules = core.propulsionModules();
  const calculation = NavalWeb.createRememberedCalculation(core, "calculatePropulsion");  // takes a second or more

  let graphId = "open_water";
  let shownFor = null;       // the ship and series of the results on the screen
  let chosenSpeed = null;    // null: the speed of the ship
  let lines = [];            // the last calculation: [{ name, colour, result }]
  let isReady = false;       // the lines have the results of the present inputs
  let moduleId = SERIES[0].id;
  let timer = 0;

  const ship = () => store.current();
  const inputs = () => ship().propulsion;
  const series = () => SERIES.find(({ id }) => id === inputs().seriesId);
  const values = () => store.valuesUsedBy(PAGE_ID).values;
  const markedSpeed = () => chosenSpeed ?? lines[0].result.designSpeedKnots;
  const graph = () => GRAPHS.find(({ id }) => id === graphId);

  // ------------------------------------------------------------------ calculate

  function calculateSoon() {
    isReady = false;
    clearTimeout(timer);
    calculation.stop();  // its inputs are out of date
    timer = setTimeout(calculateNow, CALCULATION_DELAY_MS);
  }

  // The open ship with the chosen series is the first line. Then the compared ships or series.
  function linesToCalculate() {
    const speeds = curveSpeeds(values());
    const lineOf = (name, colour, seriesId, eachShip) => {
      const used = store.valuesUsedBy(PAGE_ID, eachShip);
      const water = NavalWeb.commonFields.waterInUse(used.water, core.waterAt15DegC);
      return { name, colour, request: requestFor(seriesId, eachShip, used, water, speeds) };
    };
    const comparedShips = compare.comparedShips();
    if (comparedShips.length > 0) {
      return [ship(), ...comparedShips].map((each, i) => lineOf(shownName(each), seriesColour(i), series().id, each));
    }
    const comparedIds = compare.comparedMethodIds();
    return [series(), ...SERIES.filter(({ id }) => comparedIds.includes(id))].map(({ id, name, colourIndex }) =>
      lineOf(name, seriesColour(colourIndex), id, ship()));
  }

  async function calculateNow() {
    isReady = false;
    clearTimeout(timer);
    calculation.stop();
    if (frame.main.hidden) return;  // show() calculates when the page is opened again
    frame.showProgress(true);
    const newLines = [];
    for (const { name, colour, request } of linesToCalculate()) {
      const result = await calculation.calculate(request);
      if (result === null) return;  // a newer calculation has started, or the page was left
      newLines.push({ name, colour, result: withFailureText(result, methods) });
    }
    frame.showProgress(false);
    lines = newLines;
    if (chosenSpeed !== null && !pointAtSpeed(lines[0].result, chosenSpeed)) chosenSpeed = null;
    inputPanel.showResult(lines[0].result);
    showPropellers();
    showSpeed();
    isReady = true;
  }

  // ----------------------------------------------------------------------- show

  function showSpeed() {
    showGraph();
    showResults();
  }

  function showGraph() {
    if (lines.length === 0) {
      chart.show({ xs: [], columns: [], emptyText: "Calculating…" });
      frame.showLegend([], "");
      frame.notes.replaceChildren();
      frame.tables.graph_values.replaceChildren();
      return;
    }
    const content = contentOf(lines, graphId,
      { curve: curveSpeeds(values()), table: tableSpeeds(values()), marked: markedSpeed() }, { chooseSpeed, chooseDiameter });
    chart.show(content.chart);
    frame.showLegend(content.chart.columns.map(({ name, colour, text, markedValue }) =>
      ({ name, colour, value: markedValue === null ? "-" : `${text(markedValue)} ${content.chart.unit}`.trim() })), content.at);
    if (lines[0].result.failure) frame.notes.replaceChildren(...app.exampleButtons(PAGE_ID));
    else showNotes(content.notes);
    frame.tables.graph_values.replaceChildren(...(content.table.rows.length === 0 ? []
      : [table(content.table.headings, content.table.rows)]));
  }

  function showNotes(notes) {
    const paragraphs = notes.map((note) => element("p", {}, note));
    const more = paragraphs.splice(SHOWN_NOTES);
    frame.notes.replaceChildren(...paragraphs, ...(more.length === 0 ? [] : [
      element("details", {}, element("summary", {}, `${more.length} more messages`), ...more)]));
  }

  const showPropellers = () => propellerTable.show(lines.length === 0 ? null : {
    result: lines[0].result, isEnteredByHand: inputs().isEnteredByHand, hasFreeBladeCount: series().id === "wageningen_b",
  });

  // For example "Keller". Gawn-Burrill has its own limits.
  function cavitationMethod() {
    const { blade_area_method: method, cavitation_criterion: criterion } = inputs().choices;
    const key = series().id === "gawn_burrill" ? "gawn_burrill_criterion"
      : (method === "keller" ? "blade_area_method" : "cavitation_criterion");
    const { text } = choices.find((choice) => choice.key === key).options.find(({ id }) => id === inputs().choices[key]);
    return key === "cavitation_criterion" && criterion.startsWith("burrill") ? `${text}. Not validated` : text;
  }

  function showResults() {
    if (lines.length === 0) {
      frame.results.replaceChildren(element("p", { class: "muted" }, "Calculating…"));
      app.showPhoneSummary([element("span", { class: "muted" }, "Calculating…")]);
      return;
    }
    const [{ result }, ...compared] = lines;
    const point = pointAtSpeed(result, markedSpeed());
    NavalWeb.propulsionResults.show(frame.results, {
      shipName: ship().name, result, point, speed: markedSpeed(), cavitationMethod: cavitationMethod(),
      findsRange: inputs().choices.fuel_find === "range",
      comparedWarnings: compared.flatMap((line) => line.result.warnings.map(({ text }) => `${line.name}: ${text}`)),
      backToDesignSpeed: () => chooseSpeed(result.designSpeedKnots),
    });
    if (point?.isCalculated) {
      app.showPhoneSummary([
        element("span", {}, `${power(point.power.neededRatedPowerW / 1000)} kW`),
        element("span", {}, `${fixed(point.power.propellerSpeedRpm, 1)} rpm`),
        element("span", { class: "muted" }, `at ${speedText(markedSpeed())} kn`)]);
    } else {
      app.showPhoneSummary(["No result, see Results"], true);
    }
  }

  // The published examples of every calculation that this page uses. The tab Notes has the same list and shows
  // the same calculation.
  function showValidation() {
    if (app.isForFiles) return;
    const module = modules.find(({ id }) => id === moduleId);
    module.reports ??= Array.from({ length: module.validationReportCount },
      (_, i) => core.propulsionValidationReport(moduleId, i));
    NavalWeb.validationPanel.show(validationContent, module.validations, module.reports);
    const mark = NavalWeb.validationPanel.mark(module.reports);
    frame.setValidationMark(mark === "✓" && !module.isValidated ? "!" : mark);
    moduleChoice.value = moduleId;
    frame.setModuleNotes(modules.map(({ id, validations }, i) =>
      ({ id, text: moduleChoice.options[i].text, module: validations[0].id })), moduleId);
  }

  function showChoices() {
    seriesChoice.value = series().id;
    graphChoice.value = graphId;
    compare.show();
  }

  function show() {
    if (shownFor?.ship !== ship() || shownFor.seriesId !== series().id) {
      // Results of another ship or series must not be seen beside the new choice.
      shownFor = { ship: ship(), seriesId: series().id };
      chosenSpeed = null;
      lines = [];
      moduleId = series().id;
      inputPanel.forgetResult();
    }
    leaveGraphOfOnePropeller();
    showChoices();
    inputPanel.show();
    showPropellers();
    showSpeed();
    showValidation();
    calculateNow();
  }

  // ---------------------------------------------------------- the user does something

  function chooseSeries(id) {
    store.change((each) => { each.propulsion.seriesId = id; });
    show();
  }

  function leaveGraphOfOnePropeller() {
    if (graph().isOfOnePropeller && compare.comparesAnything()) graphId = "required_power";
  }

  function compareOthers() {
    leaveGraphOfOnePropeller();
    graphChoice.value = graphId;
    calculateNow();
  }

  function chooseGraph(id) {
    graphId = id;
    if (!graph().isOfOnePropeller || !compare.comparesAnything()) {
      showGraph();
      return;
    }
    compare.clear();
    calculateNow();
  }

  function chooseSpeed(speedKnots) {
    const { designSpeedKnots } = lines[0].result;
    chosenSpeed = designSpeedKnots !== null && Math.abs(speedKnots - designSpeedKnots) < 1e-6 ? null : speedKnots;
    showSpeed();
  }

  function changePropeller(change) {
    store.change((each) => change(each.propulsion));
    inputPanel.show();
    calculateNow();
  }

  const usePropeller = (propeller) => changePropeller((each) => {
    each.isEnteredByHand = false;
    each.picked[each.seriesId] = propeller;
  });

  const backToBest = () => changePropeller((each) => {
    each.isEnteredByHand = false;
    delete each.picked[each.seriesId];
  });

  function chooseDiameter(diameterM) {
    if (inputs().isEnteredByHand) changePropeller((each) => { each.numbers.diameter_m = diameterM; });
    else usePropeller({ ...pickedPropeller(lines[0].result.chosen), diameterM });
  }

  function chooseModule(id) {
    moduleId = id;
    showValidation();
  }

  const seriesChoice = choiceBox(SERIES.map(({ id, name, group }) => ({ id, text: name, group })), "", chooseSeries);
  const graphChoice = choiceBox(GRAPHS, graphId, chooseGraph);
  const compare = NavalWeb.createCompareList(PAGE_ID, store, compareOthers, {
    title: "Series", plural: "series",
    others: () => SERIES.filter((each) => each !== series()).map(({ id, name, colourIndex }) =>
      ({ id, name, colour: seriesColour(colourIndex) })),
  });
  const frame = NavalWeb.createPageFrame(PAGE_ID,
    { "Propeller series": seriesChoice, "Compare with": compare.node, Graph: graphChoice },
    [{ id: "propellers", title: "Suitable propellers" }, { id: "graph_values", title: "Graph values" }]);
  const chart = NavalWeb.createChart(frame.addChartArea());
  const inputPanel = NavalWeb.createPropulsionInputs(frame.inputs, core, store, calculateSoon);
  const propellerTable = NavalWeb.createPropellerTable(frame.tables.propellers, { usePropeller, backToBest });

  const moduleChoice = choiceBox(modules.map(({ id, name, isValidated }) =>
    ({ id, text: `${name} ${isValidated ? "✓" : "!"}` })), moduleId, chooseModule);
  frame.onModuleNotesChosen(chooseModule);
  const validationContent = element("div", { class: "validation-content" });
  frame.validation.append(element("label", { class: "titled" }, "Calculation", moduleChoice), validationContent);

  function methodIds() {
    const { chosen, fuel } = lines[0].result;
    if (!chosen) return [];
    const { resistance_source: resistance, interaction_source: interaction } = inputs().choices;
    return [
      ...(resistance === "own_values" ? [] : [`resistance/${resistance}`]),
      ...(interaction === "own_values" ? [] : ["propulsion/hull_interaction"]),
      ...[inputs().seriesId, "propeller_selection", "propeller_candidates", "blade_area", "power_prediction"].map((id) => `propulsion/${id}`),
      ...(fuel.result ? ["propulsion/fuel_range"] : [])];
  }

  return {
    id: PAGE_ID, title: "Propulsion", main: frame.main, show, exampleForNewShip: () => PAGE_ID,
    forFiles: {  // see calculation_reader.js
      frame, chooseGraph, methodIds, graphs: () => GRAPHS, graphId: () => graphId, graphTableIds: ["graph_values"],
      drawing: chart.drawingFor,
      isReady: () => isReady,
      ownView: () => ({ propellerList: propellerTable.view() }),
      showOwnView: ({ propellerList }) => propellerTable.showView(propellerList),
    },
  };
};
