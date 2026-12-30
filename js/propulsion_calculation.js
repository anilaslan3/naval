"use strict";
// Makes the request for the propulsion calculation of the core, and reads its result.
globalThis.NavalWeb ??= {};

NavalWeb.propulsionCalculation = (() => {
  // In the order of the list on the page. A series keeps its colour on every graph.
  const SERIES = [
    { id: "wageningen_b", group: "Open propellers", name: "Wageningen B", colourIndex: 0 },
    { id: "gawn_burrill", group: "Open propellers", name: "Gawn-Burrill", colourIndex: 2 },
    { id: "ka_ducted", group: "Ducted propellers", name: "Ka in nozzle", colourIndex: 1 },
  ];

  // What the core needs (web/include/web/propulsion.hpp). used: { values, water } of the page.
  const requestFor = (seriesId, ship, used, waterInUse, curveSpeedsKnots) => ({
    seriesId,
    shipValues: {
      ...used.values,
      water_density_kg_per_m3: waterInUse.densityKgPerM3,
      water_kinematic_viscosity_m2_per_s: waterInUse.kinematicViscosityM2PerS,
    },
    resistanceInputs: ship.methodInputs,
    inputs: ship.propulsion,
    picked: ship.propulsion.picked[seriesId] ?? null,
    curveSpeedsKnots,
  });

  // The core gives only the names of missing inputs of a resistance method. This writes the text.
  function withFailureText(result, methods) {
    const method = methods.find(({ id }) => id === result.missingForResistanceMethod);
    if (!method) return result;
    const isOnOtherPage = result.missingFieldKeys.some((key) => !NavalWeb.shipFields.labelOf(key));
    const text = NavalWeb.resistanceCurve.missingInputsText(method, result.missingFieldKeys)
      + (isOnOtherPage ? " Enter its own inputs on the Resistance page." : "");
    return { ...result, failure: { text, fieldKeys: ["resistance_source"] } };
  }

  // The point of a result at this speed, or null
  function pointAtSpeed(result, speedKnots) {
    const isHere = (point) => point && Math.abs(point.speedKnots - speedKnots) < 1e-6;
    if (speedKnots === null) return null;
    return isHere(result.atDesignSpeed) ? result.atDesignSpeed : result.curve.find(isHere) ?? null;
  }

  // Which propeller a row of the list is, for the ship
  const pickedPropeller = ({ typeId, bladeCount, expandedAreaRatio, diameterM }) =>
    ({ typeId, bladeCount, expandedAreaRatio, diameterM });

  const isSamePropeller = (a, b) => a.typeId === b.typeId && a.bladeCount === b.bladeCount
    && Math.abs(a.expandedAreaRatio - b.expandedAreaRatio) < 1e-6
    && Math.abs(a.diameterM - b.diameterM) < 1e-6;

  // 0.85 and 0.70 as in the series, but 0.7393 when the user enters that
  const areaRatioText = (ratio) => ratio.toFixed(4).replace(/0{1,2}$/, "");

  function cavitationText(state) {
    if (state === "above_10_percent") {
      return "Back cavitation on more than 10 % of the blade. The thrust is still complete, but the blades can "
        + "erode. The efficiency and power are not reliable.";
    }
    return state === "thrust_loss"
      ? "Cavitation reduces the thrust. The efficiency and power are not reliable." : "";
  }

  return {
    SERIES, requestFor, withFailureText, pointAtSpeed, pickedPropeller, isSamePropeller, areaRatioText, cavitationText,
  };
})();
