"use strict";
// The graphs and tables of the Hydrostatics page. All graphs have the draft or the height on the
// vertical axis.
globalThis.NavalWeb ??= {};

NavalWeb.createHydrostaticsGraphs = (quantities) => {
  const { fixed } = NavalWeb.numberText;
  const { seriesColour } = NavalWeb.chartScale;
  const { draftText } = NavalWeb;
  const SELECTED_STATION_COLOUR = seriesColour(3);
  const area = (value) => fixed(value, 2);

  // keys: the values of the graph. In a comparison the first one is shown. None: a graph of sections.
  const GRAPHS = [
    { id: "body_plan", text: "Body plan" },
    { id: "displacement", text: "Displacement", keys: ["displacement_mass_t"] },
    { id: "centres", text: "LCB and LCF", keys: ["lcb_from_aft_perpendicular_m", "lcf_from_aft_perpendicular_m"],
      xLabel: "Forward of the aft perpendicular, m", startsAtZero: false },  // from 0 they are two upright lines
    { id: "metacentre", text: "KB, BM and KM",
      keys: ["transverse_metacentre_above_baseline_m", "vertical_centre_of_buoyancy_m", "transverse_metacentric_radius_m"] },
    { id: "tonnes_per_cm", text: "TPC", keys: ["tonnes_per_cm_immersion"] },
    { id: "trim_moment", text: "MCT 1 cm", keys: ["moment_to_change_trim_t_m_per_cm"] },
    { id: "areas", text: "Waterplane and wetted area", keys: ["waterplane_area_m2", "wetted_hull_area_m2"] },
    { id: "coefficients", text: "Form coefficients", keys: ["block_coefficient", "prismatic_coefficient",
      "midship_section_coefficient", "waterplane_area_coefficient", "vertical_prismatic_coefficient"] },
    { id: "bonjean", text: "Bonjean curves" },
  ];
  const TABLE_PARTS = [{ id: "offsets", title: "Offsets" }, { id: "values", title: "Hydrostatic table" },
    { id: "bonjean", title: "Bonjean table" }];

  const isSameDraught = (a, b) => Math.abs(a - b) < 1e-6;
  const valuesAt = (curves, draughtM) => curves.find((values) => isSameDraught(values.draught_m, draughtM));

  function missingText({ failure, hull, noCurves, noBonjean }, { id }) {
    if (id === "body_plan") return hull ? "" : failure.text;
    if (id === "bonjean") return noBonjean?.text ?? "";
    return (noCurves ?? failure)?.text ?? "";
  }

  // ---------------------------------------------------------------- graphs of sections

  // One curve for each station. Aft sections are on the left of a body plan.
  const bodyPlanCurves = ({ hull }) => (hull?.sections ?? []).map(({ halfBreadthsM, heightsM }, i) => ({
    name: `Station ${i + 1}`, heights: heightsM, xs: i < hull.aftStationCount ? halfBreadthsM.map((each) => -each) : halfBreadthsM,
  }));
  const bonjeanCurves = ({ bonjean }) => (bonjean?.curves ?? []).map(({ sectionAreasM2 }, i) =>
    ({ name: `Station ${i + 1}`, heights: bonjean.heightsM, xs: sectionAreasM2 }));

  // One ship has one colour for its aft half and one for its fore half.
  function halves({ hull }, curves) {
    const aftCount = hull?.aftStationCount ?? 0;
    return [
      { name: `Aft, stations 1 to ${aftCount}`, colour: seriesColour(0), curves: curves.slice(0, aftCount) },
      { name: `Fore, stations ${aftCount + 1} to ${curves.length}`, colour: seriesColour(1), curves: curves.slice(aftCount) },
    ].filter((line) => line.curves.length > 0);
  }

  function sectionChart(lines, { id }, markedHeight, selectedStation) {
    const isBodyPlan = id === "body_plan";
    const curvesOf = isBodyPlan ? bodyPlanCurves : bonjeanCurves;
    const [{ result }] = lines;
    let shown;
    if (lines.length > 1) {
      shown = lines.map((line) => ({
        name: line.name, colour: line.colour,
        curves: curvesOf(line.result).map((curve) => ({ ...curve, name: `${line.name}, ${curve.name.toLowerCase()}` })),
      })).filter(({ curves }) => curves.length > 0);
    } else {
      const curves = curvesOf(result);
      shown = halves(result, curves);
      if (curves[selectedStation]) {
        shown.push({ name: curves[selectedStation].name, colour: SELECTED_STATION_COLOUR, curves: [curves[selectedStation]] });
      }
    }
    const unit = isBodyPlan ? "m" : "m²";
    return {
      lines: shown, columns: shown.map(({ name, colour }) => ({ name, colour })), isDrawing: isBodyPlan, findsNearestCurve: true,
      heightLabel: isBodyPlan ? "Height, m" : "Draft, m", xLabel: isBodyPlan ? "Half-breadth, m" : "Section area, m²",
      markedHeight,
      pointText: ({ name }, x, height) =>
        `${name}: ${fixed(Math.abs(x), isBodyPlan ? 3 : 2)} ${unit} at ${draftText(height)} m`,
    };
  }

  // ------------------------------------------------------------------ graphs of values

  function valueChart(lines, graph, markedDraught, chooseDraught) {
    const [firstKey] = graph.keys;
    const { unit } = quantities.of(firstKey);
    const shown = lines.length > 1
      ? lines.map((line) => ({ key: firstKey, name: line.name, colour: line.colour, line }))
      : graph.keys.map((key, i) => ({ key, name: quantities.of(key).name, colour: seriesColour(i), line: lines[0] }));
    const markedValues = shown.map(({ key, line }) =>
      (markedDraught === null ? null : valuesAt(line.result.curves, markedDraught)?.[key] ?? null));
    return {
      lines: shown.map(({ key, name, colour, line: { result: { curves } } }) => ({
        name, colour, curves: [{ name, xs: curves.map((values) => values[key]), heights: curves.map((values) => values.draught_m) }],
      })),
      columns: shown.map(({ key, name, colour }, i) => ({
        name, colour, markedValue: markedValues[i], text: (value) => quantities.numberText(key, value) })),
      unit, markedHeight: markedDraught, markedValues, startsAtZero: graph.startsAtZero, choose: chooseDraught,
      heightLabel: "Draft, m",
      xLabel: lines.length > 1 ? quantities.nameWithUnit(firstKey) : graph.xLabel ?? (unit ? `${graph.text}, ${unit}` : graph.text),
    };
  }

  // -------------------------------------------------------------------------- tables

  function valueTable(lines, graph, markedDraught, chooseDraught) {
    const [{ result }] = lines;
    const isComparison = lines.length > 1;
    const mean = result.atMeanDraught;
    // The graphs of sections have no single value, so the displacement is compared.
    const comparedKey = graph.keys?.[0] ?? "displacement_mass_t";
    const cellsAt = (draughtM, values) => (isComparison
      ? lines.map((line) => {
        const found = valuesAt(line.result.curves, draughtM);
        return found ? { text: quantities.numberText(comparedKey, found[comparedKey]) }
          : { text: "-", note: missingText(line.result, graph) };
      })
      : quantities.all.map(({ key }) => ({ text: quantities.numberText(key, values[key]) })));
    return {
      note: result.curves.length === 0 ? result.noCurves?.text
        : `Even keel.${mean ? ` The mean draft of the ship is ${draftText(mean.draught_m)} m.` : ""}`,
      headings: ["Draft, m", ...(isComparison
        ? lines.map(({ name }) => `${name}, ${quantities.symbolWithUnit(comparedKey)}`)
        : quantities.all.map(({ key }) => quantities.symbolWithUnit(key)))],
      rows: result.curves.map((values) => ({
        name: draftText(values.draught_m), cells: cellsAt(values.draught_m, values),
        isMarked: markedDraught !== null && isSameDraught(values.draught_m, markedDraught),
        onChoose: () => chooseDraught(values.draught_m), chooseText: `Show the draft ${draftText(values.draught_m)} metres`,
      })),
    };
  }

  // Of the open ship only
  function bonjeanTable([{ name, result: { bonjean, noBonjean, sectionAreas } }], isComparison) {
    if (!bonjean) return { note: noBonjean.text };
    return {
      note: `${isComparison ? `${name}. ` : ""}Section areas in m². "At the waterline" uses the drafts forward and aft.`,
      headings: ["Station", "Position, m", "At the waterline", ...sectionAreas.map(({ draughtM }) => `${draftText(draughtM)}\u00a0m`)],
      rows: bonjean.curves.map(({ positionM }, i) => ({
        name: String(i + 1),
        cells: [fixed(positionM, 2), area(bonjean.sectionAreasAtWaterlineM2[i]), ...sectionAreas.map(({ areasM2 }) => area(areasM2[i]))]
          .map((text) => ({ text })),
      })),
    };
  }

  // lines: [{ name, colour, result }], the open ship first. chosen: { draughtM (null: the mean draft),
  // station (null: none), chooseDraught }
  function graphOf(lines, graphId, { draughtM, station, chooseDraught }) {
    const graph = GRAPHS.find(({ id }) => id === graphId);
    const [{ result }] = lines;
    const meanDraught = result.atMeanDraught?.draught_m ?? null;
    const markedDraught = draughtM ?? meanDraught;
    const notes = lines.length === 1 ? [] : lines.map((line) => [line.name, missingText(line.result, graph)])
      .filter(([, text]) => text).map(([name, text]) => `${name}: ${text}`);
    if (graph.keys && meanDraught !== null && result.curves.length > 0 && !valuesAt(result.curves, meanDraught)) {
      notes.push(`The draft of the ship, ${draftText(meanDraught)} m, is outside the drafts for the curves.`);
    }
    const chart = graph.keys ? valueChart(lines, graph, markedDraught, chooseDraught)
      : sectionChart(lines, graph, meanDraught, station);
    return {
      kind: "heights", notes,
      at: markedDraught === null || !graph.keys ? "" : `At ${draftText(markedDraught)} m draft`,
      chart: { emptyText: missingText(result, graph), ...chart },
      tables: {
        values: valueTable(lines, graph, markedDraught, chooseDraught), bonjean: bonjeanTable(lines, lines.length > 1),
      },
    };
  }

  return { GRAPHS, TABLE_PARTS, graphOf };
};
