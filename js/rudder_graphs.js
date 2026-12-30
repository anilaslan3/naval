"use strict";
// The graphs over the speed ahead and the tables of the Rudder page.
globalThis.NavalWeb ??= {};

NavalWeb.rudderGraphs = (() => {
  const { fixed, speed: speedText } = NavalWeb.numberText;
  const { seriesColour } = NavalWeb.chartScale;
  const { curveSpeeds, tableSpeeds } = NavalWeb.shipFields;
  const oneDecimal = (value) => fixed(value, 1);
  const percent = (ratio) => `${fixed(ratio * 100, 2)} %`;

  // curves: of one ship. compared: the curve of each ship in a comparison
  const curve = (name, heading, read) => ({ name, heading, read });
  const GRAPHS = [
    { id: "stock_diameter", text: "Stock diameter", unit: "mm",
      curves: [curve("Stock diameter", "Stock diameter", (each) => each.stockDiameterM * 1000)],
      compared: curve("stock diameter", "stock diameter", (each) => each.stockDiameterM * 1000) },
    { id: "force", text: "Rudder force", unit: "kN",
      curves: [curve("Ahead", "Force ahead", (each) => each.ahead.forceN / 1000),
        curve("Astern", "Force astern", (each) => each.astern.forceN / 1000)],
      compared: curve("force ahead", "force ahead", (each) => each.ahead.forceN / 1000) },
    { id: "torque", text: "Rudder torque", unit: "kNm",
      curves: [curve("Ahead", "Torque ahead", (each) => each.ahead.torqueNM / 1000),
        curve("Astern", "Torque astern", (each) => each.astern.torqueNM / 1000)],
      compared: curve("larger torque", "larger torque", (each) => each.designTorqueNM / 1000) },
  ];
  const TABLE_PARTS = [{ id: "directions", title: "Ahead and astern" }, { id: "speeds", title: "Over speed" },
    { id: "area", title: "Rudder area" }];

  // ------------------------------------------------------------------- over the speed

  function overSpeed(core, lines, graph, values, markedSpeed, chooseSpeed) {
    const xs = curveSpeeds(values);
    const rowSpeeds = tableSpeeds(values);
    const at = (line, speeds) => core.rudderAtSpeeds(line.result.request, speeds);
    const read = (each, one) => (one ? each.read(one) : null);
    const isComparison = lines.length > 1;
    const curves = isComparison
      ? lines.map((line) => ({ line, colour: line.colour, name: `${line.name}, ${graph.compared.name}`, each: graph.compared }))
      : graph.curves.map((each, i) => ({ line: lines[0], colour: seriesColour(i), name: each.name, each }));
    const results = new Map(lines.map((line) =>
      [line, { curve: at(line, xs), rows: at(line, rowSpeeds), marked: markedSpeed === null ? [null] : at(line, [markedSpeed]) }]));

    const columns = isComparison
      ? lines.map((line) => ({ line, each: graph.compared, unit: graph.unit, name: `${line.name}, ${graph.compared.name}` }))
      : ["force", "torque", "stock_diameter"].map((id) => GRAPHS.find((one) => one.id === id))
        .flatMap(({ curves: ofGraph, unit }) => ofGraph.map((each) => ({ line: lines[0], each, unit, name: each.heading })));
    return {
      chart: {
        xs, xLabel: "Speed ahead, kn", markedX: markedSpeed, unit: graph.unit, choose: chooseSpeed,
        emptyText: "Enter a speed range in Common.",
        columns: curves.map(({ line, colour, name, each }) => ({
          name, colour, text: oneDecimal, values: results.get(line).curve.map((one) => read(each, one)),
          markedValue: read(each, results.get(line).marked[0]),
        })),
      },
      table: {
        headings: ["Speed ahead, kn", ...columns.map(({ name, unit }) => `${name}, ${unit}`)],
        rows: rowSpeeds.map((speed, row) => ({
          name: speedText(speed), isMarked: markedSpeed !== null && Math.abs(speed - markedSpeed) < 1e-6,
          onChoose: () => chooseSpeed(speed), chooseText: `Show ${speedText(speed)} knots`,
          cells: columns.map(({ line, each }) => {
            const value = read(each, results.get(line).rows[row]);
            return { text: value === null ? "-" : oneDecimal(value), note: value === null ? line.result.failure?.text : "" };
          }),
        })),
      },
    };
  }

  // --------------------------------------------------------------- ahead and astern

  const DIRECTION_ROWS = [
    ["Speed used, kn", (each, direction) => fixed(direction.speedKnots, 2)],
    ["K1, aspect ratio", (each) => fixed(each.aspectRatioFactor, 4)],
    ["K2, profile", (each, direction) => fixed(direction.profileFactor, 2)],
    ["K3, position", (each) => fixed(each.positionFactor, 2)],
    ["Rudder force, kN", (each, direction) => oneDecimal(direction.forceN / 1000)],
    ["Lever, m", (each, direction) => fixed(direction.leverM, 3)],
    ["Rudder torque, kNm", (each, direction) => oneDecimal(direction.torqueNM / 1000)],
    ["Stock for torque, mm", (each, direction) => oneDecimal(direction.stockDiameterForTorqueM * 1000)],
    ["Bending moment, kNm", (each, direction) => oneDecimal(direction.bendingMomentNM / 1000), "bending"],
    ["Stock with bending, mm", (each, direction) => oneDecimal(direction.stockDiameterM * 1000), "bending"],
  ];
  const isAsternGoverning = ({ ahead, astern }) => astern.stockDiameterM > ahead.stockDiameterM;

  // Of one ship both directions. In a comparison the one that needs the thicker stock.
  function directionTable(lines) {
    const isComparison = lines.length > 1;
    const hasBending = lines.some(({ result }) => result.hasBending);
    if (!isComparison && !lines[0].result.result) return { headings: [], rows: [] };
    const headings = isComparison
      ? lines.map(({ name, result: { result } }) =>
        `${name}${result ? (isAsternGoverning(result) ? ", astern" : ", ahead") : ""}`)
      : ["Ahead", "Astern"];
    const cells = ({ result: { result, failure, hasBending: isBent } }, text, kind) => {
      const directions = isComparison ? ["governing"] : ["ahead", "astern"];
      if (!result) return directions.map(() => ({ text: "-", note: failure.text }));
      if (kind && !isBent) return directions.map(() => ({ text: "-", note: "Bending is not included for this ship." }));
      return directions.map((id) => ({
        text: text(result, result[id === "governing" ? (isAsternGoverning(result) ? "astern" : "ahead") : id]) }));
    };
    return {
      headings: ["Quantity", ...headings],
      rows: DIRECTION_ROWS.filter(([, , kind]) => !kind || hasBending).map(([name, text, kind]) =>
        ({ name, cells: lines.flatMap((line) => cells(line, text, kind)) })),
    };
  }

  // -------------------------------------------------------------------- area guides

  // The ratios are those of all rudders together, so they can be compared.
  const AREA_ROWS = [
    { name: "Own rudder", counts: "each rudder", areaM2: (area, ownM2) => ownM2,
      ratio: ({ ownAreaRatio }) => ownAreaRatio, isOwnAbove: () => null },
    { name: "DNV 2000", counts: "all rudders", areaM2: ({ dnvTotalAreaM2 }) => dnvTotalAreaM2,
      ratio: ({ dnvAreaRatio }) => dnvAreaRatio, isOwnAbove: ({ isOwnAreaAboveDnv }) => isOwnAreaAboveDnv },
    { name: "Türk Loydu 2017", counts: "each rudder", areaM2: ({ turkLoyduAreaPerRudderM2 }) => turkLoyduAreaPerRudderM2,
      ratio: ({ turkLoyduAreaRatio }) => turkLoyduAreaRatio,
      isOwnAbove: ({ isOwnAreaAboveTurkLoydu }) => isOwnAreaAboveTurkLoydu },
  ];

  function areaTable(lines) {
    const isComparison = lines.length > 1;
    if (!isComparison && !lines[0].result.area) {
      return { note: `Area guides: ${lines[0].result.areaFailure.text}` };
    }
    const cellsOf = ({ result: { area, areaFailure, request } }, row) => {
      if (!area) return [{ text: "-", note: areaFailure.text }];
      const ratio = row.ratio(area);
      const isAbove = row.isOwnAbove(area);
      const side = isAbove === null ? "" : (isAbove ? "above" : "below");
      const ratioText = ratio === null ? "-" : percent(ratio);
      const hasWarning = isAbove === false;
      if (isComparison) return [{ text: `${ratioText}${side && `, own ${side}`}`, hasWarning }];
      const areaM2 = row.areaM2(area, request.shipValues.rudder_area_m2);
      return [{ text: areaM2 === null ? "-" : fixed(areaM2, 2) }, { text: row.counts }, { text: ratioText },
        { text: side || "-", hasWarning }];
    };
    return {
      note: "Recommended smallest areas for a first design. L is the length between perpendiculars, T the mean draft.",
      headings: ["Rudder area", ...(isComparison ? lines.map(({ name }) => `${name}, share of L x T`)
        : ["Area, m²", "Area of", "Share of L x T", "Own rudder is"])],
      rows: AREA_ROWS.map((row) => ({ name: row.name, cells: lines.flatMap((line) => cellsOf(line, row)) })),
    };
  }

  // lines: [{ name, colour, result }]. values: the Common values of the open ship on this page
  function graphOf(core, lines, graphId, values, markedSpeed, chooseSpeed) {
    const [{ result }, ...compared] = lines;
    const tables = { directions: directionTable(lines), area: areaTable(lines) };
    if (!result.result) {
      return { chart: { xs: [], columns: [], emptyText: result.failure.text }, tables };
    }
    const content = overSpeed(core, lines, GRAPHS.find(({ id }) => id === graphId), values, markedSpeed, chooseSpeed);
    return {
      chart: content.chart,
      at: markedSpeed === null ? "" : `At ${speedText(markedSpeed)} kn`,
      notes: compared.filter((line) => line.result.failure).map((line) => `${line.name}: ${line.result.failure.text}`),
      tables: { ...tables, speeds: content.table },
    };
  }

  return { GRAPHS, TABLE_PARTS, graphOf, isAsternGoverning };
})();
