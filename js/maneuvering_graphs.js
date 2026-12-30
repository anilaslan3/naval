"use strict";
// Turns calculated maneuvers into the content of the graphs and tables, as in the desktop program
// (ui/src/pages/maneuvering/maneuvering_graphs.cpp). A line is one model or one ship: { name, colour, result }.
globalThis.NavalWeb ??= {};

NavalWeb.maneuveringGraphs = (() => {
  const { fixed, significant } = NavalWeb.numberText;
  const { nearestIndex } = NavalWeb.chartScale;
  const { keyResults, valueText, lengthsText, thrustFitTexts } = NavalWeb.maneuverKeyResults;

  // A simulation records many more moments than a screen has pixels.
  const MOST_GRAPH_POINTS = 600;
  const MOST_PATH_POINTS = 2000;
  const MOST_TABLE_ROWS = 200;
  const COEFFICIENT_DIGITS = 4;
  const GROUP_NAMES = { hull: "Hull", added_mass: "Mass", propeller: "Propeller", rudder: "Rudder", nomoto: "Nomoto" };

  const timeText = (seconds) => fixed(seconds, 1);
  const degreesText = (degrees) => fixed(degrees, 1);
  const yawRateText = (rate) => fixed(rate, 3);
  const knotsText = (knots) => fixed(knots, 2);

  const graphs = [
    { id: "path", text: "Path" },
    { id: "heading", text: "Heading and rudder", unit: "°", valueText: degreesText, curves: [
      { name: "Heading", column: "headingDeg" }, { name: "Rudder", column: "rudderAngleDeg", isDashed: true }] },
    { id: "yaw_rate", text: "Yaw rate", unit: "°/s", valueText: yawRateText,
      curves: [{ name: "Yaw rate", column: "yawRateDegPerS" }] },
    { id: "speed", text: "Speed", unit: "kn", valueText: knotsText, needsSpeedAndDrift: true,
      curves: [{ name: "Speed", column: "speedKnots" }] },
    { id: "drift_angle", text: "Drift angle", unit: "°", valueText: degreesText, needsSpeedAndDrift: true,
      curves: [{ name: "Drift angle", column: "driftAngleDeg" }] },
  ];
  const graphsFor = (model) => graphs.filter((graph) => model.hasSpeedAndDrift || !graph.needsSpeedAndDrift);

  // Every n-th position and always the last one
  function thinnedIndices(count, mostPoints) {
    const step = Math.max(1, Math.ceil(count / mostPoints));
    const indices = [];
    for (let i = 0; i + 1 < count; i += step) indices.push(i);
    return [...indices, count - 1];
  }

  const endTime = (history) => history.timeS.at(-1);
  // null after the end of this simulation
  const valueAt = (history, timeS, column) =>
    (timeS > endTime(history) ? null : history[column][nearestIndex(history.timeS, timeS)]);

  function pathContent(lines, markedTimeS) {
    const first = lines[0].result;
    // The first line must be there: a click chooses a point of it.
    const shown = first.isCalculated ? lines.filter((line) => line.result.isCalculated) : [];
    return {
      emptyText: first.failure?.text ?? "No result",
      lines: shown.map(({ name, colour, result: { history } }) => {
        const indices = thinnedIndices(history.timeS.length, MOST_PATH_POINTS);
        const times = indices.map((i) => history.timeS[i]);
        return {
          name, colour, times,
          points: indices.map((i) => ({ ahead: history.aheadM[i], toStarboard: history.toStarboardM[i] })),
          markedIndex: markedTimeS > endTime(history) ? null : nearestIndex(times, markedTimeS),
        };
      }),
    };
  }

  function timeContent(lines, graph, markedTimeS) {
    const content = {
      xs: [], xLabel: "Time, s", markedX: markedTimeS, unit: graph.unit, columns: [],
      emptyText: lines[0].result.failure?.text ?? "No result",
    };
    if (!lines[0].result.isCalculated) return content;
    // The times of the longest simulation. The others show their nearest recorded moment.
    const longest = lines.filter((line) => line.result.isCalculated).map((line) => line.result.history)
      .reduce((a, b) => (endTime(b) > endTime(a) ? b : a));
    content.xs = thinnedIndices(longest.timeS.length, MOST_GRAPH_POINTS).map((i) => longest.timeS[i]);
    for (const line of lines) {
      const { result } = line;
      if (!result.isCalculated || (graph.needsSpeedAndDrift && !result.model.hasSpeedAndDrift)) continue;
      for (const { name, column, isDashed } of graph.curves) {
        const isAlone = lines.length === 1;
        content.columns.push({
          name: isAlone ? name : graph.curves.length > 1 ? `${line.name}, ${name.toLowerCase()}` : line.name,
          colour: line.colour, isDashed,
          values: content.xs.map((timeS) => valueAt(result.history, timeS, column)),
          markedValue: valueAt(result.history, markedTimeS, column),
        });
      }
    }
    return content;
  }

  // Why a compared model or ship is missing in the graph
  function graphNotes(lines, graph) {
    const notes = [];
    for (const { name, result } of lines.slice(1)) {
      if (!result.isCalculated) notes.push(`${name}: ${result.failure.text}`);
      else if (graph.needsSpeedAndDrift && !result.model.hasSpeedAndDrift) {
        notes.push(`${name}: this model has a constant speed and no drift angle.`);
      }
    }
    return notes;
  }

  // ----------------------------------------------------- the tables: { headings, rows }

  function keyResultsTable(lines) {
    const results = lines.map((line) => keyResults(line.result));
    const [first] = results;
    const isCompared = lines.length > 1;
    const hasLimits = first.some((row) => row.imoLimit !== "");
    const hasLengths = first.some((row) => row.inShipLengths !== null);
    const headings = ["Result",
      ...(isCompared ? lines.map((line) => line.name) : ["Value", ...(hasLengths ? ["Ship lengths"] : [])]),
      ...(hasLimits ? ["IMO limit"] : [])];
    const missingNote = ({ result }) => (!result.isCalculated ? result.failure.text
      : result.model.hasSpeedAndDrift ? "Not reached" : "Not reached or not calculated");
    const rows = first.map(({ name, imoLimit }, i) => {
      const cells = lines.map((line, j) => {
        const row = results[j][i];
        const lengths = isCompared && row.inShipLengths !== null ? ` (${lengthsText(row)})` : "";
        return { text: valueText(row) + lengths, note: row.value === null ? missingNote(line) : "" };
      });
      if (!isCompared && hasLengths) {
        cells.push({ text: first[i].inShipLengths === null ? "" : lengthsText(first[i]) });
      }
      if (hasLimits) cells.push({ text: imoLimit });
      return { name, cells };
    });
    return { headings, rows };
  }

  function timeHistoryTable({ result }, markedTimeS, onTimeChosen) {
    const columns = [
      { heading: "Ahead, m", column: "aheadM", text: degreesText },
      { heading: "To starboard, m", column: "toStarboardM", text: degreesText },
      { heading: "Heading, °", column: "headingDeg", text: degreesText },
      { heading: "Rudder, °", column: "rudderAngleDeg", text: degreesText },
      { heading: "Yaw rate, °/s", column: "yawRateDegPerS", text: yawRateText },
      ...(result.model.hasSpeedAndDrift ? [
        { heading: "Speed, kn", column: "speedKnots", text: knotsText },
        { heading: "Drift angle, °", column: "driftAngleDeg", text: degreesText }] : []),
    ];
    const headings = ["Time, s", ...columns.map(({ heading }) => heading)];
    if (!result.isCalculated) return { headings, rows: [] };
    const { history } = result;
    const marked = nearestIndex(history.timeS, markedTimeS);
    const shown = new Set([...thinnedIndices(history.timeS.length, MOST_TABLE_ROWS), marked]);
    const rows = [...shown].sort((a, b) => a - b).map((i) => ({
      name: timeText(history.timeS[i]), isMarked: i === marked,
      chooseText: `Show the moment at ${timeText(history.timeS[i])} seconds`,
      onChoose: () => onTimeChosen(history.timeS[i]),
      cells: columns.map(({ column, text }) => ({ text: text(history[column][i]) })),
    }));
    return { headings, rows };
  }

  function coefficientsTable([{ result }, ...comparedLines], empiricalMethods) {
    // One column for each empirical method, when they are known for this ship
    const methods = Object.keys(result.methodValues).length > 0 ? empiricalMethods : [];
    // Another model has other coefficients, so only the same model is compared here.
    const compared = comparedLines.filter((line) => line.result.model === result.model);
    const number = (value) => significant(value, COEFFICIENT_DIGITS);
    const usedCell = (coefficient, { coefficients }) => {
      const value = coefficients[coefficient.key];
      return value === undefined ? { text: "-" } : { text: number(value), note: coefficient.tooltip };
    };
    const methodCell = (coefficient, method) => {
      const value = result.methodValues[coefficient.key]?.[method.id];
      if (value === undefined) return { text: "", note: "This method does not give this coefficient" };
      return value === null ? { text: "-", note: "No value for this ship" } : { text: number(value) };
    };
    // Below the thrust curve that was fitted to the propeller of the Propulsion page
    const thrustFitRow = (fit) => {
      const { error, range } = thrustFitTexts(fit);
      const note = `The largest difference between k0 + k1 J + k2 J² and the propeller, ${range}`;
      const texts = [GROUP_NAMES.propeller, error, range, ...methods.map(() => ""), ...compared.map(() => "")];
      return { name: "Fit error, KT", cells: texts.map((text) => ({ text, note })) };
    };
    return {
      headings: ["Coefficient", "Group", "Used value", "Source", ...methods.map((method) => method.name),
        ...compared.map((line) => line.name)],
      rows: result.model.coefficients.flatMap((coefficient) => {
        const { key, label, group, sources, tooltip } = coefficient;
        const sourceId = result.inputs.coefficients[key].source;
        const row = {
          name: label,
          cells: [{ text: GROUP_NAMES[group], note: tooltip },
            usedCell(coefficient, result),
            { text: sources.find(({ id }) => id === sourceId).name },
            ...methods.map((method) => methodCell(coefficient, method)),
            ...compared.map((line) => usedCell(coefficient, line.result))],
        };
        return result.thrustCurveFit && key === "thrust_k2" ? [row, thrustFitRow(result.thrustCurveFit)] : [row];
      }),
    };
  }

  return {
    timeText, graphsFor, endTime, pathContent, timeContent, graphNotes, keyResultsTable, timeHistoryTable,
    coefficientsTable,
  };
})();
