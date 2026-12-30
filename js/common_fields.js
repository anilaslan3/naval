"use strict";
// The boxes of the Common values. The Common page and the inputs of every other page use the same.
globalThis.NavalWeb ??= {};

NavalWeb.commonFields = (() => {
  const { element, button } = NavalWeb.html;
  const { input: inputText, speed: speedText } = NavalWeb.numberText;
  const fields = NavalWeb.shipFields;
  const PROPULSION_PAGE = "propulsion_page";  // the source of a linked propeller

  const { fieldOf } = fields;
  const DRAFTS = ["draught_forward_m", "draught_aft_m"];
  const HEIGHT = "vertical_centre_of_gravity_m";
  const LENGTH = "length_between_perpendiculars_m";
  const numbersOf = (list) => list.map(({ key }) => key);

  // The groups that a page can have, by id. The rows of "speed" and "water" are special.
  const GROUPS = {
    speed: { title: "Speed" },
    one_speed: { title: "Speed", keys: ["ship_speed_knots"] },
    main_dimensions: { title: "Main dimensions", keys: numbersOf(fields.mainDimensions) },
    main_dimensions_and_lcg: {
      title: "Main dimensions", keys: numbersOf([...fields.mainDimensions, ...fields.centreOfGravity]) },
    all_dimensions: {
      title: "Main dimensions",
      keys: numbersOf([...fields.mainDimensions, ...fields.centreOfGravityHeight, ...fields.centreOfGravity]) },
    hull_frame: { title: "Main dimensions", keys: [LENGTH, "moulded_breadth_m", ...DRAFTS] },
    loading: {
      title: "Main dimensions",
      keys: ["waterline_length_m", LENGTH, "moulded_breadth_m", "displacement_volume_m3", ...DRAFTS, HEIGHT] },
    hull_size: { title: "Main dimensions", keys: [LENGTH, "moulded_breadth_m", ...DRAFTS, "displacement_volume_m3"] },
    hull_and_kg: { title: "Main dimensions", keys: [LENGTH, ...DRAFTS, HEIGHT] },
    water: { title: "Water" },
    rudder: { title: "Rudder", keys: numbersOf(fields.rudder) },
    rudder_size: { title: "Rudder", keys: ["rudder_area_m2", "rudder_area_with_horn_m2", "rudder_height_m"] },
    propeller: { title: "Propeller", keys: numbersOf(fields.propeller) },
  };
  const usualGroups = (hasManeuveringValues) => (hasManeuveringValues
    ? ["speed", "main_dimensions_and_lcg", "water", "rudder", "propeller"] : ["speed", "main_dimensions", "water"]);

  // The groups of a page: [{ title, rows }]. groupIds: which of GROUPS, in this order.
  // used: { values, water, propellerSource }. linked: the propeller of the Propulsion page, or null.
  // actions: { waterAt15DegC, setValue(key, value), setWater(water), setPropellerSource(id) }.
  // hull: only on the Common page, { source, choose(source) } of the waterline length, breadth and volume.
  function groups(form, used, linked, actions,
    { isEditable, hasManeuveringValues, groupIds = usualGroups(hasManeuveringValues), hull = null }) {
    const values = withLinkedPropeller(used, linked);
    const isFromTheHull = (key) => hull?.source === "hydrostatics_page" && fields.linkedHullKeys.includes(key);
    const box = (key, label = null) => {
      const { mayBeNegative } = fieldOf(key);
      const isDisabled = !isEditable || isFromTheHull(key) || isLinkedKey(used, key);
      return form.numberBox(key, values[key], { mayBeNegative, label, isDisabled },
        (value) => actions.setValue(key, value));
    };
    const sourceRow = () => form.choiceRow("hull_source", "Source", fields.hullSources, hull.source, hull.choose,
      { tooltip: "Waterline length, breadth and displacement: entered here, or from the offsets at the mean draft." });
    const row = ({ key, label, unit }) => form.row(key, label, unit, box(key));
    const speedRange = () => element("div", { class: "two-boxes" },
      box("lowest_speed_knots", "Lowest speed"), "-", box("highest_speed_knots", "Highest speed"));

    const speedRows = () => [
      row(fieldOf("ship_speed_knots")),
      form.row("lowest_speed_knots", "Speed range", "kn", speedRange()),
      row(fieldOf("speed_step_knots"))];
    const rowsOf = (id) => {
      if (id === "speed") return speedRows();
      if (id === "water") return waterRows(form, used.water, actions, isEditable);
      const rows = GROUPS[id].keys.map((key) => row(fieldOf(key)));
      if (id === "propeller") return [propellerSourceRow(form, used, actions, isEditable), ...rows];
      return hull && id === "all_dimensions" ? [sourceRow(), ...rows] : rows;
    };
    return groupIds.map((id) => ({ title: GROUPS[id].title, rows: rowsOf(id) }));
  }

  // ----------------------------------------------- the propeller of the Propulsion page

  const isLinkedKey = ({ propellerSource }, key) =>
    propellerSource === PROPULSION_PAGE && fields.propeller.some((field) => field.key === key);

  // The values with the linked propeller in its boxes. They are empty as long as it has no result.
  function withLinkedPropeller({ values, propellerSource }, linked) {
    if (propellerSource !== PROPULSION_PAGE) return values;
    const isKnown = linked && linked.rotationRateRpm !== null;
    return {
      ...values,
      propeller_diameter_m: isKnown ? Number(linked.propeller.diameterM.toFixed(3)) : null,
      propeller_rotation_rate_rpm: isKnown ? Number(linked.rotationRateRpm.toFixed(1)) : null,
    };
  }

  function propellerSourceRow(form, { propellerSource }, actions, isEditable) {
    const choose = (id) => {
      // Own values start at the linked values that were shown until now.
      for (const { key } of id === PROPULSION_PAGE ? [] : fields.propeller) {
        const shown = form.shownNumber(key);
        if (shown !== null) actions.setValue(key, shown);
      }
      actions.setPropellerSource(id);
    };
    return form.choiceRow("propeller_source", "Source", fields.propellerSources, propellerSource, choose,
      { isDisabled: !isEditable });
  }

  // The values of the linked propeller, when its calculation has ended or has started again
  function showLinkedPropeller(form, used, linked) {
    if (used.propellerSource !== PROPULSION_PAGE) return;
    const values = withLinkedPropeller(used, linked);
    for (const { key } of fields.propeller) form.showNumber(key, values[key]);
  }

  // Where the values in the propeller boxes come from
  function propellerNotes({ values, propellerSource }, linked) {
    const note = (key, text) => [{ key, kind: "note", text }];
    if (propellerSource !== PROPULSION_PAGE) {
      return values.propeller_rotation_rate_rpm === null
        ? note("propeller_rotation_rate_rpm", "Empty: the speed that keeps the start speed of the ship") : [];
    }
    if (linked === null) return note("propeller_source", "Calculating…");
    if (linked.rotationRateRpm === null) {
      return note("propeller_source", `Propulsion page: ${linked.speedFailureReason}`);
    }
    return note("propeller_rotation_rate_rpm", `${linked.propeller.name} at ${speedText(linked.shipSpeedKnots)} kn`);
  }

  // ------------------------------------------------------------------------- water

  const waterInUse = (water, waterAt15DegC) =>
    (water.choice === "own_values" ? water : waterAt15DegC(water.choice === "seawater"));

  // What the core takes for a ship: the Common values with those of the water. used: { values, water }
  function coreValues({ values, water }, waterAt15DegC) {
    const { densityKgPerM3, kinematicViscosityM2PerS } = waterInUse(water, waterAt15DegC);
    return { ...values, water_density_kg_per_m3: densityKgPerM3, water_kinematic_viscosity_m2_per_s: kinematicViscosityM2PerS };
  }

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
  function pageGroup(form, pageId, store, waterAt15DegC, changed,
    { hasManeuveringValues, groupIds, isOpen, linked = null }) {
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
    const parts = groups(form, store.valuesUsedBy(pageId), linked, {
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
      setPropellerSource: (id) => rebuildAfter(() => store.setPagePropellerSource(pageId, id))(),
    }, { isEditable, hasManeuveringValues, groupIds });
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
    const { unit } = fieldOf(key);
    return key === "lowest_speed_knots"
      ? `${numberOrDash(values.lowest_speed_knots)} - ${numberOrDash(values.highest_speed_knots)} ${unit}`
      : `${numberOrDash(values[key])} ${unit}`;
  }

  // The rows where a page has its own value: { key, text }, with the text of the value in `shown`.
  function ownRows(own, shown) {
    if (!own.isOn) return [];
    const textOf = (choices, chosenId) => choices.find(({ id }) => id === chosenId).text;
    // The boxes of a linked propeller show other values than the entered ones.
    const keys = new Set(Object.keys(own.values).filter((key) => !isLinkedKey(shown, key))
      .map((key) => (key === "highest_speed_knots" ? "lowest_speed_knots" : key)));
    const rows = [...keys].map((key) => ({ key, text: rowText(key, shown.values) }));
    if (own.water) rows.push({ key: "water", text: textOf(fields.waterChoices, shown.water.choice) });
    if (own.propellerSource) {
      rows.push({ key: "propeller_source", text: textOf(fields.propellerSources, shown.propellerSource) });
    }
    return rows;
  }

  // At the boxes that Common takes from the Hydrostatics page: where their values come from, or why they
  // are empty. own: what the page has instead
  function linkedHullMessages(store, ship, own = { isOn: false }) {
    if (ship.hullSource !== "hydrostatics_page") return [];
    const { failure } = store.linkedHull(ship);
    return fields.linkedHullKeys.filter((key) => !(own.isOn && key in own.values)).map((key) => ({
      key, kind: failure ? "error" : "note", text: failure ? "No result on the Hydrostatics page" : "From the offsets, at the mean draft",
    }));
  }

  // On a page: the Common value of every row that has its own value there.
  const pageMessages = (store, pageId) => {
    const ship = store.current();
    const own = ship.pageValues[pageId];
    return [...linkedHullMessages(store, ship, own), ...ownRows(own, store.commonInUse(ship))
      .map(({ key, text }) => ({ key, kind: "changed", text: `Common: ${text}` }))];
  };

  // On the Common page: what another page uses instead.
  const commonPageMessages = (store, pages) => pages.filter(({ id }) => store.current().pageValues[id])
    .flatMap(({ id, title }) => ownRows(store.current().pageValues[id], store.valuesUsedBy(id))
      .map(({ key, text }) => ({ key, kind: "note", text: `${title} page uses ${text}` })))
    .concat(linkedHullMessages(store, store.current()));

  function speedMessages(values) {
    const messages = Object.entries(fields.speedRangeProblems(values))
      .map(([key, text]) => ({ key, kind: "error", text }));
    if (!(values.ship_speed_knots > 0)) {
      messages.push({ key: "ship_speed_knots", kind: "error", text: "Enter a number above 0" });
    }
    return messages;
  }

  return {
    PROPULSION_PAGE, groups, waterInUse, coreValues, pageGroup, showLinkedPropeller, propellerNotes, pageMessages,
    commonPageMessages, speedMessages,
  };
})();
