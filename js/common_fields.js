"use strict";
// The boxes of the Common values. The Common page and the inputs of every other page use the same.
globalThis.NavalWeb ??= {};

NavalWeb.commonFields = (() => {
  const { element, button } = NavalWeb.html;
  const { input: inputText } = NavalWeb.numberText;
  const fields = NavalWeb.shipFields;

  // The groups of a page: [{ title, rows }].
  // used: { values, water }. actions: { waterAt15DegC, setValue(key, value), setWater(water) }.
  function groups(form, used, actions, { isEditable, hasManeuveringValues }) {
    const box = (key, label = null) => {
      const { mayBeNegative } = fields.fieldOf(key);
      return form.numberBox(key, used.values[key], { mayBeNegative, label, isDisabled: !isEditable },
        (value) => actions.setValue(key, value));
    };
    const row = ({ key, label, unit }) => form.row(key, label, unit, box(key));
    const speedRange = () => element("div", { class: "two-boxes" },
      box("lowest_speed_knots", "Lowest speed"), "-", box("highest_speed_knots", "Highest speed"));

    const main = [
      { title: "Speed", rows: [
        row(fields.fieldOf("ship_speed_knots")),
        form.row("lowest_speed_knots", "Speed range", "kn", speedRange()),
        row(fields.fieldOf("speed_step_knots"))] },
      { title: "Main dimensions", rows: [...fields.mainDimensions,
        ...(hasManeuveringValues ? fields.centreOfGravity : [])].map(row) },
      { title: "Water", rows: waterRows(form, used.water, actions, isEditable) },
    ];
    return hasManeuveringValues
      ? [...main, { title: "Rudder", rows: fields.rudder.map(row) },
        { title: "Propeller", rows: fields.propeller.map(row) }]
      : main;
  }

  const waterInUse = (water, waterAt15DegC) =>
    (water.choice === "own_values" ? water : waterAt15DegC(water.choice === "seawater"));

  function waterRows(form, water, actions, isEditable) {
    const inUse = waterInUse(water, actions.waterAt15DegC);
    // Own values start from the water that was shown until now.
    const choose = (choice) => actions.setWater(choice === "own_values"
      ? { choice, densityKgPerM3: inUse.densityKgPerM3, kinematicViscosityM2PerS: inUse.kinematicViscosityM2PerS }
      : { ...water, choice });
    const isLocked = !isEditable || water.choice !== "own_values";
    const ownBox = (key, member, factor) =>
      form.numberBox(key, inUse[member] === null ? null : inUse[member] * factor, { isDisabled: isLocked },
        (number) => actions.setWater({ ...actions.currentWater(), [member]: number === null ? null : number / factor }));
    return [
      form.choiceRow("water", "Water", fields.waterChoices, water.choice, choose, { isDisabled: !isEditable }),
      form.row("water_density_kg_per_m3", "Density", "kg/m³",
        ownBox("water_density_kg_per_m3", "densityKgPerM3", 1)),
      // Shown as a multiple of 1e-6 m2/s, because the SI number is hard to read.
      form.row("water_kinematic_viscosity_m2_per_s", "Viscosity × 10⁶", "m²/s",
        ownBox("water_kinematic_viscosity_m2_per_s", "kinematicViscosityM2PerS", 1e6)),
    ];
  }

  // ------------------------------------------------------- the Common part of another page

  // Its boxes are locked until "Edit here" is on. Then a change stays on that page.
  function pageGroup(form, pageId, store, waterAt15DegC, changed, { hasManeuveringValues, isOpen }) {
    const isEditable = store.current().pageValues[pageId].isOn;
    const rebuildAfter = (change) => () => {
      change();
      changed({ needsNewBoxes: true });
    };
    const editSwitch = element("input", {
      type: "checkbox", role: "switch", class: "switch", id: `${pageId}_edit_here`, checked: isEditable,
      onchange: () => {
        form.openGroup("common", true);
        rebuildAfter(() => store.setEditHere(pageId, !isEditable))();
      },
    });
    const parts = groups(form, store.valuesUsedBy(pageId), {
      waterAt15DegC,
      currentWater: () => store.valuesUsedBy(pageId).water,
      setValue(key, value) {
        store.setPageValue(pageId, key, value);
        changed({ needsNewBoxes: false });
      },
      setWater(water) {
        const before = store.valuesUsedBy(pageId).water.choice;
        store.setPageWater(pageId, water);
        changed({ needsNewBoxes: water.choice !== before });
      },
    }, { isEditable, hasManeuveringValues });
    const group = form.group("common", "Common", { isOpen },
      element("div", { class: "common-note" },
        element("p", { class: "muted" }, isEditable
          ? "Changes stay on this page."
          : "From the Common page. Turn on \"Edit here\" to change a value for this page only."),
        isEditable ? button("Back to Common", rebuildAfter(() => store.goBackToCommon(pageId))) : null),
      ...parts.flatMap(({ title, rows }) => [element("h3", {}, title), ...rows]));
    // The switch lies over the title and not inside it, so a tap on it does not close the group.
    return element("div", { class: "common-group" }, group,
      element("label", { class: "edit-here" }, "Edit here", editSwitch));
  }

  // ----------------------------------------------------------------- messages at the boxes

  const numberOrDash = (value) => (value === null || value === undefined ? "-" : inputText(value));

  // "26 kn", or "15 - 35 kn" for the speed range, which is one row with two boxes.
  function rowText(key, values) {
    const { unit } = fields.fieldOf(key);
    return key === "lowest_speed_knots"
      ? `${numberOrDash(values.lowest_speed_knots)} - ${numberOrDash(values.highest_speed_knots)} ${unit}`
      : `${numberOrDash(values[key])} ${unit}`;
  }

  // The rows where a page has its own value: { key, text }, with the text of the value in `shown`.
  function ownRows(own, shown) {
    if (!own.isOn) return [];
    const keys = new Set(Object.keys(own.values)
      .map((key) => (key === "highest_speed_knots" ? "lowest_speed_knots" : key)));
    const rows = [...keys].map((key) => ({ key, text: rowText(key, shown.values) }));
    if (own.water) {
      rows.push({ key: "water", text: fields.waterChoices.find(({ id }) => id === shown.water.choice).text });
    }
    return rows;
  }

  // On a page: the Common value of every row that has its own value there.
  const pageMessages = (ship, pageId) => ownRows(ship.pageValues[pageId], ship)
    .map(({ key, text }) => ({ key, kind: "changed", text: `Common: ${text}` }));

  // On the Common page: what another page uses instead.
  const commonPageMessages = (store, pages) => pages.filter(({ id }) => store.current().pageValues[id])
    .flatMap(({ id, title }) => ownRows(store.current().pageValues[id], store.valuesUsedBy(id))
      .map(({ key, text }) => ({ key, kind: "note", text: `${title} page uses ${text}` })));

  function speedMessages(values) {
    const messages = Object.entries(fields.speedRangeProblems(values))
      .map(([key, text]) => ({ key, kind: "error", text }));
    if (!(values.ship_speed_knots > 0)) {
      messages.push({ key: "ship_speed_knots", kind: "error", text: "Enter a number above 0" });
    }
    return messages;
  }

  // What an empty box means, for the boxes that may stay empty.
  const emptyNotes = (values) => fields.all.filter(({ key, emptyNote }) => emptyNote && values[key] === null)
    .map(({ key, emptyNote }) => ({ key, kind: "note", text: emptyNote }));

  return { groups, waterInUse, pageGroup, pageMessages, commonPageMessages, speedMessages, emptyNotes };
})();
