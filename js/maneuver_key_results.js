"use strict";
// The main results of a maneuver and the IMO limits, as in the desktop program
// (ui/src/maneuvering/maneuver_results.cpp).
globalThis.NavalWeb ??= {};

NavalWeb.maneuverKeyResults = (() => {
  const { fixed, significant, input: inputText, withUnit } = NavalWeb.numberText;

  const angleText = (angle) => (angle === null ? "-" : inputText(angle));

  // "10/10", also when the user entered these angles
  function zigzagName(inputs) {
    const { rudderAngleDeg, headingChangeDeg } = NavalWeb.maneuverCalculation.anglesOf(inputs);
    return `${angleText(rudderAngleDeg)}/${angleText(headingChangeDeg)}`;
  }

  // "35° starboard", "10/10 port", "3 commands"
  function maneuverSummary(inputs) {
    if (inputs.maneuver === "turning_circle") {
      const angle = inputs.turningRudderAngleDeg;
      return `${angle === null ? "-" : `${inputText(angle)}°`} ${inputs.side}`;
    }
    if (inputs.maneuver === "zigzag") return `${zigzagName(inputs)} ${inputs.side}`;
    const count = inputs.rudderOrders.length;
    return `${count} command${count === 1 ? "" : "s"}`;
  }

  // ------------------------------------------------------------------- IMO limits

  // The core writes the quantity as "Advance (ship lengths)" or "First overshoot, 10/10 (deg)".
  const quantityName = (criterion) => criterion.quantity.split(" (")[0];
  const imoText = (value, criterion) =>
    withUnit(fixed(value, 2), criterion.quantity.endsWith("(ship lengths)") ? "L" : "°");

  // The limit for a value of the chosen maneuver, when that is an IMO test. Otherwise empty.
  function limitText(result, quantity) {
    const criterion = (result.imoCriteria ?? []).find((each) =>
      each.side === result.inputs.side && quantityName(each) === quantity);
    return criterion ? imoText(criterion.limit, criterion) : "";
  }

  // The IMO tests that belong to the kind of maneuver: [{ isSatisfied, name, text }]
  function imoChecks(result) {
    const isTurningCircle = result.inputs.maneuver === "turning_circle";
    return (result.imoCriteria ?? [])
      .filter((each) => ["Advance", "Tactical diameter"].includes(quantityName(each)) === isTurningCircle)
      .map((each) => ({
        isSatisfied: each.isSatisfied,
        name: `${quantityName(each).replace(" deg", "°")}, ${each.side} `
          + (each.value === null ? "-" : imoText(each.value, each)),
        text: `${each.value === null ? "Not reached. " : ""}IMO limit ${imoText(each.limit, each)}`,
      }));
  }

  // ----------------------------------------------------------------- main results

  // One result: { name, unit, decimals, value, inShipLengths, imoLimit }. `value` is null when it
  // was not reached.
  const row = (name, unit, decimals, value = null, imoLimit = "") =>
    ({ name, unit, decimals, value, inShipLengths: null, imoLimit });
  const distance = (result, name, metres = null, imoLimit = "") => ({
    ...row(name, "m", 1, metres, imoLimit),
    inShipLengths: metres === null ? null : metres / result.shipLengthM,
  });

  function turningCircle(result) {
    const turn = result.keyResults ?? {};
    const limit = (quantity) =>
      (result.inputs.turningRudderAngleDeg === 35 ? limitText(result, quantity) : "");
    return [
      distance(result, "Tactical diameter", turn.tacticalDiameterM, limit("Tactical diameter")),
      distance(result, "Advance", turn.advanceM, limit("Advance")),
      distance(result, "Transfer", turn.transferM),
      distance(result, "Steady turning diameter", turn.steadyDiameterM),
      row("Steady speed", "kn", 1, turn.steadySpeedKnots),
      row("Steady yaw rate", "°/s", 3, turn.steadyYawRateDegPerS),
      row("Steady drift angle", "°", 1, turn.steadyDriftAngleDeg),
      row("Time to 90°", "s", 1, turn.timeTo90DegS),
      row("Time to 180°", "s", 1, turn.timeTo180DegS),
      row("Time to 360°", "s", 1, turn.timeTo360DegS),
    ];
  }

  function zigzag(result) {
    const values = result.keyResults ?? {};
    const test = zigzagName(result.inputs);
    return [
      row("First overshoot", "°", 1, values.firstOvershootDeg, limitText(result, `First overshoot, ${test}`)),
      row("Second overshoot", "°", 1, values.secondOvershootDeg, limitText(result, `Second overshoot, ${test}`)),
      row("Third overshoot", "°", 1, values.thirdOvershootDeg),
      distance(result, "Distance to first counter rudder", values.distanceToSecondExecuteM,
        test === "10/10" ? limitText(result, "Distance to 10 deg heading") : ""),
      row("Time to first counter rudder", "s", 1, values.timeToSecondExecuteS),
      row("Time to check yaw", "s", 1, values.timeToCheckYawS),
      row("Period", "s", 1, values.periodS),
    ];
  }

  function freeRunning(result) {
    const { history } = result;
    const last = (column) => history?.[column].at(-1);
    const largestYawRate = history?.yawRateDegPerS.reduce((largest, rate) => Math.max(largest, Math.abs(rate)), 0);
    return [
      row("Final heading", "°", 1, last("headingDeg")),
      row("Final speed", "kn", 1, last("speedKnots")),
      row("Largest yaw rate", "°/s", 3, largestYawRate),
      distance(result, "Final position, ahead", last("aheadM")),
      distance(result, "Final position, to starboard", last("toStarboardM")),
      distance(result, "Sailed distance", result.keyResults?.sailedDistanceM),
    ];
  }

  const keyResults = (result) =>
    ({ turning_circle: turningCircle, zigzag, free_running: freeRunning }[result.inputs.maneuver])(result);

  const valueText = ({ value, unit, decimals }) => (value === null ? "-" : withUnit(fixed(value, decimals), unit));
  const lengthsText = ({ inShipLengths }) => (inShipLengths === null ? "-" : `${fixed(inShipLengths, 2)} L`);

  // How well k0, k1 and k2 follow the propeller of the Propulsion page
  const thrustFitTexts = (fit) => ({
    error: significant(fit.largestError, 2),
    range: `at J ${fixed(fit.advanceCoefficientOfLargestError, 2)}, fit from J 0 to ${fixed(fit.largestAdvanceCoefficient, 2)}`,
  });

  return { maneuverSummary, imoChecks, keyResults, valueText, lengthsText, thrustFitTexts };
})();
