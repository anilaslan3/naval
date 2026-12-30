"use strict";
// The input boxes of one page: a label, a box, a unit, and a message below them.
globalThis.NavalWeb ??= {};

NavalWeb.createFieldRows = (pageId) => {
  const { element, choiceBox } = NavalWeb.html;
  const { parse, input: inputText } = NavalWeb.numberText;
  // The more important kind wins at a box: { key, kind, text }.
  const IMPORTANCE = { note: 1, changed: 2, warning: 3, error: 4 };
  const NOT_A_NUMBER = "This is not a number";

  let rows = new Map();        // field key -> { node, note }
  let wrongTexts = new Set();  // keys of boxes with a text that is not a number
  const groupIsOpen = new Map();

  const idOf = (key) => `${pageId}_${key}`;  // every page has a box for the speed

  // `control` is a box, or an element with several boxes, which have their own labels.
  function row(key, label, unit, control, { note = "", tooltip = null, kind = "" } = {}) {
    const isBox = "input, select, button";
    const labelled = control.matches(isBox) ? control : control.querySelector(isBox);
    const noteId = `${idOf(key)}_note`;
    labelled.id ||= idOf(key);
    labelled.setAttribute("aria-describedby", noteId);
    const node = element("div", { class: `field ${kind}`, title: tooltip },
      element("label", { for: labelled.id }, label), control,
      kind === "" ? element("span", { class: "unit" }, unit) : null,
      element("p", { class: "field-note", id: noteId }, note));
    rows.set(key, { node, note });
    return node;
  }

  // A box for a number. An empty box gives null.
  function numberBox(key, value, options, onChange) {
    const { emptyText = "-", mayBeNegative = false, label = null, isDisabled = false } = options;
    return element("input", {
      type: "text", id: idOf(key), value: numberInBox(value), disabled: isDisabled,
      inputmode: mayBeNegative ? "text" : "decimal",  // the number keyboard of an iPhone has no minus
      autocomplete: "off", spellcheck: "false", placeholder: emptyText, "aria-label": label,
      oninput: (event) => {
        const text = event.target.value;
        const number = parse(text);
        if (text.trim() !== "" && number === null) wrongTexts.add(key);
        else wrongTexts.delete(key);
        onChange(number);
      },
    });
  }
  const numberInBox = (value) => (value === null || value === undefined ? "" : inputText(value));

  const choiceRow = (key, label, options, chosenId, onChoose, extra = {}) =>
    row(key, label, "", choiceBox(options, chosenId, onChoose, { disabled: extra.isDisabled }), { kind: "is-wide", ...extra });

  // A part of the inputs that can be closed. `summary` is a short text at the right of its title.
  function group(id, title, { isOpen = true, summary = "" } = {}, ...content) {
    return element("details", {
      class: "group", open: groupIsOpen.get(id) ?? isOpen,
      ontoggle: (event) => groupIsOpen.set(id, event.target.open),
    }, element("summary", {}, element("span", {}, title), element("span", { class: "group-summary" }, summary)),
      element("div", { class: "group-content" }, ...content));
  }

  // A row can have two boxes, and then it has the key of the first one.
  const rowKeyOf = (key) => (rows.has(key) ? key
    : [...rows].find(([, { node }]) => node.querySelector(`[id="${idOf(key)}"]`))?.[0]);

  function showMessages(messages) {
    const shown = new Map();
    const add = ({ key, kind, text }) => {
      const before = shown.get(key);
      if (before && IMPORTANCE[before.kind] > IMPORTANCE[kind]) return;
      const isMore = before?.kind === kind && before.text !== text;
      shown.set(key, { kind, text: isMore ? `${before.text}\n${text}` : text });
    };
    for (const message of messages) {
      if (![...wrongTexts].some((key) => rowKeyOf(key) === message.key)) add(message);
    }
    for (const key of wrongTexts) add({ key: rowKeyOf(key), kind: "error", text: NOT_A_NUMBER });
    for (const [key, { node, note }] of rows) {
      const { kind, text } = shown.get(key) ?? { kind: "note", text: note };
      for (const each of ["changed", "warning", "error"]) node.classList.toggle(`is-${each}`, each === kind);
      const noteNode = node.querySelector(".field-note");
      noteNode.textContent = text;
      noteNode.classList.toggle("is-message", shown.has(key));  // not the explanation that is always there
    }
  }

  // Builds all boxes again. The box that the user is in stays the active one.
  function rebuild(container, makeContent) {
    const activeId = container.contains(document.activeElement) ? document.activeElement.id : "";
    rows = new Map();
    wrongTexts = new Set();
    container.replaceChildren(...makeContent());
    if (activeId) document.getElementById(activeId)?.focus({ preventScroll: true });
  }

  return {
    row, numberBox, choiceRow, group, showMessages, rebuild,
    rowOf: (key) => rows.get(key)?.node,
    // The value of a locked box, which a calculation gives
    showNumber: (key, value) => { rows.get(key).node.querySelector("input").value = numberInBox(value); },
    shownNumber: (key) => parse(rows.get(key).node.querySelector("input").value),
    openGroup: (id, isOpen) => groupIsOpen.set(id, isOpen),
  };
};
