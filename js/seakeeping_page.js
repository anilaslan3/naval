"use strict";
// Puts the parts of the Seakeeping page together.
globalThis.NavalWeb ??= {};

NavalWeb.createSeakeepingPage = (core, store, app) => {
  const { fixed } = NavalWeb.numberText;
  const { GRAPHS, isOverHeading, graphOf } = NavalWeb.seakeepingGraphs;
  const PAGE_ID = "seakeeping";
  const ANY_HEADING_DEG = 180;  // for the calculation of all headings, which is the same for each of them
  const definitions = core.seakeepingDefinitions();
  const { page, sharedSeaNumbers, limitSources, validations, validationReportCount } = definitions;
  const calculation = NavalWeb.createRememberedCalculation(core, "calculateSeakeeping");  // half a second
  const headingCalculation = NavalWeb.createRememberedCalculation(core, "calculateSeakeepingHeadings");  // 5 seconds
  const validationCore = NavalWeb.createBackgroundCore(core);
  const requests = new WeakMap();  // result -> its request
  const headings = new WeakMap();  // result -> the motions at all headings
  let runningHeadings = null;      // null: no headings are being calculated
  let chosenFrequency = null;      // null: the peak of the spectrum
  let chosenHeadingDeg = null;     // null: the heading of the ship

  // A compared ship sails in the sea and at the heading of the open ship.
  async function calculate(ship, openShip) {
    const sea = openShip.seakeeping;
    const numbers = { ...ship.seakeeping.numbers };
    for (const key of sharedSeaNumbers) numbers[key] = sea.numbers[key];
    for (const key of Object.keys(limitSources)) delete numbers[key];  // the core does not need them
    const request = {
      shipValues: NavalWeb.commonFields.coreValues(store.valuesUsedBy(PAGE_ID, ship), core.waterAt15DegC),
      hull: ship.hydrostatics,
      inputs: { ...ship.seakeeping, numbers, choices: { ...ship.seakeeping.choices, spectrum: sea.choices.spectrum } },
    };
    const result = await calculation.calculate(request);
    if (result) requests.set(result, request);
    return result;
  }

  // The limits of the open ship apply to the compared ships too. Without a number above 0: not checked.
  const limits = () => Object.fromEntries(Object.keys(limitSources).map((key) => {
    const limit = store.current().seakeeping.numbers[key];
    return [key, limit > 0 ? limit : null];
  }));

  function summary({ result, roll }) {
    return [`Roll ${roll.hasResult ? `${fixed(roll.motions.rollDeg.rms, 2)}°` : "-"}`,
      `Vertical ${fixed(result.motions.verticalAccelerationG.rms, 3)} g`];
  }

  return NavalWeb.createShipPage(store, app, {
    id: PAGE_ID, title: "Seakeeping", exampleId: PAGE_ID, graphs: GRAPHS, tableParts: NavalWeb.seakeepingTables.TABLE_PARTS,
    choices: { Method: NavalWeb.html.choiceBox([{ id: "strip_theory", text: "Strip theory" }], "strip_theory", () => {},
      { title: "Heave and pitch: Salvesen, Tuck and Faltinsen (1970). Roll: on its own" }) },
    notes: [{ module: "seakeeping/sea_state_motions", text: "Motions in a sea state" },
      { module: "seakeeping/strip_theory", text: "Strip theory" }, { module: "seakeeping/roll_motion", text: "Roll" },
      { module: "seakeeping/roll_damping", text: "Roll damping" }, { module: "seakeeping/wave_spectrum", text: "Wave spectrum" },
      { module: "seakeeping/lewis_section", text: "Lewis section" }, { module: "hydrostatics/hull_geometry", text: "Hull geometry" }],
  }, ({ frame, calculateSoon, redraw }) => {
    // All headings take some seconds, so they wait until somebody looks at them.
    async function calculateHeadings(lines, graphId) {
      const areShown = isOverHeading(graphId) || !frame.tables.headings.hidden;
      const missing = lines.map(({ result }) => result).filter((result) => result.result && !headings.has(result));
      if (!areShown || missing.length === 0 || runningHeadings) return;
      const thisRun = {};
      runningHeadings = thisRun;
      frame.showProgress(true, "Calculating all headings…");
      for (const result of missing) {
        const { inputs, ...request } = requests.get(result);
        const found = await headingCalculation.calculate({
          ...request, inputs: { ...inputs, numbers: { ...inputs.numbers, wave_heading_deg: ANY_HEADING_DEG } }, hasRoll: result.roll.hasResult,
        });
        if (found === null || runningHeadings !== thisRun) return;
        headings.set(result, found);
      }
      runningHeadings = null;
      if (frame.main.hidden) return;
      frame.showProgress(false);
      redraw();
    }

    return {
      inputs: NavalWeb.createSeakeepingInputs(frame.inputs, core, definitions, store, () => {
        redraw();  // a limit changes the graph at once
        calculateSoon();
      }),
      calculate,
      stop() {
        runningHeadings = null;
        calculation.stop();
        headingCalculation.stop();
      },
      startShip() {
        chosenFrequency = null;
        chosenHeadingDeg = null;
      },
      viewChanged: calculateHeadings,
      graphOf: (lines, graphId) => graphOf(lines, graphId, {
        headingsOf: (result) => headings.get(result), limits: limits(), chosenFrequency, chosenHeadingDeg,
        chooseFrequency(radPerS) {
          chosenFrequency = radPerS;
          redraw();
        },
        chooseHeading(headingDeg) {
          chosenHeadingDeg = headingDeg;
          redraw();
        },
      }),
      showResults: (container, lines) => NavalWeb.seakeepingResults.show(container, lines, {
        headings: headings.get(lines[0].result), limits: limits(),
        speedKnots: store.valuesUsedBy(PAGE_ID, lines[0].ship).values.ship_speed_knots,
      }),
      summary,
      methodIds: ([{ result: { result, roll } }]) => [
        ...(result ? ["hydrostatics/hull_geometry", "seakeeping/lewis_section", "seakeeping/strip_theory",
          "seakeeping/wave_spectrum", "seakeeping/sea_state_motions"] : []),
        ...(roll.hasResult ? ["seakeeping/roll_damping", "seakeeping/roll_motion"] : [])],
      isBusy: () => runningHeadings !== null,
      validation: {
        validations, reportCount: validationReportCount, isSlow: true, provesTheResult: false,
        report: (index) => validationCore.calculate("seakeepingValidationReport", index),
      },
    };
  });
};
