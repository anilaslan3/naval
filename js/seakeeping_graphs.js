"use strict";
// The graphs of the Seakeeping page: the motions in regular waves, the spectrum of the sea, and the motions in
// the same sea from all sides.
globalThis.NavalWeb ??= {};

NavalWeb.seakeepingGraphs = (() => {
  const { fixed, input: inputText, withUnit } = NavalWeb.numberText;
  const { seriesColour, nearestIndex } = NavalWeb.chartScale;
  const { angle: angleText } = NavalWeb.stabilityTexts;
  const twoDecimals = (value) => fixed(value, 2);
  const threeDecimals = (value) => fixed(value, 3);

  // A graph over the heading: `motions` is the list in the headings, `read` gives its value, and `limit` the
  // key of the limit.
  const GRAPHS = [
    { id: "operators", text: "Heave and pitch response" },
    { id: "roll_response", text: "Roll response" },
    { id: "spectrum", text: "Wave spectrum" },
    { id: "roll_over_heading", text: "Roll over heading", overHeading: { name: "Roll, RMS", unit: "°", text: twoDecimals,
      motions: "rollMotions", read: ({ rollDeg }) => rollDeg.rms, limit: "largest_roll_rms_deg" } },
    { id: "pitch_over_heading", text: "Pitch over heading", overHeading: { name: "Pitch, RMS", unit: "°", text: twoDecimals,
      motions: "motions", read: ({ pitchDeg }) => pitchDeg.rms, limit: "largest_pitch_rms_deg" } },
    { id: "acceleration_over_heading", text: "Vertical acceleration over heading", overHeading: { name: "Vertical acceleration, RMS",
      unit: "g", text: threeDecimals, motions: "motions", read: ({ verticalAccelerationG }) => verticalAccelerationG.rms,
      limit: "largest_vertical_acceleration_rms_g" } },
  ];
  const isOverHeading = (graphId) => Boolean(GRAPHS.find(({ id }) => id === graphId).overHeading);

  const waveFrequencies = (waves) => waves.map(({ waveFrequencyRadPerS }) => waveFrequencyRadPerS);
  const nearest = (values, wanted) => (values.length === 0 ? null : values[nearestIndex(values, wanted)]);
  const emptyChart = (emptyText) => ({ chart: { xs: [], columns: [], emptyText } });

  // The marked points: the chosen ones, or the peak of the spectrum and the own heading of the ship
  const markedFrequency = ({ result }, chosen) =>
    nearest(waveFrequencies(result.waves), chosen ?? result.sea.peakFrequencyRadPerS);
  const markedRollFrequency = ({ roll }, chosen) =>
    nearest(waveFrequencies(roll.graphWaves), chosen ?? roll.peakFrequencyRadPerS);
  const markedHeading = ({ result }, headings, chosen) =>
    (headings ? nearest(headings.motions.map(({ waveHeadingDeg }) => waveHeadingDeg), chosen ?? result.sea.headingOnOneSideDeg) : null);

  // ---------------------------------------------------------------- over the frequency

  // waves: of the open ship. All compared ships have the same frequencies, because they are in the same sea.
  function overFrequency(waves, columns, markedX, unit, choose) {
    const xs = waveFrequencies(waves);
    const marked = xs.indexOf(markedX);
    return {
      chart: { xs, xLabel: "Wave frequency, rad/s", markedX, unit, choose,
        columns: columns.map((column) => ({ text: threeDecimals, ...column, markedValue: column.values[marked] ?? null })) },
      at: marked < 0 ? "" : `At ${threeDecimals(markedX)} rad/s, waves of ${fixed(waves[marked].waveLengthM, 1)} m`,
    };
  }

  function operatorColumns(lines) {
    const isComparison = lines.length > 1;
    return lines.filter(({ result }) => result.result).flatMap(({ name, colour, result: { result: { waves } } }) => {
      const heave = waves.map(({ heaveAmplitudeMPerM }) => heaveAmplitudeMPerM);
      const pitch = waves.map(({ pitchPerWaveSlope }) => pitchPerWaveSlope);
      return isComparison
        ? [{ name: `${name}, heave`, colour, values: heave }, { name: `${name}, pitch (dashed)`, colour, values: pitch, isDashed: true }]
        : [{ name: "Heave ÷ wave amplitude", colour: seriesColour(0), values: heave },
          { name: "Pitch ÷ wave slope", colour: seriesColour(1), values: pitch }];
    });
  }

  const rollColumns = (lines) => lines.filter(({ result }) => result.roll.hasResult).map(({ name, colour, result }) => ({
    name: lines.length > 1 ? name : "Roll ÷ wave slope", colour, values: result.roll.graphWaves.map(({ rollPerWaveSlope }) => rollPerWaveSlope),
  }));

  // -------------------------------------------------------------------- over the heading

  function overHeadingGraph(lines, graph, { headingsOf, limits, chosenHeadingDeg, chooseHeading }) {
    const [{ result: openShip }] = lines;
    const headings = headingsOf(openShip);
    const { name, unit, text, motions, read, limit } = graph.overHeading;
    if (!headings) return emptyChart("Calculating all headings…");
    if (headings.motions.length === 0) return emptyChart(headings.warnings.join(" "));
    if (headings[motions].length === 0) return emptyChart(`No roll result. ${openShip.roll.noResult?.text ?? headings.warnings.at(-1)}`);

    const markedX = markedHeading(openShip, headings, chosenHeadingDeg);
    const marked = headings.motions.findIndex(({ waveHeadingDeg }) => waveHeadingDeg === markedX);
    const columns = lines.filter(({ result }) => headingsOf(result)?.[motions].length > 0).map((line) => {
      const values = headingsOf(line.result)[motions].map(read);
      return { name: lines.length > 1 ? line.name : name, colour: line.colour, text, values, markedValue: values[marked] };
    });
    return {
      chart: {
        xs: headings.motions.map(({ waveHeadingDeg }) => waveHeadingDeg), xLabel: "Wave heading, ° (180 head)", markedX, unit, columns,
        choose: chooseHeading,
        reference: limits[limit] ? { value: limits[limit], text: `Limit: ${withUnit(inputText(limits[limit]), unit)}` } : null,
      },
      at: `At ${angleText(markedX)}°, ${headings.motions[marked].headingName}`,
    };
  }

  // ------------------------------------------------------------------------- show

  // The reason of a single ship stands in the empty graph and in the results.
  const notesOf = (lines) => lines.slice(1).flatMap(({ name, result: { failure, roll } }) => {
    if (failure) return [`${name}: ${failure.text}`];
    return roll.hasResult ? [] : [`${name}: No roll result. ${roll.noResult.text}`];
  });

  function chartOf(lines, graphId, view) {
    const [{ result: openShip }] = lines;
    const { result, roll, failure } = openShip;
    if (failure) return emptyChart(failure.text);
    if (isOverHeading(graphId)) return overHeadingGraph(lines, GRAPHS.find(({ id }) => id === graphId), view);
    if (graphId === "roll_response") {
      if (!roll.hasResult) return emptyChart(`No roll result. ${roll.noResult.text}`);
      return overFrequency(roll.graphWaves, rollColumns(lines), markedRollFrequency(openShip, view.chosenFrequency), "", view.chooseFrequency);
    }
    const markedX = markedFrequency(openShip, view.chosenFrequency);
    return graphId === "operators"
      ? overFrequency(result.waves, operatorColumns(lines), markedX, "", view.chooseFrequency)
      // All ships are in the same sea.
      : overFrequency(result.waves, [{ name: "Wave spectrum", colour: seriesColour(0), values: result.sea.spectralDensitiesM2S }],
        markedX, "m² s", view.chooseFrequency);
  }

  // lines: [{ name, colour, result }], the open ship first. view: { headingsOf(result), limits,
  // chosenFrequency, chosenHeadingDeg, chooseFrequency(value), chooseHeading(value) }, null: not chosen
  const graphOf = (lines, graphId, view) => ({
    ...chartOf(lines, graphId, view), notes: notesOf(lines), tables: NavalWeb.seakeepingTables.tablesOf(lines, view),
  });

  return { GRAPHS, isOverHeading, markedFrequency, markedHeading, graphOf };
})();
