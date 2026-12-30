"use strict";
// The results of a maneuver: main values, IMO limits, warnings, and the start values.
globalThis.NavalWeb ??= {};

NavalWeb.maneuveringResults = (() => {
  const { element, box, nameValueRow, largeNumber } = NavalWeb.html;
  const { fixed, input: inputText, speed: speedText, otherResult } = NavalWeb.numberText;
  const { maneuverSummary, imoChecks, keyResults, valueText, lengthsText } = NavalWeb.maneuverKeyResults;

  const heading = (text) => element("h2", {}, text);

  function checkRow(kind, name, text) {
    const sign = { ok: "✓", warning: "!", information: "i" }[kind];
    return element("div", { class: `check-row is-${kind}` },
      element("span", { class: "sign", "aria-hidden": "true" }, sign),
      element("div", {}, element("p", {}, name), element("p", { class: "muted" }, text)));
  }

  function checks(result) {
    const { maneuver } = result.inputs;
    const rows = imoChecks(result).map(({ isSatisfied, name, text }) =>
      checkRow(isSatisfied ? "ok" : "warning", name, text));
    const addNote = (name, text) => rows.push(checkRow("information", name, text));
    if (maneuver === "free_running") {
      addNote("IMO limits", "There is no limit for free running.");
    } else {
      if (result.isCalculated && result.imoCriteria === null) {
        rows.push(element("p", { class: "muted" }, "Calculating the IMO tests..."));
      }
      addNote("IMO MSC.137(76)", "For ships of 100 m and longer, and all chemical tankers and gas carriers. "
        + "Not for high-speed craft. The stopping test is not calculated.");
      addNote("Tests of these checks",
        `Always both sides, with ${maneuver === "zigzag" ? "10/10 and 20/20" : "35° rudder"}. The start speed `
        + "must be the test speed: at least 90 % of the speed at 85 % of the engine power. This is not checked.");
    }
    if (result.usesEmpiricalMethods) {
      addNote("Empirical coefficients", "The second overshoot of KVLCC2 is less than half of the value with "
        + "measured coefficients. An overshoot angle from empirical coefficients is therefore no proof that a "
        + "full ship meets the IMO limits.");
    }
    if (!result.model.hasSpeedAndDrift) {
      addNote("Constant speed", "Nomoto keeps the start speed and has no drift angle. A real ship slows down in "
        + "a turn.");
    }
    return [heading("Checks"), ...rows];
  }

  function warnings(texts) {
    if (texts.length === 0) return [];
    return [heading(texts.length === 1 ? "1 warning" : `${texts.length} warnings`),
      ...texts.map((text) => box("warning", text))];
  }

  const resultLines = (result) => keyResults(result).flatMap((row) => [
    nameValueRow(row.name, valueText(row)),
    ...(row.inShipLengths === null ? [] : [nameValueRow("In ship lengths", lengthsText(row), "muted")]),
  ]);

  function startValues(result) {
    const rpm = (value) => (value === null ? "-" : `${fixed(value, 1)} rpm`);
    return [
      nameValueRow("Start speed", `${speedText(result.startSpeedKnots)} kn`),
      nameValueRow("Rudder rate", `${inputText(result.rudderRateDegPerS)}°/s`),
      ...(result.propellerSpeedRpm === null ? [] : [
        nameValueRow("Propeller speed", rpm(result.propellerSpeedRpm)),
        nameValueRow("To keep the start speed", rpm(result.balancedPropellerSpeedRpm))]),
      ...result.timeConstants.map((constant) => nameValueRow(constant.name, otherResult(constant))),
    ];
  }

  // The two values at the top
  const mainResults = (result) => keyResults(result).slice(0, 2);

  function show(container, shipName, result, comparedWarnings) {
    const parts = [
      element("p", { class: "muted" }, `${shipName}, ${result.model.name}`),
      element("p", { class: "maneuver-name" }, maneuverSummary(result.inputs)),
    ];
    if (result.isCalculated) {
      for (const { name, unit, value, decimals } of mainResults(result)) {
        parts.push(...largeNumber(value === null ? "-" : fixed(value, decimals), value === null ? "" : unit, name));
      }
    } else {
      parts.push(box("error", `No result. ${result.failure.text}`));
    }
    parts.push(...checks(result),
      ...warnings([...result.warnings.map((warning) => warning.text), ...comparedWarnings]));
    if (result.isCalculated) {
      parts.push(heading("Results"), ...resultLines(result), heading("Start"), ...startValues(result));
    }
    container.replaceChildren(...parts);
  }

  return { show, mainResults };
})();
