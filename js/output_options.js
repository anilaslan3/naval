"use strict";
// The left side of the Output page: what the file contains.
globalThis.NavalWeb ??= {};

// onChanged() is called after every change of the user.
NavalWeb.createOutputOptions = (container, store, onChanged) => {
  const { element, button } = NavalWeb.html;
  const { CALCULATIONS, USUAL_TITLE } = NavalWeb.outputContent;
  const { shownName } = NavalWeb.shipFields;
  const form = NavalWeb.createFieldRows("output");
  const PARTS = [{ id: "inputs", name: "Inputs" }, { id: "results", name: "Results" }, { id: "checks", name: "Checks" }];
  const AMOUNTS = [{ id: "open_one", text: "The open one" }, { id: "all", text: "All" }, { id: "none", text: "None" }];

  const chosen = {
    format: "pdf", title: "", project: "", preparedBy: "", revision: "", graphs: "open_one", tables: "open_one",
    calculations: new Set(CALCULATIONS.map(({ id }) => id)),
    parts: Object.fromEntries(CALCULATIONS.map(({ id }) => [id, { inputs: true, results: true, checks: true }])),
    otherShips: new Set(),  // ids, besides the open ship
  };

  function change(edit, needsNewBoxes = false) {
    edit();
    if (needsNewBoxes) show();
    onChanged();
  }

  // ------------------------------------------------------------------------- rows

  function formatSwitch() {
    const segment = (id, text) => button(text, () => change(() => { chosen.format = id; }, true),
      { id: `output_format_${id}`, "aria-pressed": String(chosen.format === id), "aria-label": `Write a file for ${text}` });
    return element("div", { class: "two-part-switch format-switch", role: "group", "aria-label": "File" }, segment("pdf", "PDF"), segment("excel", "Excel"));
  }

  const textRow = (key, label, hint) => form.row(key, label, "", element("input", {
    type: "text", id: `output_${key}`, class: "is-name", value: chosen[key], placeholder: hint, autocomplete: "off",
    oninput: (event) => change(() => { chosen[key] = event.target.value; }),
  }), { kind: "is-wide" });

  // set: chosen.calculations or chosen.otherShips
  const toggle = (set, id, isOn) => (isOn ? set.add(id) : set.delete(id));

  const tickBox = (id, isChecked, onChange, attributes = {}) => element("input", {
    type: "checkbox", id: `output_${id}`, checked: isChecked, onchange: (event) => onChange(event.target.checked), ...attributes });

  function shipRow(ship) {
    const { id } = ship;
    const isOpen = id === store.current().id;
    return element("label", { class: "tick-row", title: isOpen ? "The open ship is always in the file." : null },
      tickBox(`ship_${id}`, isOpen || chosen.otherShips.has(id), (isOn) => change(() => toggle(chosen.otherShips, id, isOn)), { disabled: isOpen }),
      element("span", {}, `${shownName(ship)}${isOpen ? " (open)" : ""}`));
  }

  function calculationRow({ id, name }) {
    const isOn = chosen.calculations.has(id);
    return [
      element("label", { class: "tick-row" },
        tickBox(`calculation_${id}`, isOn, (isNowOn) => change(() => toggle(chosen.calculations, id, isNowOn), true)), name),
      ...PARTS.map((part) => tickBox(`${id}_${part.id}`, chosen.parts[id][part.id],
        (isNowOn) => change(() => { chosen.parts[id][part.id] = isNowOn; }),
        { disabled: !isOn, "aria-label": `${name}: ${part.id === "checks" ? "checks and warnings" : part.id}` })),
    ];
  }

  function calculationTable() {
    const areAllOn = chosen.calculations.size === CALCULATIONS.length;
    const chooseAllOrNone = () => change(() => {
      chosen.calculations = new Set(areAllOn ? [] : CALCULATIONS.map(({ id }) => id));
    }, true);
    return element("div", { class: "calculation-ticks" },
      button(areAllOn ? "None" : "All", chooseAllOrNone, { id: "output_all_or_none", "aria-label": areAllOn ? "No calculation" : "All calculations" }),
      ...PARTS.map(({ name }) => element("span", { class: "muted" }, name)),
      ...CALCULATIONS.flatMap(calculationRow));
  }

  const amountRow = (key, label, extra) =>
    form.choiceRow(key, label, AMOUNTS, chosen[key], (id) => change(() => { chosen[key] = id; }), extra);

  // ------------------------------------------------------------------------- show

  function show() {
    const isPdf = chosen.format === "pdf";
    form.rebuild(container, () => [
      formatSwitch(),
      form.group("title_block", "Title block", {}, textRow("title", "Title", USUAL_TITLE), textRow("project", "Project", "-"),
        textRow("preparedBy", "Prepared by", "-"), textRow("revision", "Revision", "-")),
      form.group("ships", "Ships", {}, ...store.ships.map(shipRow)),
      form.group("calculations", "Calculations", {}, calculationTable()),
      form.group("graphs_and_tables", "Graphs and tables", {},
        amountRow("graphs", "Graphs", isPdf ? {} : { isDisabled: true, note: "The Excel file has numbers only." }),
        amountRow("tables", "Tables", { note: "The open one: what the page of the calculation shows now." })),
    ]);
  }

  const twoDigits = (value) => String(value).padStart(2, "0");
  function today() {
    const now = new Date();
    return [now.getFullYear(), twoDigits(now.getMonth() + 1), twoDigits(now.getDate())].join("-");
  }

  return {
    show,
    // See output_content.js
    settings() {
      const { otherShips, calculations, ...settings } = chosen;
      return { ...structuredClone(settings), date: today(), calculations: CALCULATIONS.map(({ id }) => id).filter((id) => calculations.has(id)) };
    },
    // The open ship first
    ships: () => [store.current(), ...store.ships.filter((ship) => ship !== store.current() && chosen.otherShips.has(ship.id))],
    setLocked: (isLocked) => { container.inert = isLocked; },
  };
};
