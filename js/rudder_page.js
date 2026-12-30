"use strict";
// Puts the parts of the Rudder page together.
globalThis.NavalWeb ??= {};

NavalWeb.createRudderPage = (core, store, app) => {
  const { fixed } = NavalWeb.numberText;
  const { page, validations } = core.rudderDefinitions();
  const { GRAPHS, TABLE_PARTS, graphOf } = NavalWeb.rudderGraphs;
  const PAGE_ID = "rudder";
  const validationReports = core.rudderValidationReports();
  let chosenSpeed = null;  // null: the speed of the ship

  function calculate(ship) {
    const request = { shipValues: store.valuesUsedBy(PAGE_ID, ship).values, inputs: ship.rudder };
    return { ...core.calculateRudder(request), request };
  }

  return NavalWeb.createShipPage(store, app, {
    id: PAGE_ID, title: "Rudder", exampleId: PAGE_ID, graphs: GRAPHS, tableParts: TABLE_PARTS, graphTableIds: ["speeds"],
    choices: { Rule: NavalWeb.html.choiceBox([{ id: "iacs_s10", text: "IACS UR S10" }], "iacs_s10", () => {}) },
    notes: [{ module: "rudder/iacs_s10", text: "Force, torque and stock" }, { module: "rudder/rudder_area", text: "Rudder area" }],
  }, ({ frame, calculateSoon, redraw }) => ({
    inputs: NavalWeb.createRudderInputs(frame.inputs, core, page, store, calculateSoon),
    calculate,
    startShip: () => { chosenSpeed = null; },
    graphOf(lines, graphId) {
      const { values } = store.valuesUsedBy(PAGE_ID, lines[0].ship);
      return graphOf(core, lines, graphId, values, chosenSpeed ?? values.ship_speed_knots, (speed) => {
        chosenSpeed = speed;
        redraw();
      });
    },
    showResults: NavalWeb.rudderResults.show,
    summary: ({ result }) => [`Stock ${fixed(result.stockDiameterM * 1000, 1)} mm`, `Force ${fixed(result.ahead.forceN / 1000, 1)} kN`],
    methodIds: ([{ result: { result, area } }]) => [...(result ? ["rudder/iacs_s10"] : []), ...(area ? ["rudder/rudder_area"] : [])],
    validation: { validations, reportCount: validationReports.length, report: (i) => validationReports[i] },
  }));
};
