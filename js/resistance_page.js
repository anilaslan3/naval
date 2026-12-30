"use strict";
// Puts the parts of the Resistance page together: an edit starts a new calculation, and its result
// goes to the graph, the table, the results and the messages at the input boxes.
globalThis.NavalWeb ??= {};

NavalWeb.createResistancePage = (core, store, app) => {
  const { element, choiceBox, table } = NavalWeb.html;
  const { speed: speedText, force, power } = NavalWeb.numberText;
  const { seriesColour } = NavalWeb.chartScale;
  const { curveSpeeds, tableSpeeds, shownName } = NavalWeb.shipFields;
  const { calculate, calculateCurve } = NavalWeb.resistanceCurve;
  const { graphColumns, tableColumns, valueOf, speedNotes } = NavalWeb.resistanceGraphs;
  const PAGE_ID = "resistance";
  const CALCULATION_DELAY_MS = 120;  // after the last typed character
  const SHOWN_NOTES = 4;
  const GRAPHS = [{ id: "total", text: "Total resistance" }, { id: "power", text: "Effective power" },
    { id: "components", text: "Resistance components" }];

  const methods = core.resistanceMethods();
  const validationReports = new Map();  // method id -> reports, calculated when first needed

  let graphType = "total";
  let shownShip = null;
  let chosenSpeed = null;    // null: the speed of the ship
  let lines = [];            // the last complete calculation
  let calculationNumber = 0;
  let isReady = false;       // the lines have all results of the present inputs
  let timer = 0;

  const ship = () => store.current();
  const method = () => methods.find((each) => each.id === ship().methodId);
  const values = () => store.valuesUsedBy(PAGE_ID).values;
  const shipSpeed = () => (values().ship_speed_knots > 0 ? values().ship_speed_knots : null);
  const markedSpeed = () => chosenSpeed ?? shipSpeed();
  const isSameSpeed = (a, b) => a !== null && b !== null && Math.abs(a - b) < 1e-6;

  // ------------------------------------------------------------------ calculate

  function calculateAt(eachMethod, eachShip) {
    const used = store.valuesUsedBy(PAGE_ID, eachShip);
    const water = NavalWeb.commonFields.waterInUse(used.water, core.waterAt15DegC);
    const shipValues = {
      ...used.values,
      water_density_kg_per_m3: water.densityKgPerM3,
      water_kinematic_viscosity_m2_per_s: water.kinematicViscosityM2PerS,
    };
    const inputs = { ...eachShip.methodInputs[eachMethod.id] };
    return (speedKnots) => calculate(core, eachMethod, shipValues, inputs, speedKnots);
  }

  const isCorrected = (eachMethod, eachShip) => eachShip.methodInputs[eachMethod.id].apply_blount_fox_correction === 1;
  const methodName = (eachMethod, eachShip) =>
    (isCorrected(eachMethod, eachShip) ? `${eachMethod.name} + Blount-Fox` : eachMethod.name);

  // The open ship with the chosen method is the first line. Then the compared ships or methods.
  function newLinesToCalculate() {
    const lineOf = (name, colour, eachMethod, eachShip) =>
      ({ name, colour, calculateAt: calculateAt(eachMethod, eachShip), markedResult: null, points: [] });
    const comparedShips = compare.comparedShips();
    if (comparedShips.length > 0) {
      return [ship(), ...comparedShips].map((each, i) => lineOf(
        shownName(each) + (isCorrected(method(), each) ? ` (${methodName(method(), each)})` : ""), seriesColour(i), method(), each));
    }
    const comparedIds = compare.comparedMethodIds();
    return [method(), ...methods.filter(({ id }) => comparedIds.includes(id))].map((each) =>
      lineOf(methodName(each, ship()), seriesColour(methods.indexOf(each)), each, ship()));
  }

  function calculateSoon() {
    isReady = false;
    clearTimeout(timer);
    timer = setTimeout(calculateNow, CALCULATION_DELAY_MS);
  }

  // First the result at the marked speed, which is one calculation, then the curves.
  async function calculateNow() {
    clearTimeout(timer);
    calculationNumber += 1;
    isReady = false;
    const thisCalculation = calculationNumber;
    const isCancelled = () => thisCalculation !== calculationNumber || frame.main.hidden;
    if (frame.main.hidden) return;  // show() calculates when the page is opened again

    const { lowest_speed_knots: lowest, highest_speed_knots: highest } = values();
    if (chosenSpeed !== null && !(chosenSpeed >= lowest && chosenSpeed <= highest)) chosenSpeed = null;

    const speeds = curveSpeeds(values());
    const newLines = newLinesToCalculate();
    for (const line of newLines) {
      if (markedSpeed() !== null) line.markedResult = line.calculateAt(markedSpeed());
    }
    showResults(newLines);
    showInputMessages(newLines[0]);

    for (const line of newLines) {
      const points = await calculateCurve(line.calculateAt, speeds, isCancelled);
      if (points === null) return;  // a newer calculation has started
      line.points = points;
    }
    lines = newLines;
    showGraphAndTable();
    isReady = true;
  }

  function chooseSpeed(speedKnots) {
    chosenSpeed = isSameSpeed(speedKnots, shipSpeed()) ? null : speedKnots;
    for (const line of lines) {
      const point = line.points.find((each) => isSameSpeed(each.speedKnots, markedSpeed()));
      line.markedResult = point?.result ?? (markedSpeed() === null ? null : line.calculateAt(markedSpeed()));
    }
    showResults(lines);
    showGraphAndTable();
  }

  // ----------------------------------------------------------------------- show

  function showInputMessages(line) {
    if (shipSpeed() === null) inputs.showMessages(null);
    else inputs.showMessages(chosenSpeed === null ? line.markedResult : line.calculateAt(shipSpeed()));
  }

  function showResults(shownLines) {
    const [line, ...compared] = shownLines;
    NavalWeb.resistanceResults.show(frame.results, {
      shipName: ship().name,
      methodName: methodName(method(), ship()),
      speed: markedSpeed(),
      shipSpeed: shipSpeed(),
      result: line.markedResult,
      comparedWarnings: compared.flatMap((each) =>
        (each.markedResult?.warnings ?? []).map((warning) => `${each.name}: ${warning.text}`)),
      backToShipSpeed: () => chooseSpeed(shipSpeed()),
    });
    const { markedResult } = line;
    if (markedResult?.isCalculated) {
      app.showPhoneSummary([
        element("span", {}, `${force(markedResult.totalResistanceN / 1000)} kN`),
        element("span", {}, `${power(markedResult.effectivePowerW / 1000)} kW`),
        element("span", { class: "muted" }, `at ${speedText(markedSpeed())} kn`)]);
    } else {
      app.showPhoneSummary(["No result, see Results"], true);
    }
  }

  function showGraphAndTable() {
    const speeds = lines[0].points.map((point) => point.speedKnots);
    const columns = graphColumns(lines, graphType).map((column) => ({
      ...column,
      values: column.line.points.map((point) => valueOf(column, point.result)),
      markedValue: valueOf(column, column.line.markedResult),
    }));
    const notes = speedNotes(lines);
    const hasAnyResult = columns.some((column) => column.values.some((value) => value !== null));
    chart.show({
      xs: speeds, xLabel: "Speed, kn", markedX: markedSpeed(), columns, unit: columns[0]?.unit ?? "",
      emptyText: speeds.length === 0 ? "Enter a speed range and a step." : notes.join("\n"),
    });
    frame.showLegend(columns.map((column) => ({
      name: column.name, colour: column.colour,
      value: column.markedValue === null ? "-" : `${column.text(column.markedValue)} ${column.unit}`,
    })), markedSpeed() === null ? "" : `At ${speedText(markedSpeed())} kn`);
    if (hasAnyResult) showSpeedNotes(notes);
    else frame.notes.replaceChildren(...app.exampleButtons(method().id));
    showTable();
  }

  function showSpeedNotes(notes) {
    const paragraphs = notes.map((note) => element("p", {}, note));
    const more = paragraphs.splice(SHOWN_NOTES);
    frame.notes.replaceChildren(...paragraphs, ...(more.length === 0 ? [] : [
      element("details", {}, element("summary", {}, `${more.length} more messages`), ...more)]));
  }

  function showTable() {
    const columns = tableColumns(lines, graphType);
    const cell = (column, speedKnots) => {
      const result = column.line.points.find((each) => isSameSpeed(each.speedKnots, speedKnots))?.result;
      const value = valueOf(column, result);
      const warnings = (result?.warnings ?? []).map((each) => each.text);
      return {
        text: value === null ? "-" : column.text(value), hasWarning: warnings.length > 0,
        note: [result?.failureReason, ...warnings].filter(Boolean).join("\n"),
      };
    };
    const rows = tableSpeeds(values()).map((speedKnots) => ({
      name: speedText(speedKnots), isMarked: isSameSpeed(speedKnots, markedSpeed()),
      chooseText: `Show the results at ${speedText(speedKnots)} knots`, onChoose: () => chooseSpeed(speedKnots),
      cells: columns.map((column) => cell(column, speedKnots)),
    }));
    const headings = ["Speed, kn", ...columns.map((column) => `${column.name}, ${column.unit}`)];
    frame.table.replaceChildren(...(rows.length === 0 ? [] : [table(headings, rows)]));
  }

  function showChoices() {
    methodChoice.value = method().id;
    graphChoice.value = graphType;
    compare.show();
  }

  function showValidation() {
    if (app.isForFiles) return;
    const { id, validations } = method();
    if (!validationReports.has(id)) validationReports.set(id, core.validationReports(id));
    const reports = validationReports.get(id);
    NavalWeb.validationPanel.show(frame.validation, validations, reports);
    frame.setValidationMark(NavalWeb.validationPanel.mark(reports));
  }

  function show() {
    if (shownShip !== ship()) {
      shownShip = ship();
      chosenSpeed = null;
    }
    leaveComponentsGraph();
    showChoices();
    inputs.show();
    showValidation();
    frame.setModuleNotes([{ module: `resistance/${method().id}`, text: method().name }]);
    calculateNow();
  }

  // ---------------------------------------------------------- the user does something

  // The components belong to one method and one ship, so there is no comparison of them.
  function leaveComponentsGraph() {
    if (graphType === "components" && compare.comparesAnything()) graphType = "total";
  }

  function compareOthers() {
    leaveComponentsGraph();
    graphChoice.value = graphType;
    calculateNow();
  }

  function chooseMethod(id) {
    store.change((each) => { each.methodId = id; });
    chosenSpeed = null;
    show();
  }

  function chooseGraph(id) {
    graphType = id;
    if (graphType !== "components" || !compare.comparesAnything()) {
      showGraphAndTable();
      return;
    }
    compare.clear();
    calculateNow();
  }

  const methodChoice = choiceBox(methods.map((each) =>
    ({ id: each.id, text: `${each.name} (${each.hullType.toLowerCase()})` })), "", chooseMethod);
  const graphChoice = choiceBox(GRAPHS, graphType, chooseGraph);
  const compare = NavalWeb.createCompareList(PAGE_ID, store, compareOthers, {
    title: "Methods", plural: "methods",
    others: () => methods.filter((each) => each !== method()).map((each) =>
      ({ id: each.id, name: each.name, colour: seriesColour(methods.indexOf(each)) })),
  });
  const frame = NavalWeb.createPageFrame(PAGE_ID,
    { Method: methodChoice, "Compare with": compare.node, Graph: graphChoice });
  const inputs = NavalWeb.createResistanceInputs(frame.inputs, core, store, method, calculateSoon);
  const chart = NavalWeb.createChart(frame.addChartArea(), chooseSpeed);

  const hasAnyResult = ({ markedResult, points }) =>
    [markedResult, ...points.map(({ result }) => result)].some((result) => result?.isCalculated);
  return {
    id: PAGE_ID, title: "Resistance", main: frame.main, show, exampleForNewShip: () => method().id,
    forFiles: {  // see calculation_reader.js
      frame, chooseGraph, graphs: () => GRAPHS, graphId: () => graphType, graphTableIds: ["table"],
      drawing: chart.drawingFor,
      isReady: () => isReady,
      methodIds: () => (hasAnyResult(lines[0]) ? [`resistance/${method().id}`] : []),
      ownView: () => ({}),
      showOwnView: () => {},
    },
  };
};
