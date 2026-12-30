"use strict";
// The tables of the Seakeeping page: the motions in the sea, in every regular wave, and at every heading.
globalThis.NavalWeb ??= {};

NavalWeb.seakeepingTables = (() => {
  const { fixed, input: inputText } = NavalWeb.numberText;
  const { angle: angleText } = NavalWeb.stabilityTexts;
  const TABLE_PARTS = [{ id: "motions", title: "Motions" }, { id: "waves", title: "Response operators" },
    { id: "headings", title: "Over heading" }];
  const twoDecimals = (value) => fixed(value, 2);
  const threeDecimals = (value) => fixed(value, 3);

  const missing = (count, reason) => Array.from({ length: count }, () => ({ text: "-", note: reason }));
  // limit: null or 0 for a motion without a limit
  const isAbove = ({ rms }, limit) => Boolean(limit) && rms > limit;

  // ----------------------------------------------------------------------- motions

  // key: of the motion in the result, or of roll when isRoll. Roll is a calculation of its own.
  const MOTIONS = [
    { name: "Roll, °", key: "rollDeg", isRoll: true, limit: "largest_roll_rms_deg" },
    { name: "Heave, m", key: "heaveM" },
    { name: "Pitch, °", key: "pitchDeg", limit: "largest_pitch_rms_deg" },
    { name: "Vertical motion, m", key: "verticalMotionM" },
    { name: "Vertical velocity, m/s", key: "verticalVelocityMPerS" },
    { name: "Vertical acceleration, m/s²", key: "verticalAccelerationMPerS2" },
    { name: "Vertical acceleration, g", key: "verticalAccelerationG", limit: "largest_vertical_acceleration_rms_g" },
    { name: "Lateral acceleration, g", key: "lateralAccelerationG", isRoll: true, limit: "largest_lateral_acceleration_rms_g" },
  ];

  function statisticsOf({ result, roll, failure }, { key, isRoll }) {
    if (isRoll) return roll.hasResult ? { motion: roll.motions[key] } : { reason: roll.noResult.text };
    return result ? { motion: result.motions[key] } : { reason: failure.text };
  }

  function motionsNote(lines) {
    const [{ result: { result, failure } }] = lines;
    if (failure) return failure.text;
    return `Amplitudes from the mean position. The vertical motions are at the point ${fixed(result.pointFromAftPerpendicularM, 1)
    } m from the aft perpendicular${lines.length > 1 ? ", for another ship at its own point." : "."}`;
  }

  function motionsTable(lines, limits) {
    const [{ ship, result: openShip }] = lines;
    const isComparison = lines.length > 1;
    const note = motionsNote(lines);
    if (!isComparison && !openShip.result) return { note };
    const cellsOf = ({ result }, row) => {
      const { motion, reason } = statisticsOf(result, row);
      if (!motion) return missing(isComparison ? 1 : 4, reason);
      const rms = { text: threeDecimals(motion.rms), hasWarning: isAbove(motion, limits[row.limit]) };
      if (isComparison) return [rms];
      return [rms, { text: threeDecimals(motion.significantAmplitude) }, { text: threeDecimals(motion.mostProbableLargestAmplitude) },
        { text: motion.zeroCrossingPeriodS > 0 ? twoDecimals(motion.zeroCrossingPeriodS) : "-" }];
    };
    return {
      note,
      headings: ["Motion", ...(isComparison ? [...lines.map(({ name }) => `${name}, RMS`), "Limit"]
        : ["RMS", "Significant amplitude", `Largest in ${inputText(ship.seakeeping.numbers.duration_hours)} h`,
          "Zero-crossing period, s", "Limit of RMS"])],
      rows: MOTIONS.map((row) => ({
        name: row.name,
        cells: [...lines.flatMap((line) => cellsOf(line, row)), { text: limits[row.limit] ? inputText(limits[row.limit]) : "-" }],
      })),
    };
  }

  // ---------------------------------------------------------------- response operators

  const OVERTAKING = "The ship overtakes these waves.";
  const SAME_SPEED = "The ship moves with these waves and never meets the next one.";

  function encounterCell({ encounterPeriodS, isOvertaken }) {
    if (!Number.isFinite(encounterPeriodS)) return { text: "-", note: SAME_SPEED };
    return { text: twoDecimals(encounterPeriodS), note: isOvertaken ? OVERTAKING : "", hasWarning: isOvertaken };
  }

  function wavesTable(lines, markedRadPerS, chooseFrequency) {
    const [{ result: { result } }] = lines;
    if (!result) return {};
    const isComparison = lines.length > 1;
    // Compared ships are calculated at the same frequencies.
    const responses = ({ result: { result: own, roll, failure } }, i) => {
      if (!own) return missing(3, failure.text);
      const wave = own.waves[i];
      const note = isComparison && wave.isOvertaken ? OVERTAKING : "";
      return [{ text: threeDecimals(wave.heaveAmplitudeMPerM), note }, { text: threeDecimals(wave.pitchPerWaveSlope), note },
        roll.hasResult ? { text: threeDecimals(roll.tableWaves[i].rollAmplitudeDegPerM), note } : { text: "-", note: roll.noResult.text }];
    };
    return {
      note: "Motion of the ship in a regular wave of each frequency. An amber encounter period: the ship overtakes the waves.",
      headings: ["Frequency, rad/s", "Wave period, s", "Wave length, m", ...(isComparison
        ? lines.flatMap(({ name }) => [`${name}, heave`, `${name}, pitch`, `${name}, roll, °/m`])
        : ["Wave length ÷ LPP", "Encounter period, s", "Heave ÷ amplitude", "Pitch ÷ wave slope", "Roll, °/m"])],
      rows: result.waves.map((wave, i) => ({
        name: threeDecimals(wave.waveFrequencyRadPerS), isMarked: wave.waveFrequencyRadPerS === markedRadPerS,
        onChoose: () => chooseFrequency(wave.waveFrequencyRadPerS), chooseText: `Show ${threeDecimals(wave.waveFrequencyRadPerS)} rad/s`,
        cells: [{ text: twoDecimals(wave.wavePeriodS) }, { text: fixed(wave.waveLengthM, 1) },
          ...(isComparison ? [] : [{ text: twoDecimals(wave.waveLengthPerShipLength) }, encounterCell(wave)]),
          ...lines.flatMap((line) => responses(line, i))],
      })),
    };
  }

  // --------------------------------------------------------------------- over heading

  function headingsTable(lines, { headingsOf, limits, chooseHeading }, markedDeg) {
    const [{ result: openShip }] = lines;
    const headings = headingsOf(openShip);
    if (openShip.failure) return { note: openShip.failure.text };
    if (!headings) return { note: "Calculating all headings…" };
    const isComparison = lines.length > 1;
    const rmsCell = (motion, limit) => ({ text: threeDecimals(motion.rms), hasWarning: isAbove(motion, limits[limit]) });
    const cellsOf = ({ result }, i) => {
      const own = headingsOf(result);
      const motions = own?.motions[i];
      if (!motions) return missing(4, result.failure?.text ?? "Not calculated yet.");
      const roll = own.rollMotions[i];
      const rollCell = (key, limit) => (roll ? rmsCell(roll[key], limit) : { text: "-", note: result.roll.noResult?.text });
      return [
        rollCell("rollDeg", "largest_roll_rms_deg"),
        ...(isComparison ? [] : [rmsCell(motions.heaveM)]),
        rmsCell(motions.pitchDeg, "largest_pitch_rms_deg"),
        ...(isComparison ? [] : [rmsCell(motions.verticalMotionM)]),
        rmsCell(motions.verticalAccelerationG, "largest_vertical_acceleration_rms_g"),
        rollCell("lateralAccelerationG", "largest_lateral_acceleration_rms_g")];
    };
    return {
      note: "RMS of the motions in the same sea from all sides. Amber: above a limit of this page.",
      headings: ["Wave heading, °", ...(isComparison
        ? lines.flatMap(({ name }) => [`${name}, roll, °`, `${name}, pitch, °`, `${name}, vertical acc., g`, `${name}, lateral acc., g`])
        : ["Roll, °", "Heave, m", "Pitch, °", "Vertical motion, m", "Vertical acc., g", "Lateral acc., g"])],
      rows: headings.motions.map(({ waveHeadingDeg }, i) => {
        const cells = lines.flatMap((line) => cellsOf(line, i));
        return {
          name: angleText(waveHeadingDeg), cells, isMarked: waveHeadingDeg === markedDeg,
          hasWarning: !isComparison && cells.some(({ hasWarning }) => hasWarning),
          onChoose: () => chooseHeading(waveHeadingDeg), chooseText: `Show ${angleText(waveHeadingDeg)} degrees`,
        };
      }),
    };
  }

  // view: as in seakeeping_graphs.js
  function tablesOf(lines, view) {
    const [{ result: openShip }] = lines;
    const { markedFrequency, markedHeading } = NavalWeb.seakeepingGraphs;
    const markedRadPerS = openShip.result ? markedFrequency(openShip, view.chosenFrequency) : null;
    return {
      motions: motionsTable(lines, view.limits),
      waves: wavesTable(lines, markedRadPerS, view.chooseFrequency),
      headings: headingsTable(lines, view, openShip.result ? markedHeading(openShip, view.headingsOf(openShip), view.chosenHeadingDeg) : null),
    };
  }

  return { TABLE_PARTS, tablesOf };
})();
