"use strict";
// The input rows of a page whose numbers, choices and switches the core describes (page_inputs.hpp).
// They are kept in the ship under the id of the page.
globalThis.NavalWeb ??= {};

// page: the definition from the core. onChange() is called after every change of the user.
NavalWeb.createPageInputs = (pageId, page, container, store, onChange) => {
  const { element } = NavalWeb.html;
  const form = NavalWeb.createFieldRows(pageId);
  let makeGroups = () => [];
  let result = null;     // the last result of the open ship, or null
  let lockedBoxes = [];  // { box, read }: a box with a value of the result
  let summaries = [];    // { group, read }: the text at the right of a group title
  let readMessages = () => [];

  const numberField = (key) => page.numbers.find((field) => field.key === key);
  const choice = (key) => page.choices.find((each) => each.key === key);
  const inputs = () => store.current()[pageId];

  function changed({ needsNewBoxes }) {
    if (needsNewBoxes) show();
    onChange();
  }
  function change(edit, needsNewBoxes = false) {
    store.change((ship) => edit(ship[pageId]));
    changed({ needsNewBoxes });
  }

  // ------------------------------------------------------------------------- rows

  function numberBox(key, { label = null, isDisabled = false } = {}) {
    const { emptyText, mayBeNegative } = numberField(key);
    return form.numberBox(key, inputs().numbers[key], { label, emptyText, mayBeNegative, isDisabled },
      (number) => change((each) => { each.numbers[key] = number; }));
  }

  function numberRow(key, label = numberField(key).label) {
    const { unit, tooltip } = numberField(key);
    return form.row(key, label, unit, numberBox(key), { note: tooltip });
  }

  // read(result) gives the text of the box. The user cannot change it.
  function lockedRow(key, label, unit, read, note = "") {
    const box = form.numberBox(key, null, { isDisabled: true }, () => {});
    lockedBoxes.push({ box, read });
    return form.row(key, label, unit, box, { note });
  }

  function choiceRow(key, { options = choice(key).options, choose = null } = {}) {
    return form.choiceRow(key, choice(key).label, options, inputs().choices[key],
      choose ?? ((id) => change((each) => { each.choices[key] = id; }, true)));
  }

  // switchedOn(inputs) can fill boxes that appear with the switch.
  function switchRow(key, { label = null, switchedOn = () => {} } = {}) {
    const { label: usualLabel, tooltip } = page.switches.find((each) => each.key === key);
    return form.row(key, label ?? usualLabel, "", element("input", {
      type: "checkbox", checked: inputs().switches[key],
      onchange: (event) => change((each) => {
        each.switches[key] = event.target.checked;
        if (event.target.checked) switchedOn(each);
      }, true),
    }), { note: tooltip });
  }

  // readSummary(result) gives a short text at the right of the title.
  function group(id, title, readSummary, { isOpen = true }, ...rows) {
    const node = form.group(id, title, { isOpen }, ...rows.filter(Boolean));
    summaries.push({ group: node, read: readSummary });
    return node;
  }

  const choiceText = (key) => choice(key).options.find(({ id }) => id === inputs().choices[key]).text;

  // A value that the program found is a start value for the user. It never replaces an entry.
  function fillWhenEmpty(each, key, value, decimals) {
    if (each.numbers[key] === null && value !== null && value !== undefined) {
      each.numbers[key] = Number(value.toFixed(decimals));
    }
  }

  // ------------------------------------------------------------------------- show

  function show() {
    lockedBoxes = [];
    summaries = [];
    form.rebuild(container, makeGroups);
    showResultValues();
  }

  function showResultValues() {
    for (const { box, read } of lockedBoxes) box.value = (result && read(result)) || "";
    for (const { group: node, read } of summaries) node.querySelector(".group-summary").textContent = read(result) ?? "";
    form.showMessages(readMessages(result));
  }

  // A message of the core, { text, fieldKeys }, at the first of its boxes. Without a box: nothing.
  function messageAt({ text, fieldKeys }, kind) {
    const key = fieldKeys.find((each) => form.rowOf(each));
    return key ? [{ key, kind, text }] : [];
  }
  const coreMessages = ({ failure, warnings }) => [
    ...warnings.flatMap((warning) => messageAt(warning, "warning")), ...(failure ? messageAt(failure, "error") : [])];

  // When values are missing, every empty box has a short text instead.
  const missingMessages = ({ fieldKeys }) => fieldKeys.filter((key) => form.rowOf(key)).map((key) =>
    ({ key, kind: "error", text: NavalWeb.shipFields.fieldOf(key) ? "Enter a number above 0" : "Enter a number" }));

  // The Common values of the page. groupIds: see common_fields.js
  const commonGroup = (waterAt15DegC, groupIds, isOpen = true) =>
    NavalWeb.commonFields.pageGroup(form, pageId, store, waterAt15DegC, changed, { groupIds, isOpen });

  const emptyBoxMessages = (keys) => keys.filter((key) => inputs().numbers[key] === null && form.rowOf(key))
    .map((key) => ({ key, kind: "error", text: "Enter a number" }));

  return {
    form, inputs, change, changed, numberField, numberBox, numberRow, lockedRow, choiceRow, switchRow, group,
    choiceText, fillWhenEmpty, messageAt, coreMessages, missingMessages, emptyBoxMessages, commonGroup,
    // groups: () => [element], made again when a choice changes the boxes. messages: (result) => messages.
    describe(groups, messages) {
      makeGroups = groups;
      readMessages = messages;
    },
    result: () => result,
    show,
    showResult(newResult) {
      result = newResult;
      showResultValues();
    },
    forgetResult: () => { result = null; },
  };
};
