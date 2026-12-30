"use strict";
// The inputs of the Hydrostatics page: the Common values, the offsets, the drafts of the curves, and how
// the points are joined.
globalThis.NavalWeb ??= {};

// editor: the table of offsets (offsets_editor.js)
NavalWeb.createHydrostaticsInputs = (container, core, page, store, editor, onChange) => {
  const { commonFields, hullOffsets, draftText } = NavalWeb;
  const { fixed } = NavalWeb.numberText;
  const PAGE_ID = "hydrostatics";
  const DRAFT_KEYS = ["smallest_draught_m", "largest_draught_m"];
  const FORMS = [{ id: "waterline_table", text: "Waterline table" }, { id: "points_by_station", text: "Points by station" }];

  const panel = NavalWeb.createPageInputs(PAGE_ID, page, container, store, onChange);
  const { form, inputs, numberRow, lockedRow, choiceRow, group } = panel;
  const offsets = () => inputs().offsets;
  const twoDecimals = (value) => (value === null ? "-" : fixed(value, 2));

  const stationText = ({ positionM }, index) => `${index + 1}, at ${positionM === null ? "-" : `${fixed(positionM, 2)} m`}`;

  function stationRows() {
    const station = editor.station();
    const { stations } = offsets();
    if (hullOffsets.isTable(offsets()) || station >= stations.length) return [];
    return [
      form.choiceRow("station", "Station", stations.map((each, i) => ({ id: String(i), text: stationText(each, i) })),
        String(station), (id) => editor.showStation(Number(id))),
      form.row("position_m", "Position", "m",
        form.numberBox("position_m", stations[station].positionM, { mayBeNegative: true }, (number) => {
          panel.change((each) => { each.offsets.stations[station].positionM = number; });
          form.rowOf("station").querySelector("select").options[station].textContent = stationText(stations[station], station);
        }), { note: "From the aft perpendicular, forward is positive." }),
    ];
  }

  function curvesSummary() {
    const { section_curves: section, lengthwise_curves: lengthwise } = inputs().choices;
    if (section !== lengthwise) return "Mixed";
    return section === "smooth" ? "Smooth curves" : "Straight lines";
  }

  const groups = () => [
    panel.commonGroup(core.waterAt15DegC, ["hull_frame", "water"]),
    group("offsets", "Offsets", () => (hullOffsets.isEmpty(offsets()) ? "None yet" : hullOffsets.sizeText(offsets())), {},
      // The key of all offsets, so that messages about the hull appear here
      form.choiceRow("offsets", "Given as", FORMS, offsets().form, (id) => {
        editor.changeForm(id);
        panel.show();  // the user may keep the form
      }),
      ...stationRows(),
      lockedRow("hull_length", "Length of the table", "m", ({ hull }) => hull && twoDecimals(hull.lengthM),
        "From the first station to the last one."),
      lockedRow("lowest_deck_edge", "Lowest deck edge", "m", ({ hull }) => hull && twoDecimals(hull.lowestDeckEdgeM),
        "The top of the lowest section. A waterline must stay below it."),
      lockedRow("greatest_breadth", "Greatest breadth", "m", ({ hull }) => hull && twoDecimals(hull.greatestBreadthM))),
    group("drafts", "Drafts for the curves", (each) => (each?.draughtCount > 0 ? `${each.draughtCount} drafts` : "-"), {},
      ...page.numbers.map(({ key }) => numberRow(key))),
    group("calculation", "Calculation", curvesSummary, {}, choiceRow("section_curves"), choiceRow("lengthwise_curves")),
  ];

  panel.describe(groups, (each) => {
    const messages = [...commonFields.pageMessages(store, PAGE_ID)];
    if (!each) return messages;
    const { failure, isWaitingForInputs, noCurves, warnings, hull } = each;
    messages.push(...warnings.flatMap((warning) => panel.messageAt(warning, "warning")));
    // An empty table is not a mistake. The text is shown in the graph and in the results.
    if (failure && !hullOffsets.isEmpty(offsets())) {
      messages.push(...(isWaitingForInputs ? panel.missingMessages(failure) : panel.messageAt(failure, "error")));
    }
    if (noCurves && noCurves.text !== failure?.text) messages.push(...panel.messageAt(noCurves, "error"));
    for (const key of DRAFT_KEYS) {
      if (each.draughtsAboveDeckEdge.includes(key)) {
        messages.push({ key, kind: "warning", text: `Above the lowest deck edge, ${draftText(hull.lowestDeckEdgeM)} m` });
      } else if (each.draughtsBelowHull.includes(key)) {
        messages.push({ key, kind: "warning", text: `Must be above the lowest point, ${draftText(hull.lowestPointM)} m` });
      }
    }
    return messages;
  });
  return panel;
};
