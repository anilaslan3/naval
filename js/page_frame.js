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
  const charts = element("div", { class: "charts" });
  const notes = element("div", { class: "graph-notes" });
  const tables = tableParts ? tabs(`${pageId}-table`, tableParts) : null;
  const table = element("div", { class: "table-frame" });
  if (tables) table.append(...Object.values(tables.panels));

  const bar = element("div", { class: "selection-bar" },
    ...Object.entries(titledChoices).map(([title, control]) => (control.matches("select")
      ? element("label", { class: "titled" }, title, control)
      : element("div", { class: "titled", role: "group", "aria-label": title }, title, control))));

  // items: [{ name, colour, value, isDashed }], the value is optional. `at` says for which speed or
  // time the values are.
  function showLegend(items, at) {
    legend.replaceChildren(...items.map(({ name, colour, value, isDashed }) =>
      element("span", { class: isDashed ? "item is-dashed" : "item", style: `--curve: ${colour}` }, value === undefined ? name : `${name}: ${value}`)),
      element("span", { class: "at-point" }, at));
  }

  // A place for one chart. A page with more than one shows them in turn.
  function addChartArea() {
    const area = element("div", { class: "chart" });
    charts.append(area);
    return area;
  }

  const listeners = { validation: () => {} };
  const output = tabs(pageId, [{ id: "results", title: "Results" }, { id: "validation", title: "Validation" }],
    (id) => { if (id === "validation") listeners.validation(); });

  const main = element("main", { class: "page calculation-page", id: `${pageId}-page`, hidden: true },
    inputs,
    element("section", { class: "column graph-column", "aria-label": "Graph and table" },
      bar, legend, charts, notes, tables?.bar, table),
    element("section", { class: "column output-column", "aria-label": "Results and validation" },
      output.bar, ...Object.values(output.panels)));
  output.show("results");
  tables?.show(tableParts[0].id);

  return {
    main, inputs, notes, table, showLegend, addChartArea,
    tables: tables?.panels,
    results: output.panels.results,
    validation: output.panels.validation,
    isValidationShown: () => !output.panels.validation.hidden,
    onValidationShown: (listener) => { listeners.validation = listener; },
    setValidationMark: (mark) => output.setTitle("validation", mark ? `Validation ${mark}` : "Validation"),
  };
};
