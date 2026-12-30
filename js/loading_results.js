"use strict";
// The results of the Loading conditions page: GM and displacement of the shown condition, the criteria of all
// conditions, and the values of the shown one.
globalThis.NavalWeb ??= {};

NavalWeb.createLoadingResults = ({ freeSurfaceHint, exampleConditions }) => {
  const { element, box, nameValueRow, largeNumber, checkRow, warningBoxes } = NavalWeb.html;
  const { fixed } = NavalWeb.numberText;
  const { criteriaBox, freeTrimCheck } = NavalWeb.stabilityTexts;
  const { notMetCount } = NavalWeb.loadingGraphs;

  const heading = (text) => element("h2", {}, text);
  const metres = (lengthM) => `${fixed(lengthM, 3)} m`;
  const degrees = (angleDeg) => `${fixed(angleDeg, 1)}°`;

  const mainValues = (result) => [
    ...largeNumber(fixed(result.levers.initialMetacentricHeightM, 2), "m", "GM, corrected"),
    ...largeNumber(fixed(result.totals.displacementMassT, 0), "t", "Displacement"),
    criteriaBox(result.criteria.criteria.length, notMetCount(result)),
  ];

  // ------------------------------------------------------------------------ checks

  function conditionCheck({ name, result, noResult }) {
    if (!result) return checkRow("warning", `${name}: no result`, noResult.text);
    const metacentricHeight = `GM ${fixed(result.levers.initialMetacentricHeightM, 2)} m`;
    const notMet = result.criteria.criteria.filter(({ isSatisfied }) => !isSatisfied);
    return notMet.length === 0 ? checkRow("ok", `${name}: all criteria met`, metacentricHeight)
      : checkRow("warning", `${name}: ${notMet.length} not met`,
        [metacentricHeight, ...notMet.map(({ shortName, valueText, limitText }) => `${shortName}: ${valueText}, ${limitText}`)].join("\n"));
  }

  const isUnchangedExample = ({ conditions }) => JSON.stringify(conditions) === JSON.stringify(exampleConditions);

  // From loading_conditions.md and intact_stability_criteria.md of the core
  const methodNotes = (inputs) => [
    isUnchangedExample(inputs) ? checkRow("information", "Example conditions",
      "The weights and tanks of these conditions are made up for this program. They are not published values of this ship.") : null,
    checkRow("information", "Hull from the Hydrostatics page",
      "Its offsets and its two curve settings, flat deck. Length and water from Common."),
    checkRow("information", "Tanks", "Mass is volume × density. Free surface moment is density × inertia of the surface."),
    checkRow("information", "Inertia of a tank, IS Code Part B 3.1", freeSurfaceHint),
    checkRow("information", "Free surface correction", "Added to KG, so GZ falls by correction × sin(heel)."),
    inputs.choices.trim_while_heeling === "free" ? freeTrimCheck() : null,
    checkRow("information", "Not included", "Weather criterion, deck camber, superstructure, coamings."),
  ];

  // ------------------------------------------------------------------------ values

  const conditionRows = ({ totals, levers, displacementVolumeM3, draughtAftM, draughtForwardM, trimBySternM }) => [
    heading("This condition"),
    nameValueRow("Displacement, mass", `${fixed(totals.displacementMassT, 1)} t`),
    nameValueRow("Displacement, volume", `${fixed(displacementVolumeM3, 1)} m³`),
    nameValueRow("Draft aft", metres(draughtAftM)),
    nameValueRow("Draft forward", metres(draughtForwardM)),
    nameValueRow("Trim by the stern", metres(trimBySternM)),
    nameValueRow("LCG from aft perpendicular", metres(totals.lcgFromAftPerpendicularM)),
    nameValueRow("KG", metres(totals.verticalCentreOfGravityM)),
    nameValueRow("Free surface correction", metres(totals.freeSurfaceCorrectionM)),
    nameValueRow("KM, transverse", metres(levers.transverseMetacentreAboveKeelM)),
    nameValueRow("GM, corrected", metres(levers.initialMetacentricHeightM), "strong"),
    nameValueRow("Largest GZ", metres(levers.largestRightingLeverM)),
    nameValueRow("Angle of largest GZ", degrees(levers.heelAtLargestRightingLeverDeg)),
    nameValueRow("Resting heel", levers.heelAtRestDeg === null ? "-" : degrees(levers.heelAtRestDeg)),
  ];

  // cases: of all conditions. shown: the index of the one whose values are listed
  function show(container, shipName, inputs, cases, shown) {
    const each = cases[shown];
    const parts = [element("p", { class: "muted" }, each ? `${shipName}, ${each.name}` : shipName)];
    if (!each) parts.push(box("warning", "No loading condition yet. Add the light ship with \"+ Weight\"."));
    else if (each.result) parts.push(...mainValues(each.result));
    else parts.push(each.isWaitingForInputs ? box("warning", each.noResult.text) : box("error", `No result. ${each.noResult.text}`));
    parts.push(heading("Checks"), ...cases.map(conditionCheck), ...methodNotes(inputs));
    if (each?.result) parts.push(...warningBoxes(each.warnings.map(({ text }) => text)), ...conditionRows(each.result));
    container.replaceChildren(...parts.filter(Boolean));
  }

  return { show };
};
