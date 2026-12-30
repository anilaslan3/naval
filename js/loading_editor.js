"use strict";
// The table of the weights and tanks of one loading condition, and the buttons that add, copy, rename and
// delete conditions.
globalThis.NavalWeb ??= {};

// conditions: { list(), shownIndex(), shown(), sums(), show(index) } of loading_page.js
// onEdited(): a value is different now. onListChanged(index): a condition is new, renamed or deleted, and this
// one is shown now.
NavalWeb.createLoadingEditor = (definitions, store, conditions, { onEdited, onListChanged }) => {
  const { element, button } = NavalWeb.html;
  const { parse, fixed } = NavalWeb.numberText;
  const { columns } = definitions;
  const { newItem, isUsedBy, paste } = NavalWeb.createLoadingText(definitions);
  const SHOWN_DECIMALS = 4;
  const NAME_COLUMN = 0;
  // The columns with a sum: how it is written
  const TOTALS = {
    mass_t: ({ displacementMassT }) => fixed(displacementMassT, 1),
    lcg_from_aft_perpendicular_m: ({ lcgFromAftPerpendicularM }) => fixed(lcgFromAftPerpendicularM, 3),
    vertical_centre_of_gravity_m: ({ verticalCentreOfGravityM }) => fixed(verticalCentreOfGravityM, 3),
    transverse_centre_of_gravity_m: ({ transverseCentreOfGravityM }) => fixed(transverseCentreOfGravityM, 3),
    free_surface_moment_t_m: ({ freeSurfaceMomentTM }) => fixed(freeSurfaceMomentTM, 1),  // with those of the tanks
  };

  const buttons = element("div", { class: "list-buttons" });
  const message = NavalWeb.createEditorMessage(showNoNote);
  const grid = NavalWeb.createInputGrid({ onChosen: showButtons, onChanged: readCell, onPasted: useText });
  const totalRow = element("tr", {});
  const node = element("div", { class: "table-editor" }, element("div", { class: "list-bar" }, buttons, message.node), grid.node);

  function showNoNote() { message.show(""); }
  const items = () => conditions.shown()?.items ?? [];
  const cellText = (number) => (number === null || number === undefined ? "" : String(Number(number.toFixed(SHOWN_DECIMALS))));
  const massText = (row) => cellText(conditions.sums().massesT[row]) || "-";

  // -------------------------------------------------------------------------- show

  function show() {
    const heading = ({ name, unit, tooltip }) => element("th", { scope: "col", title: tooltip }, `${name}, ${unit}`);
    const cell = (item, row, column, i) => {
      if (isUsedBy(column, item.kind)) {
        return element("td", {}, grid.input(row, i + 1, cellText(item.numbers[column.key]), `${column.name} of ${item.name}, ${column.unit}`));
      }
      const isMass = column.key === "mass_t";
      return element("td", { class: "is-calculated", "data-mass-of": isMass ? row : null }, isMass ? massText(row) : "-");
    };
    grid.show(element("table", { class: "input-grid is-wide" },
      element("thead", {}, element("tr", {}, element("th", { scope: "col" }, "Item"), ...columns.map(heading))),
      element("tbody", {}, ...items().map((item, row) => element("tr", {},
        element("td", { class: "is-name" }, grid.input(row, NAME_COLUMN, item.name, `Name of item ${row + 1}`)),
        ...columns.map((column, i) => cell(item, row, column, i))))),
      element("tfoot", {}, totalRow)));
    showSums();
    showNoNote();
    showButtons();
  }

  // The masses of the tanks and the sums follow every change.
  function showSums() {
    const { totals } = conditions.sums();
    for (const cell of grid.node.querySelectorAll("[data-mass-of]")) cell.textContent = massText(Number(cell.dataset.massOf));
    totalRow.replaceChildren(element("th", { scope: "row" }, "Total"),
      ...columns.map(({ key }) => element("td", {}, totals && TOTALS[key] ? TOTALS[key](totals) : "-")));
  }

  function showButtons() {
    const hasCondition = Boolean(conditions.shown());
    buttons.replaceChildren(
      button("+ Weight", () => addItem("weight")), button("+ Tank", () => addItem("tank")),
      button("− Row", removeRow, { disabled: grid.chosen() === null, title: "The row of the chosen cell" }),
      button("Paste", () => message.askForCells("Item, mass, volume, density, LCG, VCG, TCG, inertia, free surface moment", useText)),
      element("span", { class: "muted" }, "Condition:"),
      hasCondition ? button("Copy as new", copyCondition, { title: "A new condition that starts with the weights and tanks of this one." })
        : button("New", copyCondition),
      button("Rename", askForName, { disabled: !hasCondition }),
      button("Delete", askBeforeDeleting, { disabled: !hasCondition, title: "With all its weights and tanks" }));
  }

  // -------------------------------------------------------------------------- rows

  const changeList = (edit) => store.change((ship) => edit(ship.loading_conditions.conditions));

  // `cell`: the one that the user sees next
  function changeItems(newItems, cell = null) {
    const isFirst = !conditions.shown();
    changeList((list) => {
      if (isFirst) list.push({ name: "Condition 1", items: [] });  // the first weight of a ship
      list[conditions.shownIndex()].items = newItems;
    });
    if (isFirst) onListChanged(0);
    show();
    onEdited();
    if (cell) grid.focus(cell.row, cell.column);
  }

  const addItem = (kind) => changeItems([...items(), newItem(kind)], { row: items().length, column: NAME_COLUMN });

  function removeRow() {
    const { row } = grid.chosen();
    changeItems(items().filter((_, i) => i !== row));
  }

  function readCell(input) {
    const { row, column } = grid.cellOf(input);
    const changeItem = (edit) => {
      changeList((list) => edit(list[conditions.shownIndex()].items[row]));
      showNoNote();
      showSums();
      onEdited();
    };
    const text = input.value.trim();
    if (column === NAME_COLUMN) {
      changeItem((item) => { item.name = text; });
      return;
    }
    const { key } = columns[column - 1];
    const before = cellText(items()[row].numbers[key]);
    if (text === before) return;  // the shown text is rounded, so the number stays
    const number = parse(text);
    if (number === null && text !== "") {
      message.show(`Not a number: "${text.slice(0, 20)}". The cell is unchanged.`, true);
      input.value = before;
      return;
    }
    changeItem((item) => { item.numbers[key] = number; });
    input.value = cellText(number);
  }

  function useText(text) {
    const { row, column } = grid.chosen() ?? { row: items().length, column: NAME_COLUMN };
    const pasted = paste(items(), row, column, text);
    if (pasted.problem) message.show(`${pasted.problem} Nothing was changed.`, true);
    else changeItems(pasted.items);
  }

  // -------------------------------------------------------------------- conditions

  const shownName = () => conditions.nameOf(conditions.shown());

  function copyCondition() {
    const condition = conditions.shown()
      ? { ...structuredClone(conditions.shown()), name: `${shownName()}, copy` } : { name: "Condition 1", items: [] };
    changeList((list) => list.push(condition));
    onListChanged(conditions.list().length - 1);
  }

  const askForName = () => message.askForText("Name of the condition", conditions.shown().name, "Rename", (text) => {
    if (text.trim() === "") return;
    changeList((list) => { list[conditions.shownIndex()].name = text.trim(); });
    onListChanged(conditions.shownIndex());
  });

  const askBeforeDeleting = () => message.ask(`Delete "${shownName()}" with all its weights and tanks?`, "Delete", () => {
    const index = conditions.shownIndex();
    changeList((list) => list.splice(index, 1));
    onListChanged(Math.max(Math.min(index, conditions.list().length - 1), 0));
  });

  return { node, show };
};
