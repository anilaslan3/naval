"use strict";
// The hull as the user enters it. Every number may be missing (null), so that a table can be filled in
// step by step.
//   { form: "waterline_table" or "points_by_station",      only the form in use has values
//     table: { stationPositionsM, waterlineHeightsM, halfBreadthsM: [station][waterline] },
//     stations: [{ positionM, points: [{ heightM, halfBreadthM }] }] }
// The functions that change offsets change the given object.
globalThis.NavalWeb ??= {};

NavalWeb.hullOffsets = (() => {
  const isTable = ({ form }) => form === "waterline_table";
  const hasNoNumber = (numbers) => numbers.every((number) => number === null);
  const emptyPoint = () => ({ heightM: null, halfBreadthM: null });

  function isEmpty(offsets) {
    if (isTable(offsets)) {
      const { stationPositionsM, waterlineHeightsM, halfBreadthsM } = offsets.table;
      return [stationPositionsM, waterlineHeightsM, ...halfBreadthsM].every(hasNoNumber);
    }
    return offsets.stations.every(({ positionM, points }) =>
      hasNoNumber([positionM, ...points.flatMap(({ heightM, halfBreadthM }) => [heightM, halfBreadthM])]));
  }

  const stationCount = (offsets) =>
    (isTable(offsets) ? offsets.table.stationPositionsM : offsets.stations).length;

  // "30 stations, 567 points"
  function sizeText(offsets) {
    if (isTable(offsets)) return `${stationCount(offsets)} stations × ${offsets.table.waterlineHeightsM.length} waterlines`;
    const pointCount = offsets.stations.reduce((sum, { points }) => sum + points.length, 0);
    return `${stationCount(offsets)} stations, ${pointCount} points`;
  }

  // -------------------------------------------------------- the rows and columns

  const addTableStation = ({ table }, row) => {
    table.stationPositionsM.splice(row, 0, null);
    table.halfBreadthsM.splice(row, 0, table.waterlineHeightsM.map(() => null));
  };
  const removeTableStation = ({ table }, row) => {
    table.stationPositionsM.splice(row, 1);
    table.halfBreadthsM.splice(row, 1);
  };
  const addWaterline = ({ table }, column) => {
    table.waterlineHeightsM.splice(column, 0, null);
    for (const row of table.halfBreadthsM) row.splice(column, 0, null);
  };
  const removeWaterline = ({ table }, column) => {
    table.waterlineHeightsM.splice(column, 1);
    for (const row of table.halfBreadthsM) row.splice(column, 1);
  };
  const addStation = ({ stations }, place) =>
    stations.splice(place, 0, { positionM: null, points: [emptyPoint(), emptyPoint()] });
  const addPoint = ({ stations }, station, place) => stations[station].points.splice(place, 0, emptyPoint());

  return {
    isTable, isEmpty, stationCount, sizeText,
    addTableStation, removeTableStation, addWaterline, removeWaterline, addStation, addPoint,
  };
})();
