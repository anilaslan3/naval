"use strict";
// Puts the parts of the Stability page together.
globalThis.NavalWeb ??= {};

NavalWeb.createStabilityPage = (core, store, app) => {
  const { fixed } = NavalWeb.numberText;
  const { page, validations, validationReportCount } = core.stabilityDefinitions();
  const { GRAPHS, TABLE_PARTS, graphOf } = NavalWeb.stabilityGraphs;
  const PAGE_ID = "stability";
  let chosenDeg = null;  // null: the angle of the largest GZ
  const calculation = NavalWeb.createRememberedCalculation(core, "calculateStability");  // takes up to 3 seconds

  // A compared ship is calculated at the heel angles of the open ship.
  function calculate(ship, openShip) {
    const { largest_heel_deg, heel_step_deg } = openShip.stability.numbers;
    return calculation.calculate({
      shipValues: NavalWeb.commonFields.coreValues(store.valuesUsedBy(PAGE_ID, ship), core.waterAt15DegC),
      hull: ship.hydrostatics,
      inputs: { ...ship.stability, numbers: { ...ship.stability.numbers, largest_heel_deg, heel_step_deg } },
    });
  }

  return NavalWeb.createShipPage(store, app, {
    id: PAGE_ID, title: "Stability", exampleId: PAGE_ID, graphs: GRAPHS, tableParts: TABLE_PARTS,
    choices: { Criteria: NavalWeb.html.choiceBox([{ id: "is_code", text: "IMO 2008 IS Code", group: "Intact stability" }], "is_code", () => {}) },
    notes: [{ module: "stability/righting_levers", text: "Righting levers" },
      { module: "stability/intact_stability_criteria", text: "Intact stability criteria" },
      { module: "stability/weather_criterion", text: "Weather criterion" },
      { module: "hydrostatics/hull_geometry", text: "Hull geometry" }],
  }, ({ frame, calculateSoon, redraw }) => ({
    inputs: NavalWeb.createStabilityInputs(frame.inputs, core, page, store, calculateSoon),
    calculate,
    stop: calculation.stop,
    startShip: () => { chosenDeg = null; },
    graphOf: (lines, graphId) => graphOf(lines, graphId, chosenDeg, (heelDeg) => {
      chosenDeg = heelDeg;
      redraw();
    }),
    showResults: (container, lines) => NavalWeb.stabilityResults.show(container, lines, store.valuesUsedBy(PAGE_ID, lines[0].ship).values),
    summary: ({ levers }) => [`GM ${fixed(levers.initialMetacentricHeightM, 2)} m`, `GZ ${fixed(levers.largestRightingLeverM, 2)} m`],
    methodIds: ([{ result: { levers, criteria, weather } }]) => [
      ...(levers ? ["hydrostatics/hull_geometry", "stability/righting_levers"] : []),
      ...(criteria ? ["stability/intact_stability_criteria"] : []),
      ...(["calculated", "no_angle_of_rest"].includes(weather.state) ? ["stability/weather_criterion"] : [])],
    validation: { validations, reportCount: validationReportCount, report: core.stabilityValidationReport },
  }));
};
