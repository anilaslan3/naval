"use strict";
// The results of the Stability page: GM and the largest GZ, the criteria, checks, and all values.
globalThis.NavalWeb ??= {};

NavalWeb.stabilityResults = (() => {
  const { element, box, nameValueRow, largeNumber, checkRow, warningBoxes } = NavalWeb.html;
  const { fixed } = NavalWeb.numberText;
  const { angle: angleText, criteriaBox, freeTrimCheck } = NavalWeb.stabilityTexts;
  const { shownCriteria } = NavalWeb.stabilityGraphs;
  const LARGEST_DRAFT_DIFFERENCE_PERCENT = 2;
  const SMALLEST_LENGTH_OF_THE_CODE_M = 24;

  const heading = (text) => element("h2", {}, text);
  const metres = (lengthM) => `${fixed(lengthM, 3)} m`;
  const degrees = (angleDeg) => `${fixed(angleDeg, 1)}°`;
  const area = (areaMRad) => `${fixed(areaMRad, 3)} m rad`;
  // At half the length between perpendiculars
  const uprightDraughtM = ({ levers }) => levers.curve[0].draughtOnCentrelineM;
  const lastAngleText = ({ levers }) => `Above ${angleText(levers.curve.at(-1).heelDeg)}°`;

  function mainValues(result) {
    const { levers, criteria, noCriteria } = result;
    const shown = shownCriteria(result);
    return [
      ...largeNumber(fixed(levers.initialMetacentricHeightM, 2), "m", "Initial GM"),
      ...largeNumber(fixed(levers.largestRightingLeverM, 2), "m",
        `Largest GZ, at ${degrees(levers.heelAtLargestRightingLeverDeg)}${criteria?.isHeelAtLargestLeverEstimated ? ", estimated" : ""}`),
      criteria ? criteriaBox(shown.length, shown.filter(({ isSatisfied }) => !isSatisfied).length)
        : box("error", `No criteria. ${noCriteria.text}`),
    ];
  }

  // ------------------------------------------------------------------------ checks

  // Only what the two criteria themselves do not say
  function weatherCheck({ state, reason }) {
    const title = { not_given: "Weather criterion not checked", no_result: "Weather criterion: no result",
      no_angle_of_rest: "Weather criterion not met" }[state];
    return title ? checkRow(state === "not_given" ? "information" : "warning", title, reason.text) : null;
  }

  function draftCheck(result, values) {
    const inCommonM = 0.5 * (values.draught_forward_m + values.draught_aft_m);
    const uprightM = uprightDraughtM(result);
    const fits = Math.abs(uprightM - inCommonM) <= 0.01 * LARGEST_DRAFT_DIFFERENCE_PERCENT * inCommonM;
    const drafts = `Mean draft ${fixed(inCommonM, 2)} m in Common, ${fixed(uprightM, 2)} m from the displacement.`;
    return fits ? checkRow("ok", "The drafts in Common fit the displacement", drafts)
      : checkRow("warning", "The drafts in Common do not fit the displacement", `${drafts} The displacement is used.`);
  }

  function restingHeelCheck({ levers }, transverseCentreM) {
    const { heelAtRestDeg, curve } = levers;
    if (heelAtRestDeg === null) {
      return checkRow("warning", "No resting heel", `GZ is not positive at any angle up to ${angleText(curve.at(-1).heelDeg)}°.`);
    }
    if (heelAtRestDeg === 0) return null;
    const restsAt = `Rests at ${degrees(heelAtRestDeg)} of heel`;
    return transverseCentreM !== 0
      ? checkRow("information", restsAt, `The centre of gravity is ${fixed(Math.abs(transverseCentreM), 2)
      } m off the centreline. Heel is taken towards that side.`)
      : checkRow("warning", restsAt, "The ship does not stay upright: GM is not positive.");
  }

  function checks({ ship, result }, values) {
    const { levers, weather, heldTrimWarning } = result;
    const rows = shownCriteria(result).filter(({ hasNumbers }) => hasNumbers).map(({ name, valueText, limitText, isSatisfied }) =>
      checkRow(isSatisfied ? "ok" : "warning", `${name}: ${valueText}`, `${isSatisfied ? "Met" : "Not met"}, ${limitText}`));
    if (levers) {
      rows.push(weatherCheck(weather), draftCheck(result, values),
        heldTrimWarning ? checkRow("warning", "Trim is held while heeling", heldTrimWarning) : null,
        ship.stability.choices.trim_while_heeling === "free" ? freeTrimCheck() : null,
        restingHeelCheck(result, ship.stability.numbers.transverse_centre_of_gravity_m),
        values.length_between_perpendiculars_m < SMALLEST_LENGTH_OF_THE_CODE_M
          ? checkRow("information", "Length below 24 m", "The Code is written for ships of 24 m and longer.") : null);
    }
    // From righting_levers.md and intact_stability_criteria.md of the core
    const { offsets } = ship.hydrostatics;
    rows.push(checkRow("information", "Angle of largest GZ: not validated", "There is no published example for this angle."),
      checkRow("information", "Not included", "Deck camber, superstructure, coamings."),
      checkRow("information", "Hull from the Hydrostatics page",
        `${NavalWeb.hullOffsets.stationCount(offsets)} stations and the two curve settings, flat deck.`));
    return rows;
  }

  // ------------------------------------------------------------------------ values

  function conditionRows({ ship, result }, values) {
    const { levers } = result;
    const { free_surface_correction_m: correctionM, transverse_centre_of_gravity_m: transverseCentreM } = ship.stability.numbers;
    return [
      heading("Condition"),
      nameValueRow("Displacement, volume", `${fixed(values.displacement_volume_m3, 1)} m³`),
      nameValueRow("Displacement, mass", `${fixed(levers.displacementMassT, 1)} t`),
      nameValueRow("Upright draft at midship", metres(uprightDraughtM(result))),
      nameValueRow("Trim, aft minus fore", metres(levers.draughtAftM - levers.draughtForwardM)),
      nameValueRow("LCG from aft perpendicular", metres(levers.lcgFromAftPerpendicularM)),
      nameValueRow("KB", metres(levers.verticalCentreOfBuoyancyM)),
      nameValueRow("BM, transverse", metres(levers.transverseMetacentricRadiusM)),
      nameValueRow("KM, transverse", metres(levers.transverseMetacentreAboveKeelM)),
      nameValueRow("KG", metres(values.vertical_centre_of_gravity_m)),
      nameValueRow("Free surface correction", metres(correctionM)),
      nameValueRow("Centre of gravity from centreline", metres(transverseCentreM)),
      nameValueRow("GM, corrected", metres(levers.initialMetacentricHeightM), "strong"),
    ];
  }

  function curveRows(result) {
    const { levers, criteria, leverAt30DegM } = result;
    // Without an angle GZ is either still positive at the last angle, or it never was.
    const isPositiveAtTheEnd = levers.curve.at(-1).rightingLeverM > 0;
    const orElse = (angleDeg, text) => (angleDeg === null ? text : degrees(angleDeg));
    const upper = criteria && `${angleText(criteria.upperAngleDeg)}°`;
    return [
      heading("GZ curve"),
      nameValueRow("Largest GZ", metres(levers.largestRightingLeverM)),
      nameValueRow("Angle of largest GZ", degrees(levers.heelAtLargestRightingLeverDeg)),
      nameValueRow("GZ at 30°", metres(leverAt30DegM)),
      nameValueRow("Angle of vanishing stability", orElse(levers.angleOfVanishingStabilityDeg, isPositiveAtTheEnd ? lastAngleText(result) : "-")),
      nameValueRow("Resting heel", orElse(levers.heelAtRestDeg, "-")),
      nameValueRow("Deck edge goes under at", orElse(levers.heelAtDeckEdgeImmersionDeg, lastAngleText(result))),
      ...(criteria ? [
        nameValueRow("Area, 0° to 30°", area(criteria.areaTo30DegMRad)),
        nameValueRow(`Area, 0° to ${upper}`, area(criteria.areaToUpperAngleMRad)),
        criteria.upperAngleDeg > 30 ? nameValueRow(`Area, 30° to ${upper}`, area(criteria.areaBetweenMRad)) : null,
      ] : []),
    ];
  }

  const windRows = (weather) => [
    heading("Wind and rolling"),
    nameValueRow("Heel in steady wind", degrees(weather.heelUnderSteadyWindDeg)),
    nameValueRow("Roll to windward", degrees(weather.rollAngleDeg)),
    nameValueRow(weather.isRollPeriodFromTheFormula ? "Roll period, from the formula" : "Roll period", `${fixed(weather.rollPeriodS, 1)} s`),
    nameValueRow("Area a", area(weather.areaAMRad)),
    nameValueRow("Area b", area(weather.areaBMRad)),
    nameValueRow("b ÷ a", weather.areaRatioText, "strong"),
  ];

  // lines: [{ ship, name, result }], the open ship first. values: its Common values on this page
  function show(container, lines, values) {
    const [line, ...compared] = lines;
    const { name, result } = line;
    const { levers, failure, weather } = result;
    const parts = [element("p", { class: "muted" }, `${name}, IMO 2008 IS Code`)];
    if (levers) parts.push(...mainValues(result));
    else parts.push(result.isWaitingForInputs ? box("warning", failure.text) : box("error", `No result. ${failure.text}`));
    parts.push(heading("Checks"), ...checks(line, values), ...warningBoxes([
      ...result.warnings.map(({ text }) => text),
      ...compared.flatMap((each) => [
        // Checks says it for the open ship already.
        ...(each.result.heldTrimWarning && !result.heldTrimWarning ? [each.result.heldTrimWarning] : []),
        ...each.result.warnings.map(({ text }) => text)].map((text) => `${each.name}: ${text}`))]));
    if (levers) parts.push(...conditionRows(line, values), ...curveRows(result));
    if (weather.state === "calculated") parts.push(...windRows(weather.result));
    container.replaceChildren(...parts.filter(Boolean));
  }

  return { show };
})();
