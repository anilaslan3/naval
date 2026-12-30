"use strict";
// The frame of a calculation page: inputs, graph with table, and results. A wide screen shows them
// side by side, a phone one at a time (see css/layout.css).
globalThis.NavalWeb ??= {};

// titledChoices: { "Model": element, ... } for the bar above the graph.
// tableParts: [{ id, title }] when the page has more than one table.
NavalWeb.createPageFrame = (pageId, titledChoices, tableParts = null) => {
  const { element, tabs } = NavalWeb.html;

  const inputs = element("section", { class: "column inputs-column", "aria-label": "Inputs" });
  const legend = element("div", { class: "legend" });
  const progress = element("p", { class: "progress", role: "status", hidden: true }, "Calculating…");
  const charts = element("div", { class: "charts" }, progress);
  const notes = element("div", { class: "graph-notes" });
  const listeners = { validation: () => {}, table: () => {} };
  const tables = tableParts ? tabs(`${pageId}-table`, tableParts, () => listeners.table()) : null;
  const table = element("div", { class: "table-frame" });
  if (tables) table.append(...Object.values(tables.panels));

  const bar = element("div", { class: "selection-bar" },
    ...Object.entries(titledChoices).map(([title, control]) => (control.matches("select")
      ? element("label", { class: "titled" }, title, control)
      : element("div", { class: "titled", role: "group", "aria-label": title }, title, control))));

  // items: [{ name, colour, value, isDashed, isArea }], the value is optional. `at` says for which speed or
  // time the values are.
  let shownLegend = { items: [], at: "" };
  function showLegend(items, at) {
    shownLegend = { items, at };
    legend.replaceChildren(...items.map(({ name, colour, value, isDashed, isArea }) =>
      element("span", { class: `item${isDashed ? " is-dashed" : ""}${isArea ? " is-area" : ""}`, style: `--curve: ${colour}` }, value === undefined ? name : `${name}: ${value}`)),
      element("span", { class: "at-point" }, at));
  }

  // A place for one chart. A page with more than one shows them in turn.
  function addChartArea() {
    const area = element("div", { class: "chart" });
    charts.append(area);
    return area;
  }

  const output = tabs(pageId, [{ id: "results", title: "Results" }, { id: "validation", title: "Validation" },
    ...(NavalWeb.hasNotes() ? [{ id: "notes", title: "Notes" }] : [])],
  (id) => {
    if (id === "validation") listeners.validation();
    if (id === "notes") moduleNotes.showChosen();
  });
  const moduleNotes = NavalWeb.hasNotes() ? NavalWeb.createNotesPanel(output.panels.notes) : null;

  const main = element("main", { class: "page calculation-page", id: `${pageId}-page`, hidden: true },
    inputs,
    element("section", { class: "column graph-column", "aria-label": "Graph and table" },
      bar, legend, charts, notes, tables?.bar, table),
    element("section", { class: "column output-column", "aria-label": "Results, validation and notes" },
      output.bar, ...Object.values(output.panels)));
  output.show("results");
  tables?.show(tableParts[0].id);

  return {
    main, inputs, notes, table, showLegend, addChartArea,
    showProgress(isCalculating, text = "Calculating…") {
      progress.hidden = !isCalculating;
      progress.textContent = text;
    },
    legend: () => shownLegend,
    tables: tables?.panels,
    tableParts,
    shownTableId: () => tables?.shownId() ?? null,
    showTable: (id) => tables?.show(id),
    onTableShown: (listener) => { listeners.table = listener; },
    results: output.panels.results,
    validation: output.panels.validation,
    // See notes_panel.js. These do nothing in a site without the notes.
    setModuleNotes: (notes, chosenId) => moduleNotes?.setNotes(notes, chosenId),
    onModuleNotesChosen: (listener) => moduleNotes?.onChosen(listener),
    isValidationShown: () => !output.panels.validation.hidden,
    onValidationShown: (listener) => { listeners.validation = listener; },
    setValidationMark: (mark) => output.setTitle("validation", mark ? `Validation ${mark}` : "Validation"),
  };
};
