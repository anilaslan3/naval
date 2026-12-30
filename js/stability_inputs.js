"use strict";
// The inputs of the Stability page: the Common values, the loading condition, the openings, the wind and
// the rolling for the weather criterion, and the heel angles.
globalThis.NavalWeb ??= {};

NavalWeb.createStabilityInputs = (container, core, page, store, onChange) => {
  const { commonFields } = NavalWeb;
  const { fixed } = NavalWeb.numberText;
  const { angle: angleText, downfloodingNote } = NavalWeb.stabilityTexts;
  const PAGE_ID = "stability";
  const HEEL_KEYS = ["largest_heel_deg", "heel_step_deg"];
  const LINKED_WEATHER_KEYS = ["waterline_length_m", "moulded_breadth_m"];

  const panel = NavalWeb.createPageInputs(PAGE_ID, page, container, store, onChange);
  const { inputs, numberRow, lockedRow, choiceRow, group } = panel;
  const number = (key) => inputs().numbers[key];
  const threeDecimals = (value) => fixed(value, 3);

  function weatherSummary(result) {
    if (!result) return "-";
    const { state, result: weather } = result.weather;
    return { not_given: "Not given", no_result: "No result", no_angle_of_rest: "Not met", calculated: `b ÷ a ${weather?.areaRatioText}` }[state];
  }

  function heelSummary(result) {
    const isRefused = result?.failure?.fieldKeys.some((key) => HEEL_KEYS.includes(key));
    return isRefused || number("largest_heel_deg") === null ? "-" : `To ${angleText(number("largest_heel_deg"))}°`;
  }

  const groups = () => [
    panel.commonGroup(core.waterAt15DegC, ["loading", "water"]),
    group("loading", "Loading condition", (each) => (each?.levers ? `GM ${fixed(each.levers.initialMetacentricHeightM, 2)} m` : "-"), {},
      lockedRow("upright_draught_forward", "Upright draft, fore", "m", ({ levers }) => levers && threeDecimals(levers.draughtForwardM),
        "For the displacement and trim of Common"),
      lockedRow("upright_draught_aft", "Upright draft, aft", "m", ({ levers }) => levers && threeDecimals(levers.draughtAftM)),
      choiceRow("trim_while_heeling"), numberRow("free_surface_correction_m"),
      lockedRow("corrected_kg", "KG, corrected", "m", ({ levers }) => levers && threeDecimals(levers.correctedVerticalCentreOfGravityM),
        "KG of Common with the free surface correction."),
      numberRow("transverse_centre_of_gravity_m")),
    group("openings", "Openings", () => (number("downflooding_angle_deg") === null ? "Not given" : `${angleText(number("downflooding_angle_deg"))}°`), {},
      numberRow("downflooding_angle_deg")),
    group("wind", "Wind and rolling", weatherSummary, {},
      numberRow("windage_area_m2"), numberRow("windage_area_centre_above_baseline_m"), choiceRow("bilge_type"),
      inputs().choices.bilge_type === "round_with_keels" ? numberRow("bilge_keel_area_m2") : null,
      numberRow("roll_period_s"), numberRow("wind_pressure_pa")),
    group("angles", "Heel angles", heelSummary, {},
      ...HEEL_KEYS.map((key) => numberRow(key))),
  ];

  // Below the boxes when there is nothing more important to say
  function notes({ levers, criteria, weather: { result: weather } }) {
    const found = [["free_surface_correction_m", "Added to KG"], ["transverse_centre_of_gravity_m", "Either side gives the same curve"]];
    if (levers && inputs().choices.trim_while_heeling === "held") found.push(["trim_while_heeling", "Held trim gives a larger GZ"]);
    if (number("windage_area_m2") === null) found.push(["windage_area_m2", "Empty: no weather criterion"]);
    if (weather) {
      found.push(["windage_area_centre_above_baseline_m", `${fixed(weather.windLeverArmM, 2)} m above half the draft`]);
      if (weather.isRollPeriodFromTheFormula) {
        found.push(["roll_period_s", `Empty: from the formula of the Code, ${fixed(weather.rollPeriodS, 1)} s`]);
      }
    }
    if (criteria) {
      const endsAreaBOnly = weather?.isUpperAngleDownflooding && weather.upperAngleDeg > criteria.upperAngleDeg;
      found.push(["downflooding_angle_deg", endsAreaBOnly ? "Ends area b of the weather criterion only"
        : downfloodingNote(criteria.upperAngleDeg, number("downflooding_angle_deg"))]);
    }
    return found.map(([key, text]) => ({ key, kind: "note", text }));
  }

  function weatherMessages({ reason, isWaitingForInputs, state }) {
    if (!isWaitingForInputs) return panel.messageAt(reason, state === "no_angle_of_rest" ? "warning" : "error");
    return reason.fieldKeys.map((key) => ({ key, kind: "error", text: `Needed for the weather criterion${
      LINKED_WEATHER_KEYS.includes(key) ? ". The Common page can take it from the offsets" : ""}` }));
  }

  panel.describe(groups, (each) => {
    const messages = [...commonFields.pageMessages(store, PAGE_ID)];
    if (!each) return messages;
    const { failure, noCriteria, levers, weather } = each;
    messages.push(...notes(each), ...each.warnings.flatMap((warning) => panel.messageAt(warning, "warning")));
    if (each.isWaitingForInputs) messages.push(...panel.missingMessages(failure));
    else if (failure) messages.push(...panel.messageAt(failure, "error"));
    if (levers && noCriteria) messages.push(...panel.messageAt(noCriteria, "error"));
    if (levers) messages.push(...weatherMessages(weather));
    return messages;
  });
  return panel;
};
