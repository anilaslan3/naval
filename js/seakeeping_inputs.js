"use strict";
// The inputs of the Seakeeping page: the Common values, the sea and the course, the ship, its roll, a point on
// board, and the limits of the motions.
globalThis.NavalWeb ??= {};

NavalWeb.createSeakeepingInputs = (container, core, { page, limitSources }, store, onChange) => {
  const { commonFields } = NavalWeb;
  const { fixed, input: inputText, withUnit } = NavalWeb.numberText;
  const PAGE_ID = "seakeeping";
  const KG = "vertical_centre_of_gravity_m";

  const panel = NavalWeb.createPageInputs(PAGE_ID, page, container, store, onChange);
  const { inputs, numberField, numberRow, lockedRow, choiceRow, group } = panel;
  const number = (key) => inputs().numbers[key];
  const isJonswap = () => inputs().choices.spectrum === "jonswap";
  const hasOwnDamping = () => inputs().choices.roll_damping === "own_value";
  const numberWithUnit = (key) => (number(key) === null ? "-" : withUnit(inputText(number(key)), numberField(key).unit));
  const rollText = (read, decimals) => (each) => (each.roll.hasResult ? fixed(read(each.roll), decimals) : "-");

  const groups = () => [
    panel.commonGroup(core.waterAt15DegC, ["one_speed", "hull_and_kg", "water"]),
    group("sea", "Sea state", () => `${numberWithUnit("significant_wave_height_m")}, ${numberWithUnit("peak_period_s")}`, {},
      choiceRow("spectrum"), numberRow("significant_wave_height_m"), numberRow("peak_period_s"),
      isJonswap() ? numberRow("peak_enhancement_factor") : null, numberRow("wave_heading_deg"), numberRow("duration_hours")),
    group("ship", "Ship", () => "", {},
      numberRow("pitch_radius_of_gyration_m"), numberRow("frequency_count"),
      lockedRow("section_count", "Sections used", "", ({ result }) => (result ? String(result.ship.sectionCount) : "-"),
        "The sections of the hull with a breadth at the waterline.")),
    group("roll", "Roll", (each) => (each?.roll.hasResult ? `${fixed(each.roll.ship.naturalRollPeriodS, 1)} s` : "No result"), {},
      numberRow("metacentric_height_m"), numberRow("roll_radius_of_gyration_m"),
      lockedRow("roll_period", "Natural roll period", "s", rollText(({ ship }) => ship.naturalRollPeriodS, 2),
        "From GM and the radius of gyration."),
      choiceRow("roll_damping"),
      ...(hasOwnDamping() ? [numberRow("damping_percent_of_critical")] : [
        numberRow("bilge_keel_length_m"), numberRow("bilge_keel_breadth_m"), numberRow("wave_amplitude_m"),
        lockedRow("sea_damping", "Damping in this sea", "% crit.", rollText(({ motions }) => motions.dampingPercentOfCritical, 2),
          "In percent of the critical damping. It grows with the roll of the ship.")])),
    group("point", "Point on board", (each) => (each?.result ? `${fixed(each.result.pointFromAftPerpendicularM, 1)} m` : "-"), {},
      numberRow("point_from_aft_perpendicular_m"), numberRow("point_height_above_baseline_m")),
    group("limits", "Limits", () => `${numberWithUnit("largest_roll_rms_deg")}, ${numberWithUnit("largest_pitch_rms_deg")}`, {},
      ...Object.keys(limitSources).map((key) => numberRow(key))),
  ];

  // ---------------------------------------------------------------------- messages

  function limitMessage(key) {
    const limit = number(key);
    if (limit === null) return { key, kind: "note", text: "Empty: not checked" };
    if (limit <= 0) return { key, kind: "error", text: "Enter a number above 0, or nothing" };
    const isStartValue = limit === page.defaultInputs.numbers[key];
    return { key, kind: "note", text: isStartValue ? limitSources[key] : numberField(key).tooltip };
  }

  // Below an empty box: what the calculation uses instead
  function usedValueMessages({ result, roll }) {
    if (!result) return [];
    const found = [
      ["pitch_radius_of_gyration_m", "a quarter of the length", result.ship.pitchRadiusOfGyrationM],
      ["point_from_aft_perpendicular_m", "forward perpendicular", result.pointFromAftPerpendicularM]];
    if (roll.hasResult) {
      found.push(["metacentric_height_m", "from the offsets and KG", roll.ship.metacentricHeightM],
        ["roll_radius_of_gyration_m", "from the period formula of the IS Code", roll.ship.rollRadiusOfGyrationM],
        ["point_height_above_baseline_m", "height of the centre of gravity", roll.pointHeightAboveBaselineM]);
    }
    return found.filter(([key]) => number(key) === null)
      .map(([key, meaning, lengthM]) => ({ key, kind: "note", text: `Empty: ${meaning}, ${fixed(lengthM, 2)} m` }));
  }

  // Only roll waits for KG, so an empty KG is not an error of the page.
  function rollMessages({ noResult }) {
    if (!noResult) return [];
    const isKgEmpty = noResult.fieldKeys.includes(KG) && !store.valuesUsedBy(PAGE_ID).values[KG];
    return isKgEmpty ? [{ key: KG, kind: "warning", text: "Needed for roll" }] : panel.messageAt(noResult, "error");
  }

  panel.describe(groups, (each) => {
    const messages = [...commonFields.pageMessages(store, PAGE_ID),
      { key: "wave_heading_deg", kind: "note", text: "180 head, 90 beam, 0 following" },
      { key: "frequency_count", kind: "note", text: "For heave and pitch. Roll uses its own" },
      ...Object.keys(limitSources).map(limitMessage)];
    if (!each) return messages;
    messages.push(...usedValueMessages(each), ...each.warnings.flatMap((warning) => panel.messageAt(warning, "warning")),
      ...rollMessages(each.roll));
    if (each.isWaitingForInputs) messages.push(...panel.missingMessages(each.failure));
    else if (each.failure) messages.push(...panel.messageAt(each.failure, "error"));
    return messages;
  });
  return panel;
};
