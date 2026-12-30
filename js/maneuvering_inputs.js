"use strict";
// The inputs of the Maneuvering page: the Common values, the maneuver, and the coefficients of the
// shown model. Every coefficient has its own source: a method, or an own value.
globalThis.NavalWeb ??= {};

NavalWeb.createManeuveringInputs = (container, core, store, propulsionLink, shownModel, onChange) => {
  const { element, button, choiceBox } = NavalWeb.html;
  const { commonFields } = NavalWeb;
  const { significant } = NavalWeb.numberText;
  const { isComplete } = NavalWeb.maneuverCalculation;
  const { maneuverSummary, thrustFitTexts } = NavalWeb.maneuverKeyResults;
  const PAGE_ID = "maneuvering";
  const OWN_VALUE = "own_value";
  const SHOWN_DIGITS = 4;
  const OWN_VALUE_DECIMALS = 6;
  const RESISTANCE_KEY = "resistance_coefficient";  // R0', which a resistance method can give
  const RESISTANCE_NOTE = "The method's own inputs are on the Resistance page.";
  const GROUPS = [
    { id: "hull", title: "Hull coefficients", isOpen: true },
    { id: "added_mass", title: "Added mass and inertia", isOpen: false },
    { id: "propeller", title: "Propeller coefficients", isOpen: false },
    { id: "rudder", title: "Rudder coefficients", isOpen: false },
    { id: "nomoto", title: "Nomoto coefficients", isOpen: true },
  ];

  const empiricalMethods = core.empiricalMethods();
  const form = NavalWeb.createFieldRows(PAGE_ID);
  const NO_RESULT = {
    coefficients: {}, methodValues: {}, thrustCurveFit: null, missingFieldKeys: [], failure: null, warnings: [],
  };
  let result = NO_RESULT;            // the last one of this ship and model
  let coefficientBoxes = new Map();  // key -> { source, value }
  let maneuverGroup = null;

  const inputs = () => store.current().maneuvering;

  function changed({ needsNewBoxes }) {
    if (needsNewBoxes) show();
    onChange();
  }
  function change(edit, needsNewBoxes = false) {
    store.change((ship) => edit(ship.maneuvering));
    changed({ needsNewBoxes });
  }

  // ----------------------------------------------------------------- the maneuver

  const numberRow = (key, label, unit, member, note = "") => form.row(key, label, unit,
    form.numberBox(key, inputs()[member], {}, (number) => change((each) => { each[member] = number; })), { note });

  const choiceRow = (key, label, options, member) => form.choiceRow(key, label, options, inputs()[member],
    (id) => change((each) => { each[member] = id; }, true));

  const maneuverRows = {
    turning_circle: () => [
      numberRow("rudder_angle_deg", "Rudder angle", "°", "turningRudderAngleDeg", "The IMO test uses 35 degrees."),
      sideRow("Turn to"),
    ],
    zigzag: () => [
      choiceRow("zigzag_test", "Test", [{ id: "10_10", text: "10/10" }, { id: "20_20", text: "20/20" },
        { id: "own_angles", text: "Own angles" }], "zigzagTest"),
      ...(inputs().zigzagTest !== "own_angles" ? [] : [
        numberRow("rudder_angle_deg", "Rudder angle", "°", "zigzagRudderAngleDeg"),
        numberRow("heading_change_deg", "Heading change", "°", "zigzagHeadingChangeDeg",
          "The rudder goes to the other side when the heading has changed by this angle."),
      ]),
      sideRow("First rudder to"),
    ],
    free_running: () => [
      ...rudderCommandRows(),
      numberRow("simulation_time_s", "Simulation time", "s", "simulationTimeS"),
    ],
  };
  const sideRow = (label) => choiceRow("side", label,
    [{ id: "starboard", text: "Starboard" }, { id: "port", text: "Port" }], "side");

  function rudderCommandRows() {
    const box = (i, member, label, mayBeNegative) => form.numberBox(`command_${i}_${member}`,
      inputs().rudderOrders[i][member], { label: `${label} of command ${i + 1}`, mayBeNegative },
      (number) => change((each) => { each.rudderOrders[i][member] = number; }));
    const rows = inputs().rudderOrders.map((order, i) => form.row(`command_${i}`, `Command ${i + 1}`, "",
      element("div", { class: "command-boxes" },
        box(i, "timeS", "Time", false), box(i, "rudderAngleDeg", "Rudder angle", true),
        button("×", () => change((each) => { each.rudderOrders.splice(i, 1); }, true),
          { "aria-label": `Remove rudder command ${i + 1}` })), { kind: "is-command" }));
    const add = button("Add rudder command", () =>
      change((each) => { each.rudderOrders.push({ timeS: null, rudderAngleDeg: null }); }, true));
    return [
      element("div", { class: "command-titles muted", "aria-hidden": "true" },
        element("span", {}, "Time, s"), element("span", {}, "Rudder, °")),
      ...rows,
      form.row("rudder_orders", "Rudder commands", "", add,
        { kind: "is-wide", note: "Positive angles turn the ship to starboard." }),
    ];
  }

  function makeManeuverGroup() {
    maneuverGroup = form.group("maneuver", "Maneuver", { summary: maneuverSummary(inputs()) },
      choiceRow("maneuver", "Type", [{ id: "turning_circle", text: "Turning circle" },
        { id: "zigzag", text: "Zigzag" }, { id: "free_running", text: "Free running" }], "maneuver"),
      ...maneuverRows[inputs().maneuver]());
    return maneuverGroup;
  }

  // ------------------------------------------------------------- the coefficients

  const sourceOf = (coefficient) => inputs().coefficients[coefficient.key].source;
  const hasSource = (coefficient, id) => coefficient.sources.some((source) => source.id === id);

  // An own value starts at the value that was shown until now.
  function startOwnValueAtShown(coefficients, key) {
    const shown = result.coefficients[key];
    if (coefficients[key].source !== OWN_VALUE && shown !== undefined) {
      coefficients[key].ownValue = Number(shown.toFixed(OWN_VALUE_DECIMALS));
    }
  }

  // Some coefficients belong together and change their source together.
  function setSource(coefficients, coefficient, sourceId) {
    const { alsoChanges } = coefficient.sources.find((source) => source.id === sourceId);
    for (const key of [coefficient.key, ...alsoChanges]) {
      if (sourceId === OWN_VALUE) startOwnValueAtShown(coefficients, key);
      coefficients[key].source = sourceId;
    }
  }

  function coefficientRow(coefficient) {
    const { key, label, tooltip, sources } = coefficient;
    const { source: chosenId, ownValue } = inputs().coefficients[key];
    const isOwnValue = chosenId === OWN_VALUE;
    const source = choiceBox(sources.map(({ id, name }) => ({ id, text: name })), chosenId,
      (id) => change((each) => setSource(each.coefficients, coefficient, id), true),
      { id: `${PAGE_ID}_${key}_source`, "aria-label": `Source of ${label}` });
    const value = form.numberBox(key, isOwnValue ? ownValue : null,
      { mayBeNegative: true, label, isDisabled: !isOwnValue },
      (number) => change((each) => { each.coefficients[key].ownValue = number; }));
    coefficientBoxes.set(key, { source, value });
    return form.row(key, label, "", element("div", { class: "coefficient-boxes" }, source, value),
      { kind: "is-coefficient", note: tooltip, tooltip });
  }

  // The sources that cover at least two coefficients of the group: [{ id, text }]
  function sharedSources(coefficients) {
    const all = coefficients.flatMap(({ sources }) => sources).filter(({ id }) => id !== OWN_VALUE);
    const ids = [...new Set(all.map(({ id }) => id))]
      .filter((id) => all.filter((source) => source.id === id).length >= 2);
    return ids.map((id) => ({
      id, text: empiricalMethods.find((method) => method.id === id)?.name ?? all.find((source) => source.id === id).name,
    }));
  }

  // The source that the group was set to, or "mixed". A coefficient that the source does not cover
  // may have an own value.
  function sourceOfGroup(coefficients) {
    const others = new Set(coefficients.map(sourceOf).filter((id) => id !== OWN_VALUE));
    if (others.size === 0) return OWN_VALUE;
    const [id] = others;
    const isWhole = others.size === 1
      && coefficients.every((coefficient) => !hasSource(coefficient, id) || sourceOf(coefficient) === id);
    return isWhole ? id : "mixed";
  }

  function setAllRow(groupId, coefficients) {
    const sources = sharedSources(coefficients);
    if (sources.length === 0) return null;
    const setAll = (id) => change((each) => {
      for (const coefficient of coefficients) {
        if (hasSource(coefficient, id)) setSource(each.coefficients, coefficient, id);
      }
    }, true);
    const found = sourceOfGroup(coefficients);
    return form.choiceRow(`set_all_${groupId}`, "Set all to",
      [...sources, { id: OWN_VALUE, text: "Own value" }, { id: "mixed", text: "Mixed", isDisabled: true }],
      sources.some(({ id }) => id === found) || found === OWN_VALUE ? found : "mixed", setAll,
      { tooltip: "Changes only the coefficients that the source covers." });
  }

  function coefficientGroup({ id, title, isOpen }) {
    const coefficients = shownModel().coefficients.filter(({ group }) => group === id);
    if (coefficients.length === 0) return null;
    const rows = [];
    let heading = "";
    for (const coefficient of coefficients) {
      if (coefficient.coreGroup !== heading) {
        heading = coefficient.coreGroup;
        if (heading) rows.push(element("h3", { class: "is-small" }, heading));
      }
      rows.push(coefficientRow(coefficient));
    }
    return form.group(id, title, { isOpen },
      ...[id === "hull" ? choiceRow("hull_type", "Hull type", [{ id: "merchant_ship", text: "Merchant ship" },
        { id: "fishing_vessel", text: "Fishing vessel" }], "hullType") : null,
      setAllRow(id, coefficients)].filter(Boolean),
      ...rows);
  }

  // ------------------------------------------------------------------------- show

  const show = () => {
    form.rebuild(container, () => {
      coefficientBoxes = new Map();
      return [
        commonFields.pageGroup(form, PAGE_ID, store, core.waterAt15DegC, changed,
          { hasManeuveringValues: true, isOpen: false, linked: propulsionLink.resultOf(store.current()) }),
        makeManeuverGroup(),
        ...GROUPS.map(coefficientGroup).filter(Boolean),
      ];
    });
    showResultValues();
  };

  function showResultValues() {
    showCoefficients();
    commonFields.showLinkedPropeller(form, store.valuesUsedBy(PAGE_ID), propulsionLink.resultOf(store.current()));
    maneuverGroup.querySelector(".group-summary").textContent = maneuverSummary(inputs());
    showMessages();
  }

  // The values of the methods beside their coefficients. A method without a value for this ship
  // cannot be chosen.
  function showCoefficients() {
    const { coefficients: values, methodValues } = result;
    for (const [key, { source, value }] of coefficientBoxes) {
      if (source.value !== OWN_VALUE) {
        value.value = values[key] === undefined ? "" : significant(values[key], SHOWN_DIGITS);
      }
      for (const option of source.options) {
        const hasNoValue = methodValues[key]?.[option.value] === null;
        option.disabled = hasNoValue;
        option.title = hasNoValue ? "No value for this ship" : "";
      }
    }
  }

  const isMmg = () => shownModel().id === "mmg";
  const needsResistanceInputs = () => isMmg() && inputs().coefficients[RESISTANCE_KEY].source !== OWN_VALUE;
  const usesPropeller = () => isMmg()
    || shownModel().coefficients.some((coefficient) => sourceOf(coefficient) === "mmg_values");

  function showMessages() {
    const ship = store.current();
    const messages = [...commonFields.pageMessages(store, PAGE_ID), ...(usesPropeller()
      ? commonFields.propellerNotes(store.valuesUsedBy(PAGE_ID), propulsionLink.resultOf(ship))
      : [{ key: "propeller_source", kind: "note", text: "The Nomoto model does not use the propeller." }])];
    const add = (keys, kind, text) => {
      const key = keys.find((each) => form.rowOf(each));
      if (key) messages.push({ key, kind, text });
    };
    for (const key of result.missingFieldKeys) add([key], "error", "Enter a number");
    if (result.failure) add(result.failure.fieldKeys, "error", result.failure.text);
    for (const warning of result.warnings) add(warning.fieldKeys, "warning", warning.text);
    if (result.thrustCurveFit) {
      const { error, range } = thrustFitTexts(result.thrustCurveFit);
      add(["thrust_k2"], "note", `Largest fit error ${error} in KT ${range}`);
    }
    if (needsResistanceInputs()) {  // below the message of the row, if it has one
      const kind = messages.findLast(({ key }) => key === RESISTANCE_KEY)?.kind ?? "changed";
      add([RESISTANCE_KEY], kind, RESISTANCE_NOTE);
    }
    inputs().rudderOrders.forEach((order, i) => {
      if (!isComplete(order)) add([`command_${i}`], "error", "Enter a time and a rudder angle");
    });
    form.showMessages(messages);
  }

  return {
    show,
    showResult(newResult) {
      result = newResult;
      showResultValues();
    },
    forgetResult: () => { result = NO_RESULT; },
  };
};
