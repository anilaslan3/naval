"use strict";
// Calculates one maneuver of a ship with one model, and says in words why there is no result.
globalThis.NavalWeb ??= {};

NavalWeb.maneuverCalculation = (() => {
  const { shipFields } = NavalWeb;
  const { PROPULSION_PAGE } = NavalWeb.commonFields;
  const isComplete = ({ timeS, rudderAngleDeg }) => timeS !== null && rudderAngleDeg !== null;

  // { rudderAngleDeg, headingChangeDeg } of a turning circle or a zigzag
  function anglesOf(inputs) {
    if (inputs.maneuver === "turning_circle") {
      return { rudderAngleDeg: inputs.turningRudderAngleDeg, headingChangeDeg: null };
    }
    if (inputs.zigzagTest === "own_angles") {
      return { rudderAngleDeg: inputs.zigzagRudderAngleDeg, headingChangeDeg: inputs.zigzagHeadingChangeDeg };
    }
    const [rudderAngleDeg, headingChangeDeg] = inputs.zigzagTest.split("_").map(Number);
    return { rudderAngleDeg, headingChangeDeg };
  }

  // True when the propeller or a coefficient comes from the Propulsion page.
  function needsPropulsion(model, mmgModel, ship, used) {
    const uses = (coefficients, sourceId) =>
      coefficients.some(({ key }) => ship.maneuvering.coefficients[key].source === sourceId);
    if (model !== mmgModel && !uses(model.coefficients, "mmg_values")) return false;
    return used.propellerSource === PROPULSION_PAGE || uses(mmgModel.coefficients, PROPULSION_PAGE);
  }

  // What the core needs (web/include/web/maneuver.hpp). used: { values, water, propellerSource } of the
  // page. linked: the result of the Propulsion page, or null when nothing needs it. maneuver: the inputs that
  // say which maneuver to run. They are those of the open ship, also when another ship is compared.
  const requestFor = (model, ship, used, waterInUse, linked, maneuver) => ({
    modelId: model.id,
    shipValues: {
      ...used.values,
      water_density_kg_per_m3: waterInUse.densityKgPerM3,
      water_kinematic_viscosity_m2_per_s: waterInUse.kinematicViscosityM2PerS,
    },
    coefficients: ship.maneuvering.coefficients,
    isFishingVessel: ship.maneuvering.hullType === "fishing_vessel",
    resistanceInputs: ship.methodInputs,
    isPropellerLinked: used.propellerSource === PROPULSION_PAGE,
    propulsion: linked,
    maneuver: maneuver.maneuver,
    side: maneuver.side,
    ...anglesOf(maneuver),
    simulationTimeS: maneuver.simulationTimeS,
    rudderOrders: maneuver.rudderOrders.filter(isComplete),
  });

  const maneuverLabels = {
    rudder_angle_deg: "Rudder angle", heading_change_deg: "Heading change", simulation_time_s: "Simulation time",
  };

  // Why there is no result: { text, fieldKeys }
  function failureOf(result, model, methods) {
    const method = methods.find(({ id }) => id === result.missingForResistanceMethod);
    if (method) {
      const isOnOtherPage = result.missingFieldKeys.some((key) => !shipFields.labelOf(key));
      return {
        text: `R0': ${NavalWeb.resistanceCurve.missingInputsText(method, result.missingFieldKeys)}`
          + (isOnOtherPage ? " Enter its own inputs on the Resistance page." : ""),
        fieldKeys: ["resistance_coefficient"],
      };
    }
    if (result.missingFieldKeys.length > 0) {
      const labels = result.missingFieldKeys.map((key) => shipFields.labelOf(key) ?? maneuverLabels[key]
        ?? model.coefficients.find((coefficient) => coefficient.key === key)?.label ?? `${key} of the MMG model`);
      return { text: `Still needed: ${labels.join(", ")}.`, fieldKeys: [] };
    }
    return result.failure;
  }

  // The result of the core, with `isCalculated`, `failure`, and what it was calculated for.
  function calculate(core, methods, model, request, inputs) {
    const result = core.calculateManeuver(request);
    let failure = failureOf(result, model, methods);
    if (request.maneuver === "free_running" && !inputs.rudderOrders.every(isComplete) && !failure) {
      failure = { text: "Still needed: a time and a rudder angle for each command.", fieldKeys: [] };
    }
    return {
      ...result, failure, model,
      isCalculated: failure === null,
      history: failure === null ? result.history : null,
      keyResults: failure === null ? result.keyResults : null,
      inputs: structuredClone(inputs),
      shipLengthM: request.shipValues.length_between_perpendiculars_m,
      startSpeedKnots: request.shipValues.ship_speed_knots,
      rudderRateDegPerS: request.shipValues.rudder_rate_deg_per_s,
      imoCriteria: null,  // calculated later
    };
  }

  return { isComplete, anglesOf, needsPropulsion, requestFor, calculate };
})();
