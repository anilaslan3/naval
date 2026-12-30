"use strict";
// Turns the propulsion results into the content of the graph and of the table "Graph values".
// A line is one propeller series or one ship: { name, colour, result }.
globalThis.NavalWeb ??= {};

NavalWeb.propulsionGraphs = (() => {
  const { fixed, power, fuel, speed: speedText } = NavalWeb.numberText;
  const { seriesColour } = NavalWeb.chartScale;
  const { gapNotes } = NavalWeb.resistanceCurve;
  const { pointAtSpeed, areaRatioText, cavitationText } = NavalWeb.propulsionCalculation;
  const OPEN_WATER_POINTS_PER_ROW = 5;

  const GRAPHS = [
    { id: "open_water", text: "Open-water curves", isOfOnePropeller: true },
    { id: "required_power", text: "Required engine power" },
    { id: "propeller_speed", text: "Propeller speed" },
    { id: "efficiency_and_diameter", text: "Efficiency and diameter", isOfOnePropeller: true },
    { id: "area_ratio", text: "Cavitation, Ae/Ao" },
    { id: "fuel_consumption", text: "Fuel consumption" },
    { id: "range", text: "Range" },
  ];
  const decimals = (count) => (value) => fixed(value, count);

  // ------------------------------------------------------------------ against speed

  // What can be read from the result at one speed: null where there is no value
  const quantities = {
    requiredPower: { name: "Required engine power", unit: "kW", text: power,
      read: (point) => point.power.neededRatedPowerW / 1000 },
    propellerSpeed: { name: "Propeller speed", unit: "rpm", text: decimals(1),
      read: (point) => point.power.propellerSpeedRpm },
    efficiency: { name: "Efficiency", unit: "", text: decimals(4),
      read: (point) => point.power.openWater.openWaterEfficiency },
    smallestArea: { name: "Min. Ae/Ao", unit: "", text: decimals(3), warnsAboutArea: true,
      read: (point) => point.smallestAreaRatio },
    fuelPerHour: { name: "Fuel", unit: "L/h", text: fuel, read: (point) => point.fuel?.litresPerH ?? null },
    fuelPerMile: { name: "Fuel", unit: "kg/nm", text: fuel, read: (point) => point.fuel?.kgPerNauticalMile ?? null },
    range: { name: "Range", unit: "nm", text: decimals(0), read: (point) => point.fuel?.rangeNauticalMiles ?? null },
  };
  const QUANTITY_OF_GRAPH = {
    required_power: "requiredPower", propeller_speed: "propellerSpeed", area_ratio: "smallestArea",
    fuel_consumption: "fuelPerHour", range: "range",
  };
  const isFuelGraph = (graphId) => graphId === "fuel_consumption" || graphId === "range";

  const valueAt = (column, speedKnots) => {
    const point = pointAtSpeed(column.line.result, speedKnots);
    return point?.isCalculated ? column.read(point) : null;
  };

  // One line alone has more columns in the table than curves in the graph.
  function tableColumns(lines, graphId) {
    const of = (name) => ({ ...quantities[name], line: lines[0] });
    if (lines.length > 1) {
      return lines.map((line) => ({ ...quantities[QUANTITY_OF_GRAPH[graphId]], line, name: line.name }));
    }
    if (graphId === "area_ratio") {
      const { chosen } = lines[0].result;
      return [of("smallestArea"),
        { name: "Ae/Ao", unit: "", text: areaRatioText, read: () => chosen.expandedAreaRatio, line: lines[0] }];
    }
    if (isFuelGraph(graphId)) return [of("fuelPerHour"), of("fuelPerMile"), of("range")];
    return [of("propellerSpeed"), of("efficiency"), of("requiredPower")];
  }

  // Why a cell has no value, and the warnings of its speed
  function cellAt(column, speedKnots) {
    const { result } = column.line;
    const point = pointAtSpeed(result, speedKnots);
    if (!point?.isCalculated) return { text: "-", note: point?.failureReason ?? result.failure?.text };
    const value = column.read(point);
    const warnings = point.warnings.map(({ text }) => text);
    const cavitation = cavitationText(point.power.openWater.cavitation);
    if (cavitation) warnings.push(cavitation);
    if (column.warnsAboutArea && !point.isAreaSufficient) warnings.push("The chosen Ae/Ao is too small at this speed.");
    const missing = value === null ? [point.fuelFailure || result.fuel.failure?.text].filter(Boolean) : [];
    return {
      text: value === null ? "-" : column.text(value), hasWarning: warnings.length > 0,
      note: [...warnings, ...missing].join("\n"),
    };
  }

  // What the user should know about a curve: gaps, cavitation, a too small blade area, no fuel
  function lineNotes({ name, result }, graphId) {
    if (result.failure) return [`${name}: ${result.failure.text}`];
    const notes = gapNotes(result.curve.map((point) => ({ speedKnots: point.speedKnots, result: point })));
    const firstSpeed = (condition) => {
      const point = result.curve.find((each) => each.isCalculated && condition(each));
      return point && speedText(point.speedKnots);
    };
    const lossFrom = firstSpeed((point) => point.power.openWater.cavitation === "thrust_loss");
    if (lossFrom) {
      notes.push(`Cavitation reduces the thrust at one or more speeds, first at ${lossFrom} kn. `
        + "The efficiency and power are not reliable there.");
    }
    if (graphId === "area_ratio") {
      const tooSmallFrom = firstSpeed((point) => !point.isAreaSufficient);
      if (tooSmallFrom) notes.push(`The chosen Ae/Ao is too small from ${tooSmallFrom} kn.`);
    }
    if (isFuelGraph(graphId)) {
      const failed = result.curve.find((point) => point.fuelFailure);
      if (result.fuel.failure) notes.push(`No fuel results. ${result.fuel.failure.text}`);
      else if (failed) {
        notes.push(`No fuel result at one or more speeds, first at ${speedText(failed.speedKnots)} kn. ${failed.fuelFailure}`);
      }
    }
    return notes.map((note) => `${name}: ${note}`);
  }

  // A horizontal line for the ship on the page
  function referenceOf(lines, graphId) {
    const [{ name, result }] = lines;
    const owner = lines.length > 1 ? `${name}: ` : "";
    if (graphId === "required_power" && result.engine) {
      const value = result.engine.ratedPowerW * result.propellerCount / 1000;
      return { value, text: `${owner}Installed engines ${power(value)} kW` };
    }
    if (graphId === "area_ratio" && result.chosen) {
      const value = result.chosen.expandedAreaRatio;
      return { value, text: `${owner}Ae/Ao ${areaRatioText(value)}` };
    }
    return null;
  }

  // speeds: { curve, table, marked }. `choose` takes a speed.
  function speedGraph(lines, graphId, speeds, choose) {
    const quantity = quantities[QUANTITY_OF_GRAPH[graphId]];
    const columns = lines.map((line) => {
      const column = { ...quantity, line };
      const name = graphId === "area_ratio" ? (lines.length > 1 ? `${line.name}, min. Ae/Ao` : "Min. Ae/Ao") : line.name;
      return {
        name, colour: line.colour, text: quantity.text,
        values: speeds.curve.map((speedKnots) => valueAt(column, speedKnots)), markedValue: valueAt(column, speeds.marked),
      };
    });
    const notes = lines.flatMap((line) => lineNotes(line, graphId));
    const inTable = tableColumns(lines, graphId);
    return {
      chart: {
        xs: speeds.curve, xLabel: "Speed, kn", markedX: speeds.marked, unit: quantity.unit, columns, choose,
        reference: referenceOf(lines, graphId),
        emptyText: speeds.curve.length === 0 ? "Enter a speed range and a step." : notes.join("\n"),
      },
      at: speeds.marked === null ? "" : `At ${speedText(speeds.marked)} kn`,
      notes,
      table: {
        headings: ["Speed, kn", ...inTable.map(({ name, unit }) => (unit ? `${name}, ${unit}` : name))],
        rows: speeds.table.map((speedKnots) => ({
          name: speedText(speedKnots), onChoose: () => choose(speedKnots),
          isMarked: speeds.marked !== null && Math.abs(speedKnots - speeds.marked) < 1e-6,
          chooseText: `Show the results at ${speedText(speedKnots)} knots`,
          cells: inTable.map((column) => cellAt(column, speedKnots)),
        })),
      },
    };
  }

  // ------------------------------------------------------------------- one propeller

  function openWaterGraph(result) {
    const { chosen, openWaterCurve } = result;
    const working = chosen.openWater;
    const coefficients = [
      { name: "KT", read: (point) => point.thrustCoefficient },
      { name: "10 KQ", read: (point) => 10 * point.torqueCoefficient },
      { name: "Efficiency", read: (point) => point.openWaterEfficiency },
      ...(result.seriesId === "ka_ducted"
        ? [{ name: "KT of nozzle", read: (point) => point.nozzleThrustCoefficient }] : []),
    ];
    // The working point has its own row, so its values can be read exactly.
    const rows = [working, ...openWaterCurve.filter((_, i) => i % OPEN_WATER_POINTS_PER_ROW === 0)]
      .sort((a, b) => a.advanceCoefficient - b.advanceCoefficient);
    // The curves of a Gawn-Burrill propeller are for the cavitation number at the design speed.
    const sigma = chosen.cavitationNumber === null ? "" : `, cavitation number ${fixed(chosen.cavitationNumber, 3)}`;
    return {
      chart: {
        xs: openWaterCurve.map((point) => point.advanceCoefficient), xLabel: "Advance ratio J",
        markedX: working.advanceCoefficient, unit: "",
        columns: coefficients.map(({ name, read }, i) => ({
          name, colour: seriesColour(i), text: decimals(4), values: openWaterCurve.map(read), markedValue: read(working),
        })),
      },
      at: `${chosen.name}${sigma}, at J = ${fixed(working.advanceCoefficient, 3)}`,
      notes: [],
      table: {
        headings: ["J", ...coefficients.map(({ name }) => name)],
        rows: rows.map((point) => ({
          name: fixed(point.advanceCoefficient, 4), isMarked: point === working,
          cells: coefficients.map(({ read }) => ({ text: fixed(read(point), 4) })),
        })),
      },
    };
  }

  // `choose` takes a diameter.
  function diameterGraph(result, choose) {
    const { chosen, otherDiameters } = result;
    return {
      chart: {
        xs: otherDiameters.map((each) => each.diameterM), xLabel: "Diameter, m", markedX: chosen.diameterM, unit: "", choose,
        startsAtZero: false,  // the differences are small
        columns: [{
          name: `${chosen.name}, efficiency`, colour: seriesColour(0), text: decimals(4),
          values: otherDiameters.map((each) => each.openWaterEfficiency), markedValue: chosen.openWaterEfficiency,
        }],
        emptyText: "Only one diameter is calculated. Choose Find: Everything with a diameter range.",
      },
      at: `At ${fixed(chosen.diameterM, 3)} m`,
      notes: [],
      table: {
        headings: ["Diameter, m", "P/D", "Propeller speed, rpm", "Efficiency", "Min. Ae/Ao"],
        rows: otherDiameters.map((each) => ({
          name: fixed(each.diameterM, 3), isMarked: Math.abs(each.diameterM - chosen.diameterM) < 1e-6,
          onChoose: () => choose(each.diameterM), chooseText: `Use the diameter ${fixed(each.diameterM, 3)} m`,
          cells: [fixed(each.pitchRatio, 3), fixed(each.rotationRateRpm, 1), fixed(each.openWaterEfficiency, 4),
            each.smallestAreaRatio === null ? "-" : fixed(each.smallestAreaRatio, 3)].map((text) => ({
            text, hasWarning: !each.isAreaSufficient,
            note: each.isAreaSufficient ? "" : "Its Ae/Ao is too small against cavitation.",
          })),
        })),
      },
    };
  }

  // { chart, at, notes, table } of a graph
  function contentOf(lines, graphId, speeds, { chooseSpeed, chooseDiameter }) {
    const [{ result }] = lines;
    if (!GRAPHS.find(({ id }) => id === graphId).isOfOnePropeller) return speedGraph(lines, graphId, speeds, chooseSpeed);
    if (!result.chosen) {
      return {
        chart: { xs: [], xLabel: "", markedX: null, unit: "", columns: [], emptyText: result.failure.text },
        at: "", notes: [], table: { headings: [], rows: [] },
      };
    }
    return graphId === "open_water" ? openWaterGraph(result) : diameterGraph(result, chooseDiameter);
  }

  return { GRAPHS, contentOf };
})();
