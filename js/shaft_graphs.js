"use strict";
// The graphs and tables of the Shaft page: the required diameters over one of the inputs.
globalThis.NavalWeb ??= {};

NavalWeb.shaftGraphs = (() => {
  const { fixed, power } = NavalWeb.numberText;
  const { seriesColour } = NavalWeb.chartScale;
  const GRAPHS = [
    { id: "shaft_speed", text: "Shaft speed", heading: "Shaft speed, rpm", unit: "rpm", xText: (x) => fixed(x, 1) },
    { id: "power", text: "Power", axis: "Power per shaft", heading: "Power per shaft, kW", unit: "kW", xText: power },
    { id: "tensile_strength", text: "Tensile strength", heading: "Strength, N/mm²", unit: "N/mm²", xText: (x) => fixed(x, 0) },
  ];
  const diameterText = (diameterMm) => fixed(diameterMm, 1);

  // The parts of the two shafts, with the warnings about that shaft
  const part = (name, member, warnings) => ({
    name, read: ({ result }) => result && result[member].diameterM * 1000, warningsOf: (point) => point[warnings],
  });
  const AFT_PART = part("Propeller shaft, aft part", "propellerShaftAft", "propellerShaftWarnings");
  const INTERMEDIATE_SHAFT = part("Intermediate shaft", "intermediateShaft", "intermediateShaftWarnings");
  const ALL_PARTS = [AFT_PART,
    part("In stern tube", "propellerShaftInSternTube", "propellerShaftWarnings"),
    part("Forward of seal", "propellerShaftForwardOfSeal", "propellerShaftWarnings"), INTERMEDIATE_SHAFT];

  // lines: [{ name, colour, result }], each result with the request that it came from
  function graphOf(core, lines, graphId) {
    const graph = GRAPHS.find(({ id }) => id === graphId);
    const [own] = lines;
    if (own.result.failure) return { chart: { xs: [], columns: [], emptyText: own.result.failure.text } };
    const isComparison = lines.length > 1;
    const axis = core.shaftAxisValues(own.result.request, graphId);
    const markedX = isComparison || axis.hasPresentPoint ? axis.presentValue : null;
    const notes = lines.filter(({ result }) => result.failure).map(({ name, result }) => `${name}: ${result.failure.text}`);
    if (markedX === null) {
      notes.unshift("Here both shafts have the strength on the axis. Your two steels differ, so your present design "
        + "is not marked.");
    }

    const pointsOf = (line, xs) => (line.result.failure
      ? xs.map(() => ({ result: null, failureReason: line.result.failure.text }))
      : core.shaftCurve(line.result.request, graphId, xs));
    const curves = lines.map((line) => pointsOf(line, axis.curve));
    const rowPoints = lines.map((line) => pointsOf(line, axis.tableRows));
    const markedPoints = lines.map((line) => (markedX === null ? null : pointsOf(line, [markedX])[0]));

    const curve = (i, { read }, name, colour) => ({
      name, colour, text: diameterText, values: curves[i].map(read), markedValue: markedPoints[i] && read(markedPoints[i]),
    });
    const columns = isComparison
      ? lines.map(({ name, colour }, i) => curve(i, AFT_PART, `${name}, propeller shaft`, colour))
      : [curve(0, AFT_PART, "Propeller shaft", seriesColour(0)), curve(0, INTERMEDIATE_SHAFT, "Intermediate shaft", seriesColour(1))];

    const cells = isComparison
      ? lines.map(({ name }, i) => ({ i, part: AFT_PART, name: `${name}, propeller shaft` }))
      : ALL_PARTS.map((each) => ({ i: 0, part: each, name: each.name }));
    const cell = (point, { read, warningsOf }) => {
      const warnings = point.result ? warningsOf(point) : [];
      return {
        text: point.result ? diameterText(read(point)) : "-", hasWarning: warnings.length > 0,
        note: point.result ? warnings.join("\n") : point.failureReason,
      };
    };
    return {
      chart: {
        xs: axis.curve, xLabel: `${graph.axis ?? graph.text}, ${graph.unit}`, markedX, unit: "mm", columns, emptyText: "",
      },
      at: markedX === null ? "" : `At ${graph.xText(markedX)} ${graph.unit}`,
      notes,
      table: {
        headings: [graph.heading, ...cells.map(({ name }) => `${name}, mm`)],
        rows: axis.tableRows.map((x, row) => ({
          name: graph.xText(x), isMarked: markedX !== null && Math.abs(x - markedX) < 1e-6,
          cells: cells.map((each) => cell(rowPoints[each.i][row], each.part)),
        })),
      },
    };
  }

  return { GRAPHS, graphOf };
})();
