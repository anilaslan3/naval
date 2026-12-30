"use strict";
// Puts the parts of the Resistance page together: an edit starts a new calculation, and its result
// goes to the graph, the table, the results and the messages at the input boxes.
globalThis.NavalWeb ??= {};

NavalWeb.startResistancePage = (core) => {
  const { element, byId } = NavalWeb.html;
  const { speed: speedText, force, power } = NavalWeb.numberText;
  const { curveSpeeds, tableSpeeds, speedRangeProblems } = NavalWeb.shipFields;
  const { calculate, calculateCurve } = NavalWeb.resistanceCurve;
  const { seriesColour, graphColumns, tableColumns, valueOf, speedNotes } = NavalWeb.graphContent;
  const CALCULATION_DELAY_MS = 120;  // after the last typed character
  const SHOWN_NOTES = 4;

  const methods = core.resistanceMethods();
  const store = NavalWeb.createShipStore(methods);
  const validationReports = new Map();  // method id -> reports, calculated when first needed

  let graphType = "total";
  let comparedIds = new Set();
  let chosenSpeed = null;    // null: the speed of the ship
  let lines = [];            // the last complete calculation
  let calculationNumber = 0;
  let timer = 0;

  const ship = () => store.current();
  const method = () => methods.find((each) => each.id === ship().methodId);
  const shipSpeed = () => (ship().values.ship_speed_knots > 0 ? ship().values.ship_speed_knots : null);
  const markedSpeed = () => chosenSpeed ?? shipSpeed();
  const isSameSpeed = (a, b) => a !== null && b !== null && Math.abs(a - b) < 1e-6;

  // ------------------------------------------------------------------ calculate

  function waterInUse() {
    const { water } = ship();
    return water.choice === "own_values" ? water : core.waterAt15DegC(water.choice === "seawater");
  }

  function calculateAt(eachMethod) {
    const water = waterInUse();
    const shipValues = {
      ...ship().values,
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
    const isCancelled = () => thisCalculation !== calculationNumber;

    const { lowest_speed_knots: lowest, highest_speed_knots: highest } = ship().values;
    if (chosenSpeed !== null && !(chosenSpeed >= lowest && chosenSpeed <= highest)) chosenSpeed = null;

    const drawnMethods = [method(), ...methods.filter((each) => comparedIds.has(each.id))];
    const speeds = curveSpeeds(ship().values);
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
    const result = shipSpeed() === null ? null
      : chosenSpeed === null ? line.markedResult : line.calculateAt(shipSpeed());
    const problems = speedRangeProblems(ship().values);
    if (shipSpeed() === null) problems.ship_speed_knots = "Enter a number above 0";
    inputsPanel.showMessages(problems, result);
  }

  function showResults(shownLines) {
    const [line, ...compared] = shownLines;
    NavalWeb.resultsPanel.show(byId("results"), {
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
    const summary = byId("phone-summary");
    summary.classList.toggle("is-error", !markedResult?.isCalculated);
    summary.replaceChildren(...(markedResult?.isCalculated
      ? [element("span", {}, `${force(markedResult.totalResistanceN / 1000)} kN`),
        element("span", {}, `${power(markedResult.effectivePowerW / 1000)} kW`),
        element("span", { class: "muted" }, `at ${speedText(markedSpeed())} kn`)]
      : ["No result, see Results"]));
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
      speeds, columns, unit: columns[0]?.unit ?? "", markedSpeed: markedSpeed(),
      emptyText: speeds.length === 0 ? "Enter a speed range and a step." : notes.join("\n"),
    });
    byId("legend").replaceChildren(...columns.map((column) =>
      element("span", { class: "item", style: `--curve: ${column.colour}` },
        `${column.name}: ${column.markedValue === null ? "-" : `${column.text(column.markedValue)} ${column.unit}`}`)),
      element("span", { class: "at-speed" }, markedSpeed() === null ? "" : `At ${speedText(markedSpeed())} kn`));
    showSpeedNotes(hasAnyResult ? notes : []);
    showTable();
  }

  function showSpeedNotes(notes) {
    const paragraphs = notes.map((note) => element("p", {}, note));
    const more = paragraphs.splice(SHOWN_NOTES);
    byId("speed-notes").replaceChildren(...paragraphs, ...(more.length === 0 ? [] : [
      element("details", {}, element("summary", {}, `${more.length} more messages`), ...more)]));
  }

  function showTable() {
    const columns = tableColumns(lines, graphType);
    const speeds = tableSpeeds(ship().values);
    const rows = speeds.map((speedKnots) => {
      const isMarked = isSameSpeed(speedKnots, markedSpeed());
      const cells = columns.map((column) => {
        const point = column.line.points.find((each) => isSameSpeed(each.speedKnots, speedKnots));
        const value = valueOf(column, point?.result);
        const messages = [point?.result.failureReason, ...(point?.result.warnings ?? []).map((each) => each.text)];
        return element("td", {
          class: point?.result.warnings.length > 0 ? "has-warning" : null,
          title: messages.filter(Boolean).join("\n") || null,
        }, value === null ? "-" : column.text(value));
      });
      const button = element("button", {
        type: "button", class: "row-button", "aria-label": `Show the results at ${speedText(speedKnots)} knots`,
      }, speedText(speedKnots));
      return element("tr", { class: isMarked ? "is-marked" : null, onclick: () => chooseSpeed(speedKnots) },
        element("th", { scope: "row" }, button), ...cells);
    });
    const headings = ["Speed, kn", ...columns.map((column) => `${column.name}, ${column.unit}`)];
    byId("table").replaceChildren(...(speeds.length === 0 ? [] : [element("table", {},
      element("thead", {}, element("tr", {}, ...headings.map((text) => element("th", { scope: "col" }, text)))),
      element("tbody", {}, ...rows))]));
  }

  function showChoices() {
    byId("ship").replaceChildren(...store.ships.map((each) =>
      element("option", { value: each.id, selected: each.id === ship().id }, each.name || "Ship without a name")));
    byId("method").replaceChildren(...methods.map((each) =>
      element("option", { value: each.id, selected: each === method() }, `${each.name} (${each.hullType.toLowerCase()})`)));
    byId("graph-type").value = graphType;
    byId("compare").replaceChildren(...methods.filter((each) => each !== method()).map((each) =>
      element("button", {
        type: "button", "aria-pressed": String(comparedIds.has(each.id)),
        style: `--curve: ${seriesColour(methods.indexOf(each))}`,
        onclick: () => toggleComparedMethod(each.id),
      }, each.name)));
  }

  function showValidation() {
    const { id } = method();
    if (!validationReports.has(id)) validationReports.set(id, core.validationReports(id));
    const allPassed = NavalWeb.validationPanel.show(byId("validation"), method(), validationReports.get(id));
    byId("validation-tab").textContent = allPassed ? "Validation ✓" : "Validation ✗";
  }

  const showInputs = () => inputsPanel.show(ship(), method());

  function showEverything() {
    comparedIds.delete(method().id);
    showChoices();
    showInputs();
    showValidation();
    calculateNow();
  }

  function showOutputTab(name) {
    for (const each of ["results", "validation"]) {
      byId(each).hidden = each !== name;
      byId(`${each}-tab`).setAttribute("aria-selected", String(each === name));
    }
  }

  function showPhoneView(name) {
    document.body.dataset.view = name;
    for (const button of document.querySelectorAll("[data-shows]")) {
      button.setAttribute("aria-current", String(button.dataset.shows === name));
    }
  }

  // ---------------------------------------------------------- the user does something

  function toggleComparedMethod(id) {
    if (!comparedIds.delete(id)) comparedIds.add(id);
    if (graphType === "components") graphType = "total";  // that graph belongs to one method
    showChoices();
    calculateNow();
  }

  function selectOtherShip(change) {
    change();
    chosenSpeed = null;
    comparedIds = new Set();
    showEverything();
  }

  const inputsPanel = NavalWeb.createInputsPanel(byId("inputs"), {
    waterInUse,
    showInputsAgain: showInputs,
    changeShip(change) {
      change(ship());
      store.save();
      calculateSoon();
    },
    changeMethodInput(key, value) {
      ship().methodInputs[method().id][key] = value;
      store.save();
      calculateSoon();
    },
    renameShip(name) {
      ship().name = name;
      store.save();
      showChoices();
      calculateSoon();
    },
    resetShip: () => selectOtherShip(store.resetCurrentExample),
    deleteShip: () => selectOtherShip(store.deleteCurrent),
  });
  const chart = NavalWeb.createChart(byId("chart"), chooseSpeed);

  byId("ship").addEventListener("change", (event) => selectOtherShip(() => store.select(event.target.value)));
  byId("new-ship").addEventListener("click", () => {
    selectOtherShip(() => store.addNewShip(method()));
    showPhoneView("inputs");
  });
  byId("method").addEventListener("change", (event) => {
    ship().methodId = event.target.value;
    store.save();
    chosenSpeed = null;
    showEverything();
  });
  byId("graph-type").addEventListener("change", (event) => {
    graphType = event.target.value;
    if (graphType !== "components" || comparedIds.size === 0) {
      showGraphAndTable();
      return;
    }
    comparedIds = new Set();  // the components belong to one method
    showChoices();
    calculateNow();
  });
  byId("results-tab").addEventListener("click", () => showOutputTab("results"));
  byId("validation-tab").addEventListener("click", () => showOutputTab("validation"));
  for (const button of document.querySelectorAll("[data-shows]")) {
    button.addEventListener("click", () => {
      showPhoneView(button.dataset.shows);
      window.scrollTo(0, 0);
    });
  }

  showOutputTab("results");
  showPhoneView("graph");
  showEverything();
};

(async () => {
  const message = document.getElementById("start-message");
  document.body.classList.add("is-loading");
  try {
    const core = await createNavalCore();
    document.body.classList.remove("is-loading");
    NavalWeb.startResistancePage(core);
    message.remove();
  } catch (error) {
    console.error(error);
    message.classList.add("is-error");
    message.textContent = "The page could not start. Use a current version of Chrome, Edge, Firefox or Safari.";
  }
})();
