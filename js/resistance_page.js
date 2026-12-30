"use strict";
// Puts the parts of the Resistance page together: an edit starts a new calculation, and its result
// goes to the graph, the table, the results and the messages at the input boxes.
globalThis.NavalWeb ??= {};

NavalWeb.createResistancePage = (core, store, app) => {
  const { element, button, choiceBox, table } = NavalWeb.html;
  const { speed: speedText, force, power } = NavalWeb.numberText;
  const { seriesColour } = NavalWeb.chartScale;
  const { curveSpeeds, tableSpeeds } = NavalWeb.shipFields;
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
  let comparedIds = new Set();
  let shownShip = null;
  let chosenSpeed = null;    // null: the speed of the ship
  let lines = [];            // the last complete calculation
  let calculationNumber = 0;
  let timer = 0;

  const ship = () => store.current();
  const method = () => methods.find((each) => each.id === ship().methodId);
  const values = () => store.valuesUsedBy(PAGE_ID).values;
  const shipSpeed = () => (values().ship_speed_knots > 0 ? values().ship_speed_knots : null);
  const markedSpeed = () => chosenSpeed ?? shipSpeed();
  const isSameSpeed = (a, b) => a !== null && b !== null && Math.abs(a - b) < 1e-6;

  // ------------------------------------------------------------------ calculate

  function calculateAt(eachMethod) {
    const used = store.valuesUsedBy(PAGE_ID);
    const water = NavalWeb.commonFields.waterInUse(used.water, core.waterAt15DegC);
    const shipValues = {
      ...used.values,
      water_density_kg_per_m3: water.densityKgPerM3,
      water_kinematic_viscosity_m2_per_s: water.kinematicViscosityM2PerS,
    };
    const inputs = { ...ship().methodInputs[eachMethod.id] };
    return (speedKnots) => calculate(core, eachMethod, shipValues, inputs, speedKnots);
  }

  function nameWithCorrection(eachMethod) {
    const isCorrected = ship().methodInputs[eachMethod.id].apply_blount_fox_correction === 1;
    return isCorrected ? `${eachMethod.name} + Blount-Fox` : eachMethod.name;
  }

  function calculateSoon() {
    clearTimeout(timer);
    timer = setTimeout(calculateNow, CALCULATION_DELAY_MS);
  }

  // First the result at the marked speed, which is one calculation, then the curves.
  async function calculateNow() {
    clearTimeout(timer);
    calculationNumber += 1;
    const thisCalculation = calculationNumber;
    const isCancelled = () => thisCalculation !== calculationNumber || frame.main.hidden;
    if (frame.main.hidden) return;  // show() calculates when the page is opened again

    const { lowest_speed_knots: lowest, highest_speed_knots: highest } = values();
    if (chosenSpeed !== null && !(chosenSpeed >= lowest && chosenSpeed <= highest)) chosenSpeed = null;

    const drawnMethods = [method(), ...methods.filter((each) => comparedIds.has(each.id))];
    const speeds = curveSpeeds(values());
    const newLines = drawnMethods.map((each) => ({
      name: nameWithCorrection(each),
      colour: seriesColour(methods.indexOf(each)),
      calculateAt: calculateAt(each),
      markedResult: null,
      points: [],
    }));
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
      methodName: line.name,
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
    compareChoice.replaceChildren(...methods.filter((each) => each !== method()).map((each) =>
      button(each.name, () => toggleComparedMethod(each.id), {
        "aria-pressed": String(comparedIds.has(each.id)), style: `--curve: ${seriesColour(methods.indexOf(each))}`,
      })));
  }

  function showValidation() {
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
      comparedIds = new Set();
    }
    comparedIds.delete(method().id);
    showChoices();
    inputs.show();
    showValidation();
    calculateNow();
  }

  // ---------------------------------------------------------- the user does something

  function toggleComparedMethod(id) {
    if (!comparedIds.delete(id)) comparedIds.add(id);
    if (graphType === "components") graphType = "total";  // that graph belongs to one method
    showChoices();
    calculateNow();
  }

  function chooseMethod(id) {
    store.change((each) => { each.methodId = id; });
    chosenSpeed = null;
    show();
  }

  function chooseGraph(id) {
    graphType = id;
    if (graphType !== "components" || comparedIds.size === 0) {
      showGraphAndTable();
      return;
    }
    comparedIds = new Set();  // the components belong to one method
    showChoices();
    calculateNow();
  }

  const methodChoice = choiceBox(methods.map((each) =>
    ({ id: each.id, text: `${each.name} (${each.hullType.toLowerCase()})` })), "", chooseMethod);
  const graphChoice = choiceBox(GRAPHS, graphType, chooseGraph);
  const compareChoice = element("div", { class: "chips" });
  const frame = NavalWeb.createPageFrame(PAGE_ID,
    { Method: methodChoice, Graph: graphChoice, "Compare with": compareChoice });
  const inputs = NavalWeb.createResistanceInputs(frame.inputs, core, store, method, calculateSoon);
  const chart = NavalWeb.createChart(frame.addChartArea(), chooseSpeed);

  return { id: PAGE_ID, title: "Resistance", main: frame.main, show, exampleForNewShip: () => method().id };
};
