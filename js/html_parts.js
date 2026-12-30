"use strict";
// Small helpers that make parts of the page.
globalThis.NavalWeb ??= {};

NavalWeb.html = (() => {
  const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

  function fill(node, attributes, children) {
    for (const [name, value] of Object.entries(attributes)) {
      if (value === false || value === null || value === undefined) continue;
      if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
      else node.setAttribute(name, value === true ? "" : value);
    }
    node.append(...children.filter((child) => child !== null && child !== undefined));
    return node;
  }

  // element("p", { class: "muted" }, "text", otherElement). A text is never read as HTML.
  const element = (tag, attributes = {}, ...children) =>
    fill(document.createElement(tag), attributes, children);

  const svg = (tag, attributes = {}, ...children) =>
    fill(document.createElementNS(SVG_NAMESPACE, tag), attributes, children);

  const button = (text, onclick, attributes = {}) =>
    element("button", { type: "button", onclick, ...attributes }, text);

  const box = (kind, text) => element("p", { class: `box is-${kind}` }, text);

  const nameValueRow = (name, value, kind = "") =>
    element("div", { class: `name-value ${kind}` }, element("span", {}, name), element("span", {}, value));

  const largeNumber = (number, unit, name) => [
    element("p", { class: "large-number" }, number, unit.startsWith("°") ? "" : " ", element("small", {}, unit)),
    element("p", {}, name),
  ];

  // A check with its sign. kind: "ok", "warning" or "information"
  function checkRow(kind, name, text) {
    const sign = { ok: "✓", warning: "!", information: "i" }[kind];
    return element("div", { class: `check-row is-${kind}` },
      element("span", { class: "sign", "aria-hidden": "true" }, sign),
      element("div", {}, element("p", {}, name), element("p", { class: "muted" }, text)));
  }

  // The warnings with a title that counts them, or nothing
  function warningBoxes(texts) {
    if (texts.length === 0) return [];
    return [element("h2", {}, texts.length === 1 ? "1 warning" : `${texts.length} warnings`),
      ...texts.map((text) => box("warning", text))];
  }

  // A drop-down. options: [{ id, text, isDisabled, group }]. Neighbours with the same group get its
  // name as a heading.
  function choiceBox(options, chosenId, onChoose, attributes = {}) {
    const select = element("select", { ...attributes, onchange: (event) => onChoose(event.target.value) });
    setChoices(select, options, chosenId);
    return select;
  }

  function setChoices(select, options, chosenId) {
    select.replaceChildren();
    let heading = null;
    for (const { id, text, isDisabled, group } of options) {
      if (group && heading?.label !== group) {
        heading = element("optgroup", { label: group });
        select.append(heading);
      }
      (group ? heading : select).append(
        element("option", { value: id, selected: id === chosenId, disabled: isDisabled }, text));
    }
  }

  // Parts of which one is shown: [{ id, title }]. Gives { bar, panels: { <id>: element }, show, shownId, setTitle }.
  function tabs(name, parts, onShown = () => {}) {
    const buttons = {};
    const panels = {};
    const show = (id) => {
      for (const part of parts) {
        panels[part.id].hidden = part.id !== id;
        buttons[part.id].setAttribute("aria-selected", String(part.id === id));
      }
      onShown(id);
    };
    for (const { id, title } of parts) {
      buttons[id] = button(title, () => show(id),
        { role: "tab", id: `${name}-${id}-tab`, "aria-controls": `${name}-${id}` });
      panels[id] = element("div",
        { role: "tabpanel", id: `${name}-${id}`, "aria-labelledby": `${name}-${id}-tab`, class: "tab-panel" });
    }
    return {
      bar: element("div", { class: "tabs", role: "tablist" }, ...Object.values(buttons)),
      panels,
      show,
      shownId: () => parts.find(({ id }) => !panels[id].hidden).id,
      setTitle: (id, title) => { buttons[id].textContent = title; },
    };
  }

  // rows: [{ name, cells: [{ text, note, hasWarning }], isMarked, hasWarning, onChoose, chooseText }].
  // With onChoose the row can be clicked, and its name is a button for the keyboard.
  function table(headings, rows) {
    const cell = ({ text, note, hasWarning }) =>
      element("td", { class: hasWarning ? "has-warning" : null, title: note || null }, text);
    const nameCell = ({ name, hasWarning, onChoose, chooseText }) => element("th", {
      scope: "row", class: `${onChoose ? "is-button" : ""} ${hasWarning ? "has-warning" : ""}`.trim() || null,
    }, onChoose ? element("button", { type: "button", class: "row-button", "aria-label": chooseText }, name) : name);
    const rowOf = (row) => element("tr", { class: row.isMarked ? "is-marked" : null, onclick: row.onChoose },
      nameCell(row), ...row.cells.map(cell));
    return element("table", {},
      element("thead", {}, element("tr", {}, ...headings.map((text) => element("th", { scope: "col" }, text)))),
      element("tbody", {}, ...rows.map(rowOf)));
  }

  const byId = (id) => document.getElementById(id);

  return {
    element, svg, button, box, nameValueRow, largeNumber, checkRow, warningBoxes, choiceBox, setChoices, tabs, table, byId,
  };
})();
