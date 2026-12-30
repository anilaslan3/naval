"use strict";
// The results of the Seakeeping page: roll and vertical acceleration, the limits, checks, and all values.
globalThis.NavalWeb ??= {};

NavalWeb.seakeepingResults = (() => {
  const { element, box, nameValueRow, largeNumber, checkRow, warningBoxes } = NavalWeb.html;
  const { fixed, input: inputText, speed, volume } = NavalWeb.numberText;
  const { angle: angleText } = NavalWeb.stabilityTexts;
  const MOST_DECIMALS = 6;

  const heading = (text) => element("h2", {}, text);
  const muted = (text) => element("p", { class: "muted" }, text);
  const metres = (lengthM) => `${fixed(lengthM, 2)} m`;
  const seconds = (timeS) => `${fixed(timeS, 2)} s`;

  const mainValues = ({ result, roll }) => [
    ...(roll.hasResult ? largeNumber(fixed(roll.motions.rollDeg.rms, 2), "°", "Roll, RMS")
      : [...largeNumber("-", "", "Roll, RMS"), muted(roll.noResult.text)]),
    ...largeNumber(fixed(result.motions.verticalAccelerationG.rms, 3), "g", "Vertical acceleration at the point, RMS"),
  ];

  // ------------------------------------------------------------------------ checks

  function limitCheck(name, { rms }, limit, unit, usualDecimals) {
    if (!limit) return null;
    const isAbove = rms > limit;
    // A value just above the limit must not look like the limit.
    let decimals = usualDecimals;
    while (decimals < MOST_DECIMALS && (Number(rms.toFixed(decimals)) > limit) !== isAbove) decimals += 1;
    return checkRow(isAbove ? "warning" : "ok", `${name} ${isAbove ? "above" : "within"} the limit`,
      `${fixed(rms, decimals)}${unit}, limit ${inputText(limit)}${unit} (RMS), set on this page`);
  }

  function limitChecks({ result, roll }, limits) {
    if (!result) return [];
    const { pitchDeg, verticalAccelerationG } = result.motions;
    return [
      roll.hasResult ? limitCheck("Roll", roll.motions.rollDeg, limits.largest_roll_rms_deg, "°", 2)
        : checkRow("warning", "No roll result", roll.noResult.text),
      limitCheck("Pitch", pitchDeg, limits.largest_pitch_rms_deg, "°", 2),
      limitCheck("Vertical acceleration", verticalAccelerationG, limits.largest_vertical_acceleration_rms_g, " g", 3),
      roll.hasResult ? limitCheck("Lateral acceleration", roll.motions.lateralAccelerationG, limits.largest_lateral_acceleration_rms_g, " g", 3)
        : null,
    ];
  }

  // From sea_state_motions.md, strip_theory.md and roll_motion.md of the core
  const methodNotes = ({ ship, result: { roll, isExampleCase } }) => [
    checkRow("warning", "Not validated", "No published example was found for the motions in a sea state, or for roll in waves. Heave "
      + "and pitch in regular waves were compared with a Wigley model in head waves: near resonance heave is up to 35 % high and pitch "
      + "30 % low to 78 % high."),
    isExampleCase ? checkRow("information", "A made-up case", "The hull is the published SL-7. Its speed and bilge keels here, the sea "
      + "and the course are not from a publication.") : null,
    checkRow("information", "Roll, heave and pitch", "Linear theory in long-crested waves. Roll is calculated on its own. Sway and yaw "
      + "are not calculated."),
    checkRow("information", "Lateral acceleration", "From roll only, with the part of gravity along the deck."),
    roll.ship?.isDampingEstimated ? checkRow("information", "Roll response", `The graph and the table are for waves of ${
      inputText(ship.seakeeping.numbers.wave_amplitude_m)} m amplitude, because the damping grows with the roll.`) : null,
    checkRow("information", "Not included", "Parametric roll, added resistance, slamming, deck wetness."),
  ];

  // The warnings of the open ship, then those of its other headings and of the compared ships
  function allWarnings(lines, headings) {
    const [{ result: { warnings } }, ...others] = lines;
    const own = warnings.map(({ text }) => text);
    return [...own, ...(headings?.warnings ?? []).filter((text) => !own.includes(text)).map((text) => `Over heading: ${text}`),
      ...others.flatMap(({ name, result }) => result.warnings.map(({ text }) => `${name}: ${text}`))];
  }

  // ------------------------------------------------------------------------ values

  function seaRows({ ship: { seakeeping: { numbers, choices } }, result: { result: { sea, motions } } }) {
    const isJonswap = choices.spectrum === "jonswap";
    return [
      heading("Sea and course"),
      nameValueRow("Spectrum", isJonswap ? "JONSWAP" : "Bretschneider"),
      isJonswap ? nameValueRow("Peak factor", inputText(numbers.peak_enhancement_factor), "muted") : null,
      nameValueRow("Significant wave height", metres(numbers.significant_wave_height_m)),
      nameValueRow("Peak period", seconds(numbers.peak_period_s)),
      nameValueRow("Mean period T1", seconds(sea.meanPeriodS)),
      nameValueRow("Zero-crossing period", seconds(sea.zeroCrossingPeriodS)),
      nameValueRow("Wave heading", `${angleText(motions.waveHeadingDeg)}°, ${motions.headingName}`),
      // The core gives 0 when the ship moves with the waves of the peak.
      nameValueRow("Encounter period at the peak", sea.encounterPeriodAtPeakS > 0 ? seconds(sea.encounterPeriodAtPeakS) : "-"),
    ];
  }

  function shipRows({ result: { ship }, roll }, speedKnots) {
    return [
      heading("Ship"),
      nameValueRow("Speed", `${speed(speedKnots)} kn`),
      nameValueRow("Froude number", fixed(ship.froudeNumber, 3)),
      nameValueRow("Displacement volume", `${volume(ship.displacementVolumeM3)} m³`),
      nameValueRow("Displacement", `${fixed(ship.displacementMassT, 1)} t`),
      muted("Both from the offsets"),
      nameValueRow("Centre of gravity from AP", metres(ship.lcgFromAftPerpendicularM)),
      nameValueRow("Pitch radius of gyration", metres(ship.pitchRadiusOfGyrationM)),
      ...(roll.hasResult ? [
        nameValueRow("KM of the hull", metres(roll.ship.metacentreAboveBaselineM)),
        nameValueRow("KG", metres(roll.ship.verticalCentreOfGravityM)),
        nameValueRow("GM", metres(roll.ship.metacentricHeightM)),
        nameValueRow("Roll radius of gyration", metres(roll.ship.rollRadiusOfGyrationM)),
        nameValueRow("Natural roll period", seconds(roll.ship.naturalRollPeriodS)),
        nameValueRow(roll.ship.isDampingEstimated ? "Roll damping in this sea" : "Roll damping",
          `${fixed(roll.motions.dampingPercentOfCritical, 2)} % of critical`)] : []),
      nameValueRow("Natural heave period", seconds(ship.naturalHeavePeriodS)),
      nameValueRow("Natural pitch period", seconds(ship.naturalPitchPeriodS)),
    ];
  }

  function motionRows({ result: { motions, pointFromAftPerpendicularM }, roll }) {
    const rows = (name, { rms, significantAmplitude }, decimals, unit) => [
      nameValueRow(`${name}, RMS`, `${fixed(rms, decimals)}${unit}`),
      nameValueRow("Significant amplitude", `${fixed(significantAmplitude, decimals)}${unit}`, "muted")];
    return [
      heading("Motions"),
      ...(roll.hasResult ? rows("Roll", roll.motions.rollDeg, 2, "°") : []),
      ...rows("Heave", motions.heaveM, 2, " m"),
      ...rows("Pitch", motions.pitchDeg, 2, "°"),
      muted(`At the point ${metres(pointFromAftPerpendicularM)} from the aft perpendicular:`),
      ...rows("Vertical motion", motions.verticalMotionM, 2, " m"),
      ...rows("Vertical velocity", motions.verticalVelocityMPerS, 2, " m/s"),
      ...rows("Vertical acceleration", motions.verticalAccelerationMPerS2, 2, " m/s²"),
      ...(roll.hasResult ? [muted(`At ${metres(roll.pointHeightAboveBaselineM)} above the baseline:`),
        ...rows("Lateral acceleration", roll.motions.lateralAccelerationG, 3, " g")] : []),
    ];
  }

  // lines: [{ ship, name, result }], the open ship first. headings: its motions at all headings, or undefined
  function show(container, lines, { headings, limits, speedKnots }) {
    const [line] = lines;
    const { result: { result, failure, isWaitingForInputs } } = line;
    const parts = [muted(`${line.name}, strip theory`)];
    if (result) parts.push(...mainValues(line.result));
    else parts.push(isWaitingForInputs ? box("warning", failure.text) : box("error", `No result. ${failure.text}`));
    parts.push(heading("Checks"), ...limitChecks(line.result, limits), ...methodNotes(line), ...warningBoxes(allWarnings(lines, headings)));
    if (result) parts.push(...seaRows(line), ...shipRows(line.result, speedKnots), ...motionRows(line.result));
    container.replaceChildren(...parts.filter(Boolean));
  }

  return { show };
})();
