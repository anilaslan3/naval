"use strict";
// The result of the Shaft page: the smallest diameters that the rule allows, and the way to them.
globalThis.NavalWeb ??= {};

NavalWeb.shaftResults = (() => {
  const { element, box, nameValueRow, largeNumber, checkRow, warningBoxes } = NavalWeb.html;
  const { fixed, power, input: inputText } = NavalWeb.numberText;

  const heading = (text) => element("h2", {}, text);
  const millimetres = (lengthM, decimals = 1) => `${fixed(lengthM * 1000, decimals)} mm`;

  // Two decimals: 300.6 mm is too small when 300.62 mm is required.
  const diameterCheck = (name, isSufficient, chosenMm, requiredM) => (isSufficient === null ? null
    : checkRow(isSufficient ? "ok" : "warning", `${name} ${fixed(chosenMm, 2)} mm`, `Required ${millimetres(requiredM, 2)}`));

  const checks = (found, numbers) => [
    heading("Checks"),
    found && diameterCheck("Propeller shaft, aft part", found.isChosenPropellerShaftSufficient,
      numbers.chosen_propeller_shaft_diameter_mm, found.propellerShaftAft.diameterM),
    found && diameterCheck("Intermediate shaft", found.isChosenIntermediateShaftSufficient,
      numbers.chosen_intermediate_shaft_diameter_mm, found.intermediateShaft.diameterM),
    checkRow("information", "Not included",
      "Torsional vibration, which can need a thicker shaft. Ice class. Unprotected shafts in sea water."),
  ];

  function loadRows({ shaftCount, powerW, rotationRateRpm }, { ratedTorqueNM }) {
    const torque = ratedTorqueNM / 1000;
    return [
      heading("Power and speed"),
      shaftCount === null ? null : nameValueRow("Number of shafts", inputText(shaftCount)),
      nameValueRow("Power per shaft", `${power(powerW / 1000)} kW`),
      nameValueRow("Shaft speed", `${fixed(rotationRateRpm, 1)} rpm`),
      nameValueRow("Torque per shaft", `${fixed(torque, torque < 100 ? 2 : 1)} kNm`),
    ];
  }

  const diameterRows = (name, shaft) => [
    nameValueRow(name, millimetres(shaft.diameterM), "strong"),
    nameValueRow("Factors F and k", `${fixed(shaft.installationFactor, 0)} and ${fixed(shaft.featureFactor, 2)}`, "muted"),
    nameValueRow("Strength used", `${fixed(shaft.usedTensileStrengthPa / 1e6, 0)} N/mm²`, "muted"),
    shaft.boreRatio > 0 ? nameValueRow("Bore ÷ diameter", fixed(shaft.boreRatio, 3), "muted") : null,
  ];

  const shaftRows = (found) => [
    heading("Propeller shaft"),
    ...diameterRows("Aft part", found.propellerShaftAft),
    nameValueRow("Aft part is at least", `${millimetres(found.shortestAftPartLengthM, 0)} long`, "muted"),
    ...diameterRows("In stern tube", found.propellerShaftInSternTube),
    ...diameterRows("Forward of seal", found.propellerShaftForwardOfSeal),
    heading("Intermediate shaft"),
    ...diameterRows("Required diameter", found.intermediateShaft),
  ];

  // lines: [{ ship, name, result }], the open ship first
  function show(container, lines, rule) {
    const [{ ship, name, result }, ...compared] = lines;
    const found = result.result;
    const parts = [element("p", { class: "muted" }, `${name}, ${rule.name}`)];
    if (found) {
      parts.push(heading("Smallest diameters allowed"),
        ...largeNumber(fixed(found.propellerShaftAft.diameterM * 1000, 1), "mm", "Propeller shaft, aft part"),
        ...largeNumber(fixed(found.intermediateShaft.diameterM * 1000, 1), "mm", "Intermediate shaft"));
    } else {
      parts.push(box("error", `No result. ${result.failure.text}`));
    }
    parts.push(...checks(found, ship.shaft.numbers), ...warningBoxes([
      ...result.warnings.map(({ text }) => text),
      ...compared.flatMap((line) => line.result.warnings.map(({ text }) => `${line.name}: ${text}`))]));
    if (found) parts.push(...loadRows(result.load, found), ...shaftRows(found));
    parts.push(element("p", { class: "muted" }, rule.edition));
    container.replaceChildren(...parts.filter(Boolean));
  }

  return { show };
})();
