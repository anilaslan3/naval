"use strict";
// The inputs of the Rudder page: the Common values, the rudder, its two parts when it is a semi-spade
// rudder, the speeds, the stock, and the ship for the area guides.
globalThis.NavalWeb ??= {};

NavalWeb.createRudderInputs = (container, core, page, store, onChange) => {
  const { commonFields } = NavalWeb;
  const { fixed, input: inputText, speed: speedText } = NavalWeb.numberText;
  const { element } = NavalWeb.html;
  const PAGE_ID = "rudder";
  const PARTS_DO_NOT_ADD_UP = "The two parts do not add up to the rudder area";

  const panel = NavalWeb.createPageInputs(PAGE_ID, page, container, store, onChange);
  const { inputs, numberRow, lockedRow, choiceRow, switchRow, group } = panel;
  const isSemiSpade = () => inputs().choices.blade === "semi_spade";
  const bending = () => inputs().choices.stock_bending;
  const values = () => store.valuesUsedBy(PAGE_ID).values;
  const squareMetres = (area) => (area === null || area === undefined ? "-" : `${fixed(area, 3)} m²`);

  const partRows = (part, title) => [element("h3", { class: "is-small" }, title),
    numberRow(`${part}.area_m2`, "Area"), numberRow(`${part}.mean_breadth_m`, "Mean breadth"),
    numberRow(`${part}.balance_ratio`, "Balance ratio"),
    switchRow(`${part}.is_behind_fixed_structure`, { label: "Behind a fixed structure" })];

  const groups = () => [
    panel.commonGroup(core.waterAt15DegC, ["speed", "hull_size", "rudder_size"]),
    group("rudder", "Rudder", () => (isSemiSpade() ? "Semi-spade" : "Without cut-outs"), {},
      choiceRow("blade"), choiceRow("profile"), choiceRow("position"),
      ...(isSemiSpade()
        ? [lockedRow("mean_breadth_m", "Mean breadth", "m", ({ result }) => result && fixed(result.meanBreadthM, 3), "From the two parts")]
        : [numberRow("mean_breadth_m"), numberRow("balance_ratio")]),
      lockedRow("aspect_ratio", "Aspect ratio", "", ({ result }) => result && fixed(result.aspectRatio, 3),
        "Height² ÷ area. The area includes the horn when it is given in Common.")),
    isSemiSpade() ? group("parts", "Rudder parts", (each) => squareMetres(each?.areaOfPartsM2), {},
      ...partRows("upper_part", "Beside the horn"), ...partRows("lower_part", "Below the horn"),
      lockedRow("area_of_parts", "Both parts", "m²", ({ areaOfPartsM2: area }) => area && fixed(area, 3))) : null,
    group("speeds", "Speeds", () => (values().ship_speed_knots ? `${speedText(values().ship_speed_knots)} kn` : "-"), {},
      lockedRow("speed_ahead", "Ahead", "kn", () => values().ship_speed_knots && inputText(values().ship_speed_knots), "From Common"),
      numberRow("astern_speed_knots")),
    group("stock", "Rudder stock", (each) => (each?.result ? `${fixed(each.result.stockDiameterM * 1000, 1)} mm` : "-"), {},
      numberRow("stock_yield_strength_n_per_mm2"), numberRow("stock_tensile_strength_n_per_mm2"),
      choiceRow("stock_bending"),
      ...(bending() === "spade_rudder"
        ? ["neck_bearing_above_rudder_top_m", "top_breadth_m", "bottom_breadth_m"].map((key) => numberRow(key)) : []),
      bending() === "own_lever" ? numberRow("own_bending_lever_m") : null,
      numberRow("chosen_stock_diameter_mm")),
    group("area", "Area guide", (each) => (each?.area?.ownAreaRatio ? `${fixed(each.area.ownAreaRatio * 100, 2)} %` : "-"), {},
      choiceRow("ship_type"), numberRow("number_of_rudders")),
  ].filter(Boolean);

  function notes({ result }) {
    const { numbers, choices } = inputs();
    const found = [["rudder_area_with_horn_m2",
      values().rudder_area_with_horn_m2 === null ? "Empty: no horn. Used for K1 only" : "Used for K1 only"]];
    if (isSemiSpade()) found.push(["blade", "Enter the two parts below"]);
    if (choices.ship_type === "large_bulk_carrier_or_tanker") {
      found.push(["ship_type", "For a displacement above 50 000 t"]);
    }
    if (result) {
      if (numbers.astern_speed_knots === null) {
        found.push(["astern_speed_knots", `Empty: half of the speed ahead, ${fixed(result.astern.speedKnots, 2)} kn`]);
      }
      if (!isSemiSpade() && numbers.mean_breadth_m === null) {
        found.push(["mean_breadth_m", `Empty: area ÷ height, ${fixed(result.meanBreadthM, 3)} m`]);
      }
      if (bending() === "none") found.push(["stock_bending", "Enough only where the stock does not bend"]);
      if (bending() === "spade_rudder" && numbers.top_breadth_m === null && numbers.bottom_breadth_m === null) {
        found.push(["bottom_breadth_m", "Both empty: a rectangle"]);
      }
    }
    return found.map(([key, text]) => ({ key, kind: "note", text }));
  }

  panel.describe(groups, (rudder) => {
    const messages = [...commonFields.pageMessages(store, PAGE_ID), ...commonFields.speedMessages(values())];
    if (!rudder) return messages;
    const { failure, areaFailure, result } = rudder;
    messages.push(...notes(rudder), ...rudder.warnings.flatMap((warning) => panel.messageAt(warning, "warning")));
    if (rudder.isWaitingForInputs) messages.push(...panel.missingMessages(failure));
    else if (rudder.doPartsNotAddUp) {
      messages.push({ key: "blade", kind: "warning", text: PARTS_DO_NOT_ADD_UP },
        { key: "area_of_parts", kind: "warning",
          text: `Rudder area in Common ${squareMetres(values().rudder_area_m2)}. They must be equal within 1 %.` });
    } else if (failure) messages.push(...panel.messageAt(failure, "error"));
    if (rudder.areaIsWaitingForInputs) {
      messages.push(...areaFailure.fieldKeys.map((key) => ({ key, kind: "note", text: "Needed for the area guides only" })));
    } else if (areaFailure) messages.push(...panel.messageAt(areaFailure, "error"));
    if (result?.isChosenStockDiameterSufficient === false) {
      messages.push({ key: "chosen_stock_diameter_mm", kind: "warning",
        text: `Below the required ${fixed(result.stockDiameterM * 1000, 2)} mm` });
    }
    return messages;
  });
  return panel;
};
