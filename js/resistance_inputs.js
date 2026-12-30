"use strict";
// The inputs of the Resistance page: the Common values and the inputs of the shown method.
globalThis.NavalWeb ??= {};

NavalWeb.createResistanceInputs = (container, core, store, shownMethod, onChange) => {
  const { element, choiceBox } = NavalWeb.html;
  const { commonFields } = NavalWeb;
  const PAGE_ID = "resistance";
  const form = NavalWeb.createFieldRows(PAGE_ID);

  function changed({ needsNewBoxes }) {
    if (needsNewBoxes) show();
    onChange();
  }

  function methodRow(field, inputs, notes) {
    const value = inputs[field.key];
    const setValue = (number, needsNewBoxes = false) => {
      store.change((ship) => { ship.methodInputs[shownMethod().id][field.key] = number; });
      changed({ needsNewBoxes });
    };
    let control;
    if (field.isSwitch) {
      control = element("input", {
        type: "checkbox", checked: value === 1, onchange: (event) => setValue(event.target.checked ? 1 : 0, true),
      });
    } else if (field.choices.length > 0) {
      control = choiceBox(field.choices.map((choice) => ({ id: String(choice.value), text: choice.text })),
        String(value), (id) => setValue(Number(id)));
    } else {
      control = form.numberBox(field.key, value,
        { emptyText: field.mayBeEmpty ? field.emptyText : "-", mayBeNegative: field.mayBeNegative }, setValue);
    }
    return form.row(field.key, field.label, field.unit, control, { note: notes[field.key] ?? field.tooltip });
  }

  // The two papers define the beam and the deadrise differently. The entered values stay.
  function savitskyNotes(inputs) {
    return inputs.apply_blount_fox_correction === 1
      ? { planing_beam_m: "Enter the maximum chine beam",
          deadrise_deg: "Enter the deadrise at mid-chine length" }
      : { planing_beam_m: "Average chine beam", deadrise_deg: "Average deadrise" };
  }

  function methodGroup() {
    const method = shownMethod();
    const inputs = store.current().methodInputs[method.id];
    const notes = method.id === "savitsky" ? savitskyNotes(inputs) : {};
    return form.group("method", method.name, {},
      ...method.fields
        .filter((field) => !field.shownWithSwitch || inputs[field.shownWithSwitch] === 1)
        .map((field) => methodRow(field, inputs, notes)));
  }

  const show = () => form.rebuild(container, () => [
    commonFields.pageGroup(form, PAGE_ID, store, core.waterAt15DegC, changed,
      { hasManeuveringValues: false, isOpen: true }),
    methodGroup(),
  ]);

  // Marks the boxes that the result at the speed of the ship is about.
  function showMessages(result) {
    const ship = store.current();
    const messages = [...commonFields.speedMessages(store.valuesUsedBy(PAGE_ID).values),
      ...commonFields.pageMessages(ship, PAGE_ID)];
    const add = (key, kind, text) => { if (key) messages.push({ key, kind, text }); };
    for (const key of result?.missingFieldKeys ?? []) add(key, "error", "Enter a number");
    add(result?.failure?.fieldKeys[0], "error", result?.failureReason);
    for (const warning of result?.warnings ?? []) add(warning.fieldKeys[0], "warning", warning.text);
    form.showMessages(messages);
  }

  return { show, showMessages };
};
