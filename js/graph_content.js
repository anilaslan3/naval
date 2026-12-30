"use strict";
// Turns the calculated curves into the content of the graph, the table and the notes below them.
globalThis.NavalWeb ??= {};

NavalWeb.graphContent = (() => {
  const { force, power } = NavalWeb.numberText;
  const { gapNotes, curveWarnings, hasWarning } = NavalWeb.resistanceCurve;

  const seriesColour = (index) => `var(--series-${index % 6})`;
  const kilonewtons = (newtons) => newtons / 1000;
  const kilowatts = (watts) => watts / 1000;

  const totalColumn = (line, name = line.name) => ({
    name, line, colour: line.colour, unit: "kN", text: force,
    read: (result) => kilonewtons(result.totalResistanceN),
  });
  const powerColumn = (line, name = line.name) => ({
    name, line, colour: line.colour, unit: "kW", text: power,
    read: (result) => kilowatts(result.effectivePowerW),
  });

  function componentColumns(line) {
    const calculated = [line.markedResult, ...line.points.map((point) => point.result)]
      .find((result) => result?.isCalculated);
    return (calculated?.components ?? []).map((component, i) => ({
      name: component.name, line, colour: seriesColour(i), unit: "kN", text: force,
      read: (result) => kilonewtons(result.components[i].resistanceN),
    }));
  }

  // The curves of the graph. A line is one method: { name, colour, points, markedResult }.
  function graphColumns(lines, graphType) {
    if (graphType === "components") return componentColumns(lines[0]);
    return lines.map((line) => (graphType === "power" ? powerColumn(line) : totalColumn(line)));
  }

  // One method alone has its resistance and its power side by side in the table.
  function tableColumns(lines, graphType) {
    if (lines.length === 1 && graphType !== "components") {
      return [totalColumn(lines[0], "Resistance"), powerColumn(lines[0], "Effective power")];
    }
    return graphColumns(lines, graphType);
  }

  const valueOf = (column, result) => (result?.isCalculated ? column.read(result) : null);

  // Missing results first. Then warnings that the Results part does not show at the marked speed,
  // and of these the rarest ones first, which say most about their speeds.
  function speedNotes(lines) {
    const notes = lines.flatMap((line) =>
      gapNotes(line.points).map((note) => `${line.name}: ${note}`));
    const warnings = [];
    for (const line of lines) {
      for (const warning of curveWarnings(line.points)) {
        const isInResults = line.markedResult ? hasWarning(line.markedResult, warning.text) : false;
        if (isInResults && warning.isAtEveryResult) continue;
        warnings.push({
          isInResults,
          pointCount: warning.pointCount,
          text: `${line.name}: Warning at ${warning.speeds} kn. ${warning.text}`,
        });
      }
    }
    warnings.sort((a, b) => a.isInResults - b.isInResults || a.pointCount - b.pointCount);
    return [...notes, ...warnings.map((warning) => warning.text)];
  }

  return { seriesColour, graphColumns, tableColumns, valueOf, speedNotes };
})();
