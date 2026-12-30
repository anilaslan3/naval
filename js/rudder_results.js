"use strict";
// The result of the Rudder page: the stock diameter and the rudder force, checks and area guides.
globalThis.NavalWeb ??= {};

NavalWeb.rudderResults = (() => {
  const { element, box, nameValueRow, largeNumber, checkRow, warningBoxes } = NavalWeb.html;
  const { fixed } = NavalWeb.numberText;
  const { isAsternGoverning } = NavalWeb.rudderGraphs;

  const heading = (text) => element("h2", {}, text);
  const millimetres = (lengthM, decimals = 1) => `${fixed(lengthM * 1000, decimals)} mm`;
  const kilonewtons = (forceN) => `${fixed(forceN / 1000, 1)} kN`;
  const kilonewtonMetres = (momentNM) => `${fixed(momentNM / 1000, 1)} kNm`;
  const percent = (ratio) => `${fixed(ratio * 100, 2)} %`;

  const mainValues = (found, hasBending) => [
    ...largeNumber(fixed(found.stockDiameterM * 1000, 1), "mm",
      `Smallest stock diameter, ${isAsternGoverning(found) ? "astern" : "ahead"}, ${hasBending ? "with bending" : "torque only"}`),
    ...largeNumber(fixed(found.ahead.forceN / 1000, 1), "kN", "Rudder force, ahead"),
  ];

  // ------------------------------------------------------------------------ checks

  function stockChecks({ result: found, hasBending, areaOfPartsM2, doPartsNotAddUp }, chosenDiameterMm) {
    const rows = [];
    if (found) {
      const isSufficient = found.isChosenStockDiameterSufficient;
      if (isSufficient !== null) {
        // Two decimals: 419.9 mm is too small when 419.93 mm is required.
        rows.push(checkRow(isSufficient ? "ok" : "warning", `My stock diameter ${fixed(chosenDiameterMm, 2)} mm`,
          `Required ${millimetres(found.stockDiameterM, 2)}`));
      }
      if (!hasBending) {
        rows.push(checkRow("warning", "Bending not included",
          "The diameter is enough only where the stock carries torque alone: above the bearings, at the tiller."));
      }
      if (found.ahead.isSmallestTorqueUsed) {
        rows.push(checkRow("information", "Smallest torque of the rule used ahead", "The lever is 0.1 of the mean breadth."));
      }
    }
    if (areaOfPartsM2 !== null) {
      const sum = `Together ${fixed(areaOfPartsM2, 2)} m²`;
      if (doPartsNotAddUp) rows.push(checkRow("warning", "The two parts do not add up to the rudder area", sum));
      else if (found) rows.push(checkRow("ok", "The two parts add up to the rudder area", sum));
    }
    return rows;
  }

  function areaChecks(area) {
    if (!area || area.ownAreaRatio === null) return [];
    const row = (name, isAbove, guideRatio) => checkRow(isAbove ? "ok" : "warning",
      `Rudder area ${isAbove ? "above" : "below"} the guide of ${name}`,
      `${percent(area.ownAreaRatio)} of L x T, guide ${percent(guideRatio)}. A recommendation, not a requirement.`);
    return [row("DNV 2000", area.isOwnAreaAboveDnv, area.dnvAreaRatio),
      row("Türk Loydu 2017", area.isOwnAreaAboveTurkLoydu, area.turkLoyduAreaRatio)];
  }

  // ------------------------------------------------------------------------ values

  const rudderRows = (found) => [
    heading("Rudder"),
    nameValueRow("Aspect ratio", fixed(found.aspectRatio, 3)),
    nameValueRow("K1, aspect ratio", fixed(found.aspectRatioFactor, 4)),
    nameValueRow("K3, position", fixed(found.positionFactor, 2)),
    nameValueRow("Mean breadth", `${fixed(found.meanBreadthM, 3)} m`),
    nameValueRow("Yield strength used", `${fixed(found.usedYieldStrengthPa / 1e6, 0)} N/mm²`),
    nameValueRow("k, steel of the stock", fixed(found.materialFactor, 3)),
    found.bendingLeverM > 0 ? nameValueRow("Bending lever", `${fixed(found.bendingLeverM, 3)} m`) : null,
    nameValueRow("Design torque", kilonewtonMetres(found.designTorqueNM), "strong"),
    nameValueRow("Stock for torque", millimetres(found.stockDiameterForTorqueM), "strong"),
  ];

  const directionRows = (title, direction, hasBending) => [
    heading(title),
    nameValueRow("Speed used", `${fixed(direction.speedKnots, 2)} kn`),
    nameValueRow("K2, profile", fixed(direction.profileFactor, 2)),
    nameValueRow("Rudder force", kilonewtons(direction.forceN)),
    ...direction.parts.map(({ forceN, leverM }, i) => nameValueRow(i === 0 ? "Beside the horn" : "Below the horn",
      `${kilonewtons(forceN)}, lever ${fixed(leverM, 3)} m`, "muted")),
    nameValueRow("Lever", `${fixed(direction.leverM, 3)} m`),
    nameValueRow("Rudder torque", kilonewtonMetres(direction.torqueNM)),
    nameValueRow("Stock for torque", millimetres(direction.stockDiameterForTorqueM)),
    ...(hasBending ? [nameValueRow("Bending moment", kilonewtonMetres(direction.bendingMomentNM)),
      nameValueRow("Stock with bending", millimetres(direction.stockDiameterM))] : []),
  ];

  function areaGuides({ area, areaFailure }) {
    if (!area) return [heading("Area guides"), element("p", { class: "muted" }, areaFailure.text)];
    return [
      heading("Area guides"),
      nameValueRow("L x T", `${fixed(area.lateralAreaM2, 1)} m²`),
      area.ownAreaRatio === null ? null : nameValueRow("Own rudder", percent(area.ownAreaRatio)),
      nameValueRow("DNV 2000, all rudders", `${fixed(area.dnvTotalAreaM2, 2)} m²`),
      nameValueRow("Share of L x T", percent(area.dnvAreaRatio), "muted"),
      nameValueRow("Türk Loydu 2017, each rudder", `${fixed(area.turkLoyduAreaPerRudderM2, 2)} m²`),
      nameValueRow("Share of L x T", percent(area.turkLoyduAreaRatio), "muted"),
      nameValueRow("c1, c2, c3, c4", area.turkLoyduFactors.map((factor) => fixed(factor, 1)).join(", "), "muted"),
    ];
  }

  // lines: [{ ship, name, result }], the open ship first
  function show(container, lines) {
    const [{ ship, name, result }, ...compared] = lines;
    const { result: found, hasBending } = result;
    const parts = [element("p", { class: "muted" }, `${name}, IACS UR S10`)];
    if (found) parts.push(...mainValues(found, hasBending));
    else if (result.isWaitingForInputs) parts.push(box("warning", result.failure.text));
    else parts.push(box("error", `No result. ${result.failure.text}`));
    parts.push(heading("Checks"), ...stockChecks(result, ship.rudder.numbers.chosen_stock_diameter_mm), ...areaChecks(result.area),
      checkRow("information", "Validated: the rudder force ahead only",
        "Torque, diameters, steel factor, bending and both area guides have no published example."),
      checkRow("information", "Not included", "Plating, pintles, couplings, steering gear, ice class."),
      ...warningBoxes([...result.warnings.map(({ text }) => text),
        ...compared.flatMap((line) => line.result.warnings.map(({ text }) => `${line.name}: ${text}`))]));
    if (found) {
      parts.push(...rudderRows(found), ...directionRows("Ahead", found.ahead, hasBending),
        ...directionRows("Astern", found.astern, hasBending));
    }
    parts.push(...areaGuides(result));
    container.replaceChildren(...parts.filter(Boolean));
  }

  return { show };
})();
