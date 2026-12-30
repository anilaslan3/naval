"use strict";
// The table of offsets on the Hydrostatics page. It takes typed numbers, cells copied from Excel and files.
globalThis.NavalWeb ??= {};

// onEdited(): the offsets are different now. onStationShown(): another station is shown.
NavalWeb.createOffsetsEditor = (core, store, { onEdited, onStationShown }) => {
  const { element, button } = NavalWeb.html;
  const { parse } = NavalWeb.numberText;
  const hull = NavalWeb.hullOffsets;
  const SHOWN_DECIMALS = 4;  // a tenth of a millimetre

  let station = 0;     // of the points that are shown, from 0

  const buttons = element("div", { class: "list-buttons" });
  const message = NavalWeb.createEditorMessage(showUsualNote);
  const grid = NavalWeb.createInputGrid({ onChosen: cellChosen, onChanged: readCell, onPasted: useText });
  const node = element("div", { class: "table-editor" },
    element("div", { class: "list-bar" }, buttons, message.node), grid.node);

  const offsets = () => store.current().hydrostatics.offsets;
  const cellText = (number) => (number === null ? "" : String(Number(number.toFixed(SHOWN_DECIMALS))));

  // ------------------------------------------------------------------------- cells

  // The cells of the grid: { read(offsets), write(offsets, number), label }. null: an empty corner
  function cellAt(row, column) {
    if (!hull.isTable(offsets())) {
      const key = column === 0 ? "heightM" : "halfBreadthM";
      const point = ({ stations }) => stations[station].points[row];
      return { read: (each) => point(each)[key], write: (each, number) => { point(each)[key] = number; },
        label: `${column === 0 ? "Height" : "Half-breadth"} of point ${row + 1}` };
    }
    if (row === 0 && column === 0) return null;
    const cellOf = (list, i, label) =>
      ({ read: (each) => list(each)[i], write: (each, number) => { list(each)[i] = number; }, label });
    if (row === 0) return cellOf(({ table }) => table.waterlineHeightsM, column - 1, `Height of waterline ${column}`);
    if (column === 0) return cellOf(({ table }) => table.stationPositionsM, row - 1, `Position of station ${row}`);
    return cellOf(({ table }) => table.halfBreadthsM[row - 1], column - 1, `Half-breadth of station ${row}, waterline ${column}`);
  }

  // The number of rows and the names of the rows and columns
  function gridShape() {
    if (!hull.isTable(offsets())) {
      const count = offsets().stations[station]?.points.length ?? 0;
      return { columns: ["Height, m", "Half-breadth, m"], rows: Array.from({ length: count }, (_, i) => String(i + 1)) };
    }
    const { waterlineHeightsM, stationPositionsM } = offsets().table;
    return {
      columns: ["Position, m", ...waterlineHeightsM.map((_, i) => `WL ${i + 1}`)],
      rows: ["Height, m", ...stationPositionsM.map((_, i) => String(i + 1))],
    };
  }

  function inputAt(row, column) {
    const cell = cellAt(row, column);
    return cell && grid.input(row, column, cellText(cell.read(offsets())), `${cell.label}, m`);
  }

  function showGrid() {
    const { columns, rows } = gridShape();
    const isHeading = (row, column) => hull.isTable(offsets()) && (row === 0 || column === 0);
    grid.show(element("table", { class: "input-grid" },
      element("thead", {}, element("tr", {}, ...["", ...columns].map((text) => element("th", { scope: "col" }, text)))),
      element("tbody", {}, ...rows.map((name, row) => element("tr", {}, element("th", { scope: "row" }, name),
        ...columns.map((_, column) => element("td", { class: isHeading(row, column) ? "is-heading" : null }, inputAt(row, column))))))));
  }

  // -------------------------------------------------------------------------- show

  function show() {
    station = Math.min(station, Math.max(hull.stationCount(offsets()), 1) - 1);
    showGrid();
    showUsualNote();
    showButtons();
  }

  function showStation(index) {
    station = index;
    show();
    onStationShown();
  }

  function showUsualNote() {
    message.show(hull.isTable(offsets()) ? "Half-breadths in m. Empty cell: no hull there. 0: on the centreline."
      : `Points of station ${station + 1}, from the keel upward.`);
  }

  function showButtons() {
    const chosen = grid.chosen();
    const isTable = hull.isTable(offsets());
    const hasStations = hull.stationCount(offsets()) > 0;
    const chosenStation = isTable ? (chosen?.row ?? 0) > 0 : hasStations;
    const chosenOther = isTable ? (chosen?.column ?? 0) > 0 : chosen !== null;
    const other = isTable ? "Waterline" : "Point";
    buttons.replaceChildren(
      button("Paste", askForText), fileButton,
      button("+ Station", addStation),
      button("− Station", removeStation, { disabled: !chosenStation, title: "The station of the chosen cell" }),
      button(`+ ${other}`, addOther, { disabled: !isTable && !hasStations }),
      button(`− ${other}`, removeOther, { disabled: !chosenOther, title: `The ${other.toLowerCase()} of the chosen cell` }));
  }

  function cellChosen(cell, before) {
    const isOtherKind = !before || (cell.row > 0) !== (before.row > 0) || (cell.column > 0) !== (before.column > 0);
    if (isOtherKind) showButtons();
  }

  // -------------------------------------------------------------------------- edit

  const change = (edit) => store.change((ship) => edit(ship.hydrostatics.offsets));

  // `cell`: the one that the user sees next
  function changeShape(edit, cell = null) {
    change(edit);
    show();
    onEdited();
    if (cell) grid.focus(cell.row, cell.column);
  }

  function readCell(input) {
    const { row, column } = grid.cellOf(input);
    const cell = cellAt(row, column);
    const before = cell.read(offsets());
    if (input.value.trim() === cellText(before)) return;  // the shown text is rounded, so the number stays
    const number = parse(input.value);
    if (number === null && input.value.trim() !== "") {
      message.show(`Not a number: "${input.value.trim().slice(0, 20)}". The cell is unchanged.`, true);
      input.value = cellText(before);
      return;
    }
    change((each) => cell.write(each, number));
    input.value = cellText(number);
    showUsualNote();
    onEdited();
  }

  function addStation() {
    const chosen = grid.chosen();
    if (hull.isTable(offsets())) {
      const row = chosen?.row > 0 ? chosen.row : hull.stationCount(offsets());
      changeShape((each) => hull.addTableStation(each, row), { row: row + 1, column: 0 });
      return;
    }
    const place = Math.min(station + 1, hull.stationCount(offsets()));
    change((each) => hull.addStation(each, place));
    onEdited();
    showStation(place);
  }

  function removeStation() {
    if (hull.isTable(offsets())) {
      const { row } = grid.chosen();
      changeShape((each) => hull.removeTableStation(each, row - 1));
      return;
    }
    const removed = station;
    message.ask(`Remove station ${removed + 1} with its ${offsets().stations[removed].points.length} points?`, "Remove", () => {
      change((each) => each.stations.splice(removed, 1));
      onEdited();
      showStation(Math.max(removed - 1, 0));
    });
  }

  function addOther() {
    const chosen = grid.chosen();
    if (hull.isTable(offsets())) {
      const column = chosen?.column > 0 ? chosen.column : offsets().table.waterlineHeightsM.length;
      changeShape((each) => hull.addWaterline(each, column), { row: 0, column: column + 1 });
      return;
    }
    const place = chosen ? chosen.row + 1 : offsets().stations[station].points.length;
    changeShape((each) => hull.addPoint(each, station, place), { row: place, column: 0 });
  }

  function removeOther() {
    const { row, column } = grid.chosen();
    if (hull.isTable(offsets())) changeShape((each) => hull.removeWaterline(each, column - 1));
    else changeShape((each) => each.stations[station].points.splice(row, 1));
  }

  // ------------------------------------------------------------------- replace all

  function replaceAll(newOffsets) {
    store.change((ship) => { ship.hydrostatics.offsets = newOffsets; });
    onEdited();
    showStation(0);
  }

  function changeForm(form) {
    if (form === offsets().form) return;
    if (form === "points_by_station") {
      replaceAll(core.offsetsAsPointsByStation(offsets()));
      return;
    }
    const { offsets: table, failure } = core.offsetsAsWaterlineTable(store.current().hydrostatics);
    if (table === null) message.show(`Not changed. ${failure}`, true);
    else if (hull.isEmpty(offsets())) replaceAll(table);
    else {
      message.ask("A waterline table has less detail than points by station. It keeps the heights that at least two stations have "
        + `(${hull.sizeText(table)}). Points between them and separate deck edges are lost, and this cannot be undone.`,
      "Change to a waterline table", () => replaceAll(table));
    }
  }

  function useText(text) {
    const { offsets: read, problem } = NavalWeb.offsetsText.read(text, offsets().form);
    if (problem) {
      message.show(`Not used. ${problem}`, true);
      return;
    }
    const use = () => {
      replaceAll(read);
      message.show(`Offsets replaced: ${hull.sizeText(read)}`);
    };
    if (hull.isEmpty(offsets())) use();
    else message.ask(`Replace all offsets of this ship? Now: ${hull.sizeText(offsets())}. New: ${hull.sizeText(read)}.`, "Replace", use);
  }

  const askForText = () => message.askForCells(hull.isTable(offsets())
    ? "Heights in the first row, station positions in the first column"
    : "Three columns: station position, height, half-breadth", useText);

  const filePicker = element("input", {
    type: "file", accept: ".csv,.txt,text/plain,text/csv", hidden: true,
    onchange: async () => {
      const [file] = filePicker.files;
      filePicker.value = "";  // the same file can be opened again
      if (!file) return;
      try {
        useText(await file.text());
      } catch (error) {
        message.show(`Cannot open ${file.name}: ${error.message}`, true);
      }
    },
  });
  const fileButton = button("Open file", () => filePicker.click());
  node.append(filePicker);

  return { node, show, showStation, changeForm, station: () => station };
};
