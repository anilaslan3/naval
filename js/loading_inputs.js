"use strict";
// The inputs of the Loading conditions page: which condition is shown, its sums, and the two settings for all
// conditions. The weights and tanks are in the table below the graph.
globalThis.NavalWeb ??= {};

NavalWeb.createLoadingInputs = (container, page, store, conditions, onChange) => {
  const { fixed } = NavalWeb.numberText;
  const { downfloodingNote } = NavalWeb.stabilityTexts;
  const PAGE_ID = "loading_conditions";

  const panel = NavalWeb.createPageInputs(PAGE_ID, page, container, store, onChange);
  const { form, inputs, numberRow, lockedRow, choiceRow, group } = panel;

  // The sums need no calculation of the hull, so they follow every change at once.
  const sumRow = (key, label, unit, member, decimals, note = "") => lockedRow(key, label, unit, () => {
    const { totals } = conditions.sums();
    return totals ? fixed(totals[member], decimals) : "-";
  }, note);

  function countText() {
    const { length } = conditions.list();
    return length === 0 ? "None yet" : `${length} condition${length === 1 ? "" : "s"}`;
  }
  const massSummary = () => {
    const { totals } = conditions.sums();
    return totals ? `${fixed(totals.displacementMassT, 0)} t` : "-";
  };

  const groups = () => [
    group("condition", "Loading condition", countText, {},
      form.choiceRow("condition", "Shown", conditions.list().map((condition, i) => ({ id: String(i), text: conditions.nameOf(condition) })),
        String(conditions.shownIndex()), (id) => conditions.show(Number(id)), { isDisabled: conditions.list().length === 0 })),
    group("totals", "Totals of this condition", massSummary, {},
      sumRow("displacement", "Displacement", "t", "displacementMassT", 1),
      sumRow("lcg", "LCG from aft perp.", "m", "lcgFromAftPerpendicularM", 3),
      sumRow("kg", "KG above base", "m", "verticalCentreOfGravityM", 3),
      sumRow("tcg", "Centre of gravity from centreline", "m", "transverseCentreOfGravityM", 3, "Positive to starboard."),
      sumRow("moment", "Free surface moment", "t m", "freeSurfaceMomentTM", 1, "The sum of density × inertia of all tanks."),
      sumRow("correction", "Free surface correction", "m", "freeSurfaceCorrectionM", 3, "Free surface moment ÷ displacement."),
      sumRow("corrected_kg", "KG, corrected", "m", "correctedVerticalCentreOfGravityM", 3)),
    group("settings", "Calculation, all conditions", () => (inputs().choices.trim_while_heeling === "free" ? "Free trim" : "Held trim"), {},
      choiceRow("trim_while_heeling"), numberRow("downflooding_angle_deg")),
  ];

  panel.describe(groups, (result) => {
    const isFree = inputs().choices.trim_while_heeling === "free";
    const messages = [{ key: "trim_while_heeling", kind: "note",
      text: isFree ? "Free is what the IS Code recommends" : "Held trim gives a larger GZ" }];
    const { reason, isWaitingForInputs } = conditions.sums();
    if (reason) messages.push({ key: "displacement", kind: isWaitingForInputs ? "warning" : "error", text: reason });
    const shown = result?.cases[conditions.shownIndex()];
    if (!shown) return messages;
    messages.push(...shown.warnings.flatMap((warning) => panel.messageAt(warning, "warning")));
    if (shown.noResult) messages.push(...panel.messageAt(shown.noResult, "error"));
    if (shown.result) {
      messages.push({ key: "downflooding_angle_deg", kind: "note",
        text: downfloodingNote(shown.result.criteria.upperAngleDeg, inputs().numbers.downflooding_angle_deg) });
    }
    return messages;
  });
  return panel;
};
