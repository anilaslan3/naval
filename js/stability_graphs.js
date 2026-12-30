"use strict";
// The graphs and tables of the Stability page: the curve of righting levers, the criteria of the 2008 IS
// Code and the weather criterion.
globalThis.NavalWeb ??= {};

NavalWeb.stabilityGraphs = (() => {
  const { fixed } = NavalWeb.numberText;
  const { seriesColour, nearestIndex } = NavalWeb.chartScale;
  const { angle: angleText } = NavalWeb.stabilityTexts;
  const DEGREES_PER_RADIAN = 180 / Math.PI;
  const SAME_ANGLE_DEG = 1e-6;
  const value = (number) => fixed(number, 3);

  // key: the value in a point of the curve. The weather criterion is a graph of its own, and in the table of
  // the angles it stands for GZ.
  const GRAPHS = [
    { id: "righting_levers", text: "GZ curve", symbol: "GZ", unit: "m", key: "rightingLeverM" },
    { id: "kn", text: "KN curve", symbol: "KN", unit: "m", key: "knM" },
    { id: "area", text: "Area under GZ", symbol: "Area under GZ", unit: "m rad", key: "areaUnderCurveMRad" },
    { id: "weather", text: "Weather criterion", symbol: "GZ", unit: "m", key: "rightingLeverM" },
  ];
  const TABLE_PARTS = [{ id: "levers", title: "GZ table" }, { id: "criteria", title: "Criteria" },
    { id: "weather", title: "Weather criterion" }];

  const isSameAngle = (a, b) => Math.abs(a - b) < SAME_ANGLE_DEG;
  const curveOf = ({ levers }) => levers?.curve ?? [];
  const pointAt = (result, heelDeg) => curveOf(result).find((point) => isSameAngle(point.heelDeg, heelDeg));
  const hasWeather = ({ weather }) => weather.state === "calculated";
  const atText = (heelDeg) => (heelDeg === null ? "" : `At ${angleText(heelDeg)}° of heel`);

  // The angle of the list that is nearest to the wanted one: the chosen angle, or that of the largest GZ
  function markedAngle(anglesDeg, { levers }, chosenDeg) {
    if (anglesDeg.length === 0) return null;
    return anglesDeg[nearestIndex(anglesDeg, chosenDeg ?? levers.heelAtLargestRightingLeverDeg)];
  }

  // ------------------------------------------------------------------- the GZ curve

  // Drawing only: GM is the slope of the GZ curve at 0 for an angle in radians, so the line rises by GM
  // over one radian (57.3 degrees). It stops there, or at the height of the curve.
  function slopeLine({ levers }, xs, markedX) {
    const { initialMetacentricHeightM: slopeM, largestRightingLeverM: highestM, curve } = levers;
    const at = (heelDeg) => {
      const valueM = curve[0].rightingLeverM + slopeM * heelDeg / DEGREES_PER_RADIAN;
      return heelDeg <= DEGREES_PER_RADIAN && valueM <= highestM ? valueM : null;
    };
    return { name: `Slope at 0°, GM ${fixed(slopeM, 2)} m`, colour: "var(--muted-text)", isDashed: true,
      values: xs.map(at), markedValue: markedX === null ? null : at(markedX) };
  }

  function leverChart(lines, { key, symbol, unit, id }, markedX) {
    const [{ result }] = lines;
    const xs = curveOf(result).map(({ heelDeg }) => heelDeg);
    const columns = lines.map((line) => {
      const at = (heelDeg) => pointAt(line.result, heelDeg)?.[key] ?? null;
      return { name: lines.length > 1 ? line.name : symbol, colour: line.colour, text: value, values: xs.map(at), markedValue: at(markedX) };
    });
    if (id === "righting_levers" && lines.length === 1 && result.levers.initialMetacentricHeightM > 0) {
      columns.push(slopeLine(result, xs, markedX));
    }
    return { xs, xLabel: "Heel angle, °", markedX, unit, columns };
  }

  // -------------------------------------------------------------- the weather criterion

  // The points of all ships together. The curves start at different windward angles and have their peaks at
  // different angles.
  function weatherAngles(lines) {
    const angles = lines.flatMap(({ result }) => (hasWeather(result) ? result.weather.result.curveHeelDeg : []))
      .sort((a, b) => a - b);
    return angles.filter((angleDeg, i) => i === 0 || angleDeg - angles[i - 1] >= SAME_ANGLE_DEG);
  }

  // Only angles that every compared curve has, so that no ship shows "-" at the start
  const commonWeatherAngles = (lines) => lines[0].result.weather.result.curveHeelDeg.filter((angleDeg) =>
    lines.every(({ result }) => !hasWeather(result) || result.weather.result.curveHeelDeg.some((each) => isSameAngle(each, angleDeg))));

  function weatherChart(lines, markedX) {
    const xs = weatherAngles(lines);
    const curve = ({ curveHeelDeg, curveRightingLeverM }, name, colour) => {
      const at = (heelDeg) => {
        const index = curveHeelDeg.findIndex((each) => isSameAngle(each, heelDeg));
        return index < 0 ? null : curveRightingLeverM[index];
      };
      return { name, colour, text: value, joinsGaps: true, values: xs.map(at), markedValue: markedX === null ? null : at(markedX) };
    };
    // The Code takes a wind lever that is the same at every angle.
    const windLine = (leverM, name, colour) =>
      ({ name, colour, isDashed: true, text: value, values: xs.map(() => leverM), markedValue: leverM });

    let columns;
    let areas = [];
    if (lines.length === 1) {
      const weather = lines[0].result.weather.result;
      columns = [curve(weather, "GZ", lines[0].colour), windLine(weather.steadyWindLeverM, "Steady wind", "var(--muted-text)"),
        windLine(weather.gustWindLeverM, "Wind and gust", "var(--text)")];
      const endOfADeg = weather.heelUnderGustWindDeg ?? weather.upperAngleDeg;
      const area = (name, areaMRad, colour, fromX, toX) =>
        ({ name: `${name}: ${value(areaMRad)} m rad`, colour, column: 0, level: weather.gustWindLeverM, fromX, toX });
      areas = [area("Area a", weather.areaAMRad, seriesColour(1), weather.windwardHeelDeg, endOfADeg),
        area("Area b", weather.areaBMRad, seriesColour(0), endOfADeg, weather.upperAngleDeg)];
    } else {
      columns = lines.filter(({ result }) => hasWeather(result)).flatMap(({ result: { weather }, name, colour }) =>
        [curve(weather.result, name, colour), windLine(weather.result.gustWindLeverM, `${name}, gust`, colour)]);
    }
    return { xs, xLabel: "Heel angle, ° (negative: to windward)", markedX, unit: "m", columns, areas };
  }

  // ------------------------------------------------------------------------ tables

  const POINT_COLUMNS = [["KN, m", "knM"], ["GZ, m", "rightingLeverM"], ["Area, m rad", "areaUnderCurveMRad"],
    ["TCB, m", "transverseCentreOfBuoyancyM"], ["VCB, m", "verticalCentreOfBuoyancyM"], ["Draft, m", "draughtOnCentrelineM"],
    ["Trim, m", "trimBySternM"]];

  function leverTable(lines, { key, symbol, unit }, markedX, chooseAngle) {
    const [{ result }] = lines;
    const isComparison = lines.length > 1;
    const cells = (point) => (isComparison
      ? lines.map((line) => {
        const own = pointAt(line.result, point.heelDeg);
        return own ? { text: value(own[key]) } : { text: "-", note: line.result.failure?.text };
      })
      : [...POINT_COLUMNS.map(([, each]) => ({ text: value(point[each]) })), { text: point.isDeckEdgeUnderWater ? "In water" : "Dry" }]);
    return {
      note: "TCB and VCB: centre of buoyancy from the centreline and above the base. Draft: on the centreline at midship. "
        + "Trim: positive by the stern.",
      headings: ["Heel, °", ...(isComparison ? lines.map(({ name }) => `${name}, ${symbol}, ${unit}`)
        : [...POINT_COLUMNS.map(([heading]) => heading), "Deck edge"])],
      rows: curveOf(result).filter((_, i) => i % result.curveStepsPerRow === 0).map((point) => ({
        name: angleText(point.heelDeg), isMarked: markedX !== null && isSameAngle(point.heelDeg, markedX),
        onChoose: () => chooseAngle(point.heelDeg), chooseText: `Show ${angleText(point.heelDeg)} degrees`, cells: cells(point),
      })),
    };
  }

  // The six criteria of the GZ curve, then the two of the weather criterion when it was checked. Without an
  // angle of rest these two are not met and have no numbers.
  const shownCriteria = ({ criteria, weather }) => [
    ...(criteria?.criteria ?? []).map((criterion) => ({ ...criterion, hasNumbers: true })),
    ...(weather.result?.criteria ?? []).map((criterion) => ({ ...criterion, hasNumbers: weather.state === "calculated" }))];

  // The limit is known without an angle of rest too: the core gives the largest allowed heel, and area b
  // must be at least area a, whatever area a is.
  const requiredText = ({ hasNumbers, isLimitTheLargestAllowed, limitText }) =>
    (hasNumbers || isLimitTheLargestAllowed ? limitText : "b ÷ a at least 1");

  function criteriaOfOneShip({ result }) {
    return shownCriteria(result).map((criterion) => {
      const hasWarning = !criterion.isSatisfied;
      return {
        name: criterion.shortName, hasWarning,
        cells: [{ text: requiredText(criterion), hasWarning },
          criterion.hasNumbers ? { text: criterion.valueText, hasWarning } : { text: "-", note: result.weather.reason.text, hasWarning },
          { text: criterion.isSatisfied ? "Met" : "Not met", hasWarning }],
      };
    });
  }

  function comparedCriterion(result, criterion) {
    if (!criterion) return { text: "-", note: (result.criteria ? result.weather.reason : result.noCriteria).text };
    if (!criterion.hasNumbers) return { text: "Not met", note: result.weather.reason.text, hasWarning: true };
    const { name, valueText, limitText, numberText, isSatisfied } = criterion;
    return { text: `${numberText}, ${isSatisfied ? "met" : "not met"}`, note: `${name}: ${valueText}, ${limitText}`, hasWarning: !isSatisfied };
  }

  // The names and limits are those of the first ship with the most criteria.
  function comparedCriteria(lines) {
    const ofShips = lines.map(({ result }) => shownCriteria(result));
    const longest = ofShips.reduce((a, b) => (b.length > a.length ? b : a));
    return longest.map((criterion, i) => {
      // In the weather criterion the limits belong to the ship.
      const limits = [...new Set(ofShips.filter((own) => own[i]).map((own) => requiredText(own[i])))];
      return {
        name: criterion.shortName,
        cells: [limits.length === 1 ? { text: limits[0] } : { text: "Own limit", note: "Each ship has its own limit, see its value." },
          ...lines.map(({ result }, ship) => comparedCriterion(result, ofShips[ship][i]))],
      };
    });
  }

  function criteriaTable(lines) {
    const hasWeatherCriteria = lines.some(({ result }) => shownCriteria(result).length > 6);
    const parts = [`2008 IS Code, Part A, ${hasWeatherCriteria ? "2.2 and 2.3" : "2.2"}.`];
    // The areas of a compared ship can end at another angle than the names in the table say.
    const [first, ...others] = lines.filter(({ result }) => result.criteria);
    for (const { name, result: { criteria } } of others) {
      if (criteria.upperAngleDeg !== first.result.criteria.upperAngleDeg) {
        parts.push(`${name}: areas up to ${angleText(criteria.upperAngleDeg)}°.`);
      }
    }
    return {
      note: parts.join(" "),
      headings: ["Criterion", "Required", ...(lines.length > 1 ? lines.map(({ name }) => name) : ["Value", "Result"])],
      rows: lines.length > 1 ? comparedCriteria(lines) : criteriaOfOneShip(lines[0]),
    };
  }

  // [name, text(result, weather), { criterion: its number, needsAngleOfRest: otherwise the core gives it in every wind }]
  const WEATHER_ROWS = [
    ["Steady wind lever lw1, m", ({ steadyWindLeverM }) => value(steadyWindLeverM)],
    ["Gust lever lw2, m", ({ gustWindLeverM }) => value(gustWindLeverM)],
    ["Heel in steady wind, °", ({ criteria }) => criteria[0].numberText, { criterion: 0, needsAngleOfRest: true }],
    ["Largest allowed, °", ({ largestAllowedHeelDeg }) => fixed(largestAllowedHeelDeg, 1)],
    ["Roll period, s", ({ rollPeriodS }) => fixed(rollPeriodS, 2)],
    ["X1, from breadth ÷ draft", ({ breadthFactorX1 }) => value(breadthFactorX1)],
    ["X2, from the block coefficient", ({ blockFactorX2 }) => value(blockFactorX2)],
    ["Block coefficient", (_, { blockCoefficient }) => value(blockCoefficient)],
    ["k, from the bilges", ({ keelFactorK }) => value(keelFactorK)],
    ["r, from KG and draft", ({ waveSlopeFactorR }) => value(waveSlopeFactorR)],
    ["s, from the roll period", ({ periodFactorS }) => value(periodFactorS)],
    ["Roll to windward, °", ({ rollAngleDeg }) => fixed(rollAngleDeg, 1)],
    ["Area b taken up to", ({ upperAngleDeg, upperAngleName }) => `${fixed(upperAngleDeg, 1)}°, ${upperAngleName}`, { needsAngleOfRest: true }],
    ["Area a, m rad", ({ areaAMRad }) => value(areaAMRad), { needsAngleOfRest: true }],
    ["Area b, m rad", ({ areaBMRad }) => value(areaBMRad), { needsAngleOfRest: true }],
    ["b ÷ a, at least 1", ({ areaRatioText }) => areaRatioText, { criterion: 1, needsAngleOfRest: true }],
  ];

  function weatherTable(lines) {
    const [{ result: { weather: ofOpenShip } }] = lines;
    const note = ofOpenShip.state === "calculated" ? "2008 IS Code, Part A, 2.3: severe wind and rolling." : ofOpenShip.reason.text;
    if (!lines.some(({ result }) => result.weather.result)) return { note };
    const cell = ({ result: { weather } }, [, text, { criterion = null, needsAngleOfRest = false } = {}]) => {
      if (!weather.result) return { text: "-", note: weather.reason.text };
      if (needsAngleOfRest && weather.state !== "calculated") {
        return { text: "-", note: weather.reason.text, hasWarning: criterion !== null };
      }
      return { text: text(weather.result, weather), hasWarning: criterion !== null && !weather.result.criteria[criterion].isSatisfied };
    };
    return {
      note,
      headings: ["Quantity", ...(lines.length > 1 ? lines.map(({ name }) => name) : ["Value"])],
      rows: WEATHER_ROWS.map((row) => {
        const cells = lines.map((line) => cell(line, row));
        return { name: row[0], cells, hasWarning: lines.length === 1 && cells[0].hasWarning };
      }),
    };
  }

  // ------------------------------------------------------------------------- show

  // The reason of a single ship stands in the empty graph and in the results.
  const notesOf = (lines, isWeather) => (lines.length === 1 ? [] : lines.flatMap(({ name, result: { noCriteria, weather } }) => {
    if (noCriteria) return [`${name}: ${noCriteria.text}`];
    return isWeather && weather.state !== "calculated" ? [`${name}: ${weather.reason.text}`] : [];
  }));

  // lines: [{ name, colour, result }], the open ship first. chosenDeg: null for the angle of the largest GZ
  function graphOf(lines, graphId, chosenDeg, chooseAngle) {
    const [{ result }] = lines;
    const graph = GRAPHS.find(({ id }) => id === graphId);
    const isWeather = graphId === "weather";
    if (!result.levers) return { chart: { xs: [], columns: [], emptyText: result.failure.text } };
    const markedX = markedAngle(curveOf(result).map(({ heelDeg }) => heelDeg), result, chosenDeg);
    const tables = { levers: leverTable(lines, graph, markedX, chooseAngle), criteria: criteriaTable(lines), weather: weatherTable(lines) };
    if (isWeather && !hasWeather(result)) {
      return { chart: { xs: [], columns: [], emptyText: result.weather.reason.text }, tables };
    }
    const markedInChart = isWeather ? markedAngle(commonWeatherAngles(lines), result, chosenDeg) : markedX;
    return {
      chart: { ...(isWeather ? weatherChart(lines, markedInChart) : leverChart(lines, graph, markedInChart)), choose: chooseAngle },
      at: atText(markedInChart), notes: notesOf(lines, isWeather), tables,
    };
  }

  return { GRAPHS, TABLE_PARTS, graphOf, shownCriteria };
})();
