"use strict";
// The inputs of the Propulsion page: the Common values, resistance, hull interaction, propeller,
// cavitation, engine and fuel. A box is locked when the calculation finds its value.
globalThis.NavalWeb ??= {};

NavalWeb.createPropulsionInputs = (container, core, store, onChange) => {
  const { element, button } = NavalWeb.html;
  const { commonFields } = NavalWeb;
  const { fixed, force, power, volume, speed: speedText } = NavalWeb.numberText;
  const { areaRatioText } = NavalWeb.propulsionCalculation;
  const PAGE_ID = "propulsion";
  const OWN_VALUES = "own_values";
  const GAWN_BURRILL_BLADES = 3;

  const definitions = core.propulsionDefinitions();
  const methods = core.resistanceMethods();
  const numberField = (key) => definitions.numbers.find((field) => field.key === key);
  const form = NavalWeb.createFieldRows(PAGE_ID);

  let result = null;        // the last calculation of this ship and series, or null
  let lockedBoxes = [];     // { box, read }: a box with a value of the result
  let summaries = [];       // { group, read }: the text at the right of a group title

  const inputs = () => store.current().propulsion;
  const isKa = () => inputs().seriesId === "ka_ducted";
  const isGawnBurrill = () => inputs().seriesId === "gawn_burrill";
  const usesOwn = (choiceKey) => inputs().choices[choiceKey] === OWN_VALUES;
  const hasOnePropeller = () => inputs().numbers.propeller_count === 1;

  function changed({ needsNewBoxes }) {
    if (needsNewBoxes) show();
    onChange();
  }
  function change(edit, needsNewBoxes = false) {
    store.change((ship) => edit(ship.propulsion));
    changed({ needsNewBoxes });
  }

  // ------------------------------------------------------------------------- rows

  const numberBox = (key, label = null) => form.numberBox(key, inputs().numbers[key], { label },
    (number) => change((each) => { each.numbers[key] = number; }));

  function numberRow(key) {
    const { label, unit, tooltip } = numberField(key);
    return form.row(key, label, unit, numberBox(key), { note: tooltip });
  }

  // `read` gives the text of the box from the result.
  function lockedRow(key, read, note = "") {
    const { label, unit } = numberField(key);
    const lockedBox = form.numberBox(key, null, { isDisabled: true }, () => {});
    lockedBoxes.push({ box: lockedBox, read });
    return form.row(key, label, unit, lockedBox, { note });
  }

  function choiceRow(key, setChoice = (id) => change((each) => { each.choices[key] = id; }, true)) {
    const { label, options } = definitions.choices.find((choice) => choice.key === key);
    return form.choiceRow(key, label, options, inputs().choices[key], setChoice);
  }

  const switchRow = (key, label, isOn, setOn) => form.row(key, label, "",
    element("input", { type: "checkbox", checked: isOn, onchange: (event) => setOn(event.target.checked) }));

  function group(id, title, readSummary, isOpen, ...rows) {
    const node = form.group(id, title, { isOpen }, ...rows.filter(Boolean));
    summaries.push({ group: node, read: readSummary });
    return node;
  }
  const choiceText = (key) => definitions.choices.find((choice) => choice.key === key).options
    .find(({ id }) => id === inputs().choices[key]).text;

  // An own value starts at the value that was shown until now.
  function fillWhenEmpty(key, value, decimals) {
    const { numbers } = inputs();
    if (numbers[key] === null && value !== null && value !== undefined) numbers[key] = Number(value.toFixed(decimals));
  }

  // ------------------------------------------------------ resistance, hull interaction

  function chooseResistance(id) {
    if (id === OWN_VALUES && result?.totalResistanceN) {
      fillWhenEmpty("total_resistance_kn", result.totalResistanceN / 1000, 1);
    }
    change((each) => { each.choices.resistance_source = id; }, true);
  }

  function resistanceRows() {
    const source = choiceRow("resistance_source", chooseResistance);
    if (!usesOwn("resistance_source")) {
      return [source, lockedRow("total_resistance_kn",
        (each) => each.totalResistanceN && force(each.totalResistanceN / 1000), "Method inputs: Resistance page")];
    }
    const box = (i, member, label) => form.numberBox(`resistance_${i}_${member}`, inputs().moreResistances[i][member],
      { label: `${label} ${i + 2}` }, (number) => change((each) => { each.moreResistances[i][member] = number; }));
    const rows = inputs().moreResistances.map((_, i) => form.row(`resistance_${i}`, "At another speed", "",
      element("div", { class: "command-boxes" }, box(i, "speedKnots", "Speed"), box(i, "resistanceKn", "Resistance at speed"),
        button("×", () => change((each) => { each.moreResistances.splice(i, 1); }, true),
          { "aria-label": "Remove this speed" })),
      { kind: "is-command" }));
    return [source, numberRow("total_resistance_kn"),
      rows.length === 0 ? null : element("div", { class: "command-titles muted", "aria-hidden": "true" },
        element("span", {}, "Speed, kn"), element("span", {}, "Resist., kN")),
      ...rows,
      form.row("more_resistances", "More speeds", "", button("Add speed", () =>
        change((each) => { each.moreResistances.push({ speedKnots: null, resistanceKn: null }); }, true)),
      { kind: "is-wide", note: rows.length === 0 ? "Add more speeds to see the graphs over speed." : "" })];
  }

  function chooseInteraction(id) {
    if (id === OWN_VALUES && result) {
      fillWhenEmpty("wake_fraction", result.wakeFraction, 4);
      fillWhenEmpty("thrust_deduction_fraction", result.thrustDeductionFraction, 4);
      fillWhenEmpty("relative_rotative_efficiency", result.relativeRotativeEfficiency, 4);
    }
    change((each) => { each.choices.hull_interaction_source = id; }, true);
  }

  function interactionRows() {
    const isOwn = usesOwn("hull_interaction_source");
    const row = (key, member) => (isOwn ? numberRow(key)
      : lockedRow(key, (each) => each[member] !== null && fixed(each[member], 4)));
    return [
      choiceRow("hull_interaction_source", chooseInteraction),
      isOwn ? null : choiceRow("stern_arrangement"),  // hidden for two propellers, see showHiddenRows
      row("wake_fraction", "wakeFraction"),
      row("thrust_deduction_fraction", "thrustDeductionFraction"),
      row("relative_rotative_efficiency", "relativeRotativeEfficiency"),
    ];
  }

  // Holtrop has only one set of formulas for two propellers.
  function showHiddenRows() {
    const stern = form.rowOf("stern_arrangement");
    if (stern) stern.hidden = !hasOnePropeller();
  }

  // -------------------------------------------------------------------- propeller

  function chooseWhatToFind(id) {
    if (result?.chosen) {
      const { diameterM, pitchRatio, rotationRateRpm } = result.chosen;
      if (id === "pitch_and_rpm" || id === "rpm") fillWhenEmpty("diameter_m", diameterM, 3);
      if (id === "rpm") fillWhenEmpty("pitch_ratio", pitchRatio, 3);
      if (id === "pitch_and_diameter") fillWhenEmpty("rotation_rate_rpm", rotationRateRpm, 1);
    }
    change((each) => { each.choices.find = id; }, true);
  }

  // An own propeller starts from the one that is shown now.
  function enterByHand(isOn) {
    change((each) => {
      each.isEnteredByHand = isOn;
      if (!isOn || !result?.chosen) return;
      const { typeId, bladeCount, expandedAreaRatio, diameterM } = result.chosen;
      if (each.choices.find === "everything") each.numbers.diameter_m = diameterM;
      const [kaType, nozzle] = typeId.split(/_(?=nozzle)/);  // for example ka_4_70_nozzle_19a
      if (nozzle) {
        Object.assign(each.choices, { ka_type: kaType, nozzle });
        return;
      }
      each.numbers.expanded_area_ratio = expandedAreaRatio;
      if (typeId === "wageningen_b") each.numbers.blade_count = bladeCount;
      else fillWhenEmpty("blade_count", bladeCount, 0);  // the number for the B series stays
    }, true);
  }

  function chooseKaType(id) {
    change((each) => {
      each.choices.ka_type = id;
      if (id !== "ka_4_70") each.choices.nozzle = "nozzle_19a";  // 37 was tested with Ka 4-70 only
    }, true);
  }

  function propellerRows() {
    const { choices: { find }, isEnteredByHand: isByHand } = inputs();
    const isEverything = find === "everything";
    const range = numberField("smallest_diameter_m");
    const fromList = "From the propeller list";
    const ofChosen = (read) => (each) => each.chosen && read(each.chosen);
    const inputOrResult = (key, isInput, read, note = "") =>
      (isInput ? numberRow(key) : lockedRow(key, ofChosen(read), note));
    return [
      choiceRow("find", chooseWhatToFind),
      numberRow("propeller_count"),
      ...(!isEverything ? [] : [
        form.row("smallest_diameter_m", range.label, range.unit, element("div", { class: "two-boxes" },
          numberBox("smallest_diameter_m", "Smallest diameter"), "-", numberBox("largest_diameter_m", "Largest diameter")),
        { note: range.tooltip }),
        numberRow("diameter_step_m")]),
      inputOrResult("diameter_m", isEverything ? isByHand : find !== "pitch_and_diameter",
        (each) => fixed(each.diameterM, 3), isEverything ? fromList : ""),
      inputOrResult("rotation_rate_rpm", find === "pitch_and_diameter", (each) => fixed(each.rotationRateRpm, 1)),
      inputOrResult("pitch_ratio", find === "rpm", (each) => fixed(each.pitchRatio, 3)),
      switchRow("enter_propeller_by_hand", "Enter by hand", isByHand, enterByHand),
      isKa() && isByHand ? choiceRow("ka_type", chooseKaType) : null,
      isKa() && isByHand ? choiceRow("nozzle") : null,
      isGawnBurrill()
        ? lockedRow("blade_count", () => String(GAWN_BURRILL_BLADES), "This series has 3 blades only")
        : inputOrResult("blade_count", isByHand && !isKa(), (each) => String(each.bladeCount)),
      inputOrResult("expanded_area_ratio", isByHand && !isKa(), (each) => areaRatioText(each.expandedAreaRatio),
        isByHand ? "" : fromList),
    ];
  }

  // Keller and Burrill were not made for Gawn-Burrill propellers, which have their own limits.
  function cavitationRows() {
    if (isGawnBurrill()) return [choiceRow("gawn_burrill_criterion"), numberRow("shaft_immersion_m")];
    const isKeller = inputs().choices.blade_area_method === "keller";
    return [
      choiceRow("blade_area_method"),
      isKeller ? null : choiceRow("cavitation_criterion"),
      numberRow("shaft_immersion_m"),
      isKeller ? numberRow("keller_constant") : null,
    ];
  }

  // ---------------------------------------------------------------- engine and fuel

  const engineRows = () => [
    ...["shaft_efficiency", "gearbox_efficiency", "sea_margin_percent", "largest_engine_load_percent"].map(numberRow),
    switchRow("has_engine", "I have an engine", inputs().hasEngine,
      (isOn) => change((each) => { each.hasEngine = isOn; }, true)),
    ...(inputs().hasEngine ? ["rated_brake_power_kw", "rated_rotation_rate_rpm", "gear_ratio"].map(numberRow) : []),
  ];

  function engineSummary() {
    const { propeller_count: count, rated_brake_power_kw: ratedPowerKw } = inputs().numbers;
    return inputs().hasEngine && count !== null && ratedPowerKw !== null ? `${count} × ${power(ratedPowerKw)} kW` : "";
  }

  const findsRange = () => inputs().choices.fuel_find === "range";
  const rangeText = (each) => each.fuel.result && fixed(each.fuel.result.rangeNauticalMiles, 0);
  const tankText = (each) => each.fuel.result && volume(each.fuel.result.tankVolumeM3);

  function chooseFuelResult(id) {
    fillWhenEmpty("tank_volume_m3", result?.fuel.result?.tankVolumeM3, 3);
    fillWhenEmpty("range_nautical_miles", result?.fuel.result?.rangeNauticalMiles, 0);
    change((each) => { each.choices.fuel_find = id; }, true);
  }

  const fuelRows = () => [
    choiceRow("fuel_find", chooseFuelResult),
    numberRow("cruising_speed_knots"),
    findsRange() ? lockedRow("range_nautical_miles", rangeText, "Calculated") : numberRow("range_nautical_miles"),
    findsRange() ? numberRow("tank_volume_m3") : lockedRow("tank_volume_m3", tankText, "Calculated"),
    ...["specific_fuel_consumption_g_per_kwh", "fuel_density_kg_per_m3", "other_fuel_kg_per_h", "reserve_percent",
      "usable_tank_percent"].map(numberRow),
  ];

  function fuelSummary() {
    const text = result && (findsRange() ? rangeText(result) : tankText(result));
    return text ? `${text} ${findsRange() ? "nm" : "m³"}` : "-";
  }

  // ------------------------------------------------------------------------- show

  function show() {
    // A closed group must not hide a value that is still needed.
    if (inputs().numbers.shaft_immersion_m === null) form.openGroup("cavitation", true);
    lockedBoxes = [];
    summaries = [];
    form.rebuild(container, () => [
      commonFields.pageGroup(form, PAGE_ID, store, core.waterAt15DegC, changed,
        { hasManeuveringValues: false, isOpen: false }),  // this page has many inputs of its own
      group("resistance", "Resistance", () => choiceText("resistance_source"), true, ...resistanceRows()),
      group("interaction", "Hull interaction", () => choiceText("hull_interaction_source"), true, ...interactionRows()),
      group("propeller", "Propeller", () => result?.chosen?.name ?? "-", true, ...propellerRows()),
      group("cavitation", "Cavitation",
        () => choiceText(isGawnBurrill() ? "gawn_burrill_criterion" : "blade_area_method"), false, ...cavitationRows()),
      group("engine", "Engine and shaft", engineSummary, true, ...engineRows()),
      group("fuel", "Fuel and range", fuelSummary, true, ...fuelRows()),
    ]);
    showResultValues();
  }

  function showResultValues() {
    for (const { box, read } of lockedBoxes) box.value = (result && read(result)) || "";
    for (const { group: node, read } of summaries) node.querySelector(".group-summary").textContent = read();
    const speedKnots = store.valuesUsedBy(PAGE_ID).values.ship_speed_knots;
    form.rowOf("total_resistance_kn").querySelector("label").textContent =
      speedKnots > 0 ? `At ${speedText(speedKnots)} kn` : "At -";
    showHiddenRows();
    showMessages();
  }

  // ----------------------------------------------------------------------- messages

  // Two boxes in one row have the key of the first.
  const rowKeyOf = (keys) => keys.map((key) => (key === "largest_diameter_m" ? "smallest_diameter_m" : key))
    .find((key) => form.rowOf(key));

  // What the user should know about the choices, whatever the result is
  function notes() {
    const { numbers, choices } = inputs();
    const list = [];
    const add = (key, kind, text) => list.push({ key, kind, text });
    const hullTypeOf = (id) => methods.find((method) => method.id === id).hullType;
    const usesHoltrop = !usesOwn("hull_interaction_source");
    if (usesHoltrop && !usesOwn("resistance_source")
        && hullTypeOf(choices.resistance_source) !== hullTypeOf("holtrop_mennen")) {
      add("hull_interaction_source", "warning", "Holtrop-Mennen was made for displacement hulls.");
    }
    if (choices.stern_arrangement === "open") add("stern_arrangement", "warning", "Not validated: no published example.");
    if (numbers.propeller_count > 1 && choices.blade_area_method === "keller" && numbers.keller_constant > 0.1) {
      add("keller_constant", "note", "For twin screws K is 0 to 0.1.");
    }
    if (numbers.propeller_count > 2 && usesHoltrop) {
      add("propeller_count", "warning", "Holtrop has formulas for one and two propellers. Those for two are used.");
    }
    if (numbers.specific_fuel_consumption_g_per_kwh === definitions.defaultInputs.numbers.specific_fuel_consumption_g_per_kwh) {
      add("specific_fuel_consumption_g_per_kwh", "note",
        "Old gas turbine of the published example. A modern diesel has about 210.");
    }
    return list;
  }

  function showMessages() {
    const messages = [...commonFields.speedMessages(store.valuesUsedBy(PAGE_ID).values),
      ...commonFields.pageMessages(store, PAGE_ID), ...notes()];
    const add = (keys, kind, text) => {
      const key = rowKeyOf(keys);
      if (key) messages.push({ key, kind, text });
    };
    for (const [key, value] of Object.entries(inputs().numbers)) {
      const row = rowKeyOf([key]);
      const isLocked = lockedBoxes.some(({ box }) => box.id === `${PAGE_ID}_${key}`);
      if (value === null && row && !isLocked) add([key], "error", "Enter a number");
    }
    inputs().moreResistances.forEach(({ speedKnots, resistanceKn }, i) => {
      if (speedKnots === null || resistanceKn === null) add([`resistance_${i}`], "error", "Enter a speed and its resistance");
    });
    if (result) {
      const { chosen, failure, fuel, warnings } = result;
      for (const { text, fieldKeys } of warnings) add(fieldKeys, "warning", text);
      if (chosen && !chosen.isAreaSufficient) {
        add(["expanded_area_ratio"], "warning", chosen.smallestAreaRatio === null
          ? "Cavitation: no Ae/Ao is enough" : `Cavitation: min. Ae/Ao ${fixed(chosen.smallestAreaRatio, 3)}`);
      }
      // An empty box marks itself.
      if (failure && (result.missingFieldKeys.length === 0 || result.missingForResistanceMethod)) {
        add(failure.fieldKeys, "error", failure.text);
      }
      add(fuel.failure?.fieldKeys ?? [], "error", fuel.failure?.text);
    }
    form.showMessages(messages);
  }

  return {
    show,
    // null: the results of the last ship or series do not belong to the boxes any more.
    showResult(newResult) {
      result = newResult;
      showResultValues();
    },
    forgetResult: () => { result = null; },
  };
};
