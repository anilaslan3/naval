"use strict";
// Puts the parts of the Shaft page together.
globalThis.NavalWeb ??= {};

NavalWeb.createShaftPage = (core, store, app) => {
  const { fixed } = NavalWeb.numberText;
  const { propulsionLink } = app;
  const { page, rules: [rule] } = core.shaftDefinitions();
  const { GRAPHS, graphOf } = NavalWeb.shaftGraphs;

  // The Propulsion page gives the power, unless an engine or own values are entered.
  async function calculate(ship) {
    const isCalculatedThere = ship.shaft.choices.power_source === "propulsion_page" && !ship.propulsion.hasEngine;
    let propulsionResult = null;
    if (isCalculatedThere) {
      const linked = await propulsionLink.calculate(ship);
      if (linked === null) return null;
      propulsionResult = { ...linked, failureReason: linked.speedFailureReason, name: linked.propeller?.name };
    }
    const request = { inputs: ship.shaft, propulsionInputs: ship.propulsion, propulsionResult };
    return { ...core.calculateShaft(request), request };
  }

  const diameter = ({ diameterM }) => `${fixed(diameterM * 1000, 1)} mm`;
  return NavalWeb.createShipPage(store, app, {
    id: "shaft", title: "Shaft", exampleId: "propulsion", graphs: GRAPHS, graphTableIds: ["table"],
    choices: { "Class rule": NavalWeb.html.choiceBox([{ id: rule.id, text: rule.name }], rule.id, () => {}) },
    notes: [{ module: "shaft/iacs_m68", text: rule.name }],
  }, ({ frame, calculateSoon }) => ({
    inputs: NavalWeb.createShaftInputs(frame.inputs, page, store, calculateSoon),
    calculate,
    graphOf: (lines, graphId) => graphOf(core, lines, graphId),
    showResults: (container, lines) => NavalWeb.shaftResults.show(container, lines, rule),
    summary: ({ result }) => [`Propeller shaft ${diameter(result.propellerShaftAft)}`, `Intermediate ${diameter(result.intermediateShaft)}`],
    methodIds: ([{ result: { result } }]) => (result ? ["shaft/iacs_m68"] : []),
    validation: {
      validations: rule.validations, reportCount: rule.validationReportCount,
      report: (i) => core.shaftValidationReport(rule.id, i),
    },
  }));
};
