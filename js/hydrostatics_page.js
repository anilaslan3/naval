"use strict";
// Puts the parts of the Hydrostatics page together.
globalThis.NavalWeb ??= {};

NavalWeb.createHydrostaticsPage = (core, store, app) => {
  const { hullOffsets } = NavalWeb;
  const { page, validations, quantities: definitions } = core.hydrostaticsDefinitions();
  const quantities = NavalWeb.createHydrostaticQuantities(definitions);
  const graphs = NavalWeb.createHydrostaticsGraphs(quantities);
  const results = NavalWeb.createHydrostaticsResults(quantities);
  const PAGE_ID = "hydrostatics";
  const validationReports = core.hydrostaticsValidationReports();
  let chosenDraught = null;  // null: the mean draft of the ship

  const usedValues = (ship) => NavalWeb.commonFields.coreValues(store.valuesUsedBy(PAGE_ID, ship), core.waterAt15DegC);

  // The curves of a compared ship are at the drafts of the open ship.
  let openShipDraughts = [];
  function calculate(ship, openShip) {
    const request = { shipValues: usedValues(ship), inputs: ship.hydrostatics };
    if (ship !== openShip) return core.calculateHydrostatics(request, openShipDraughts);
    const result = core.calculateHydrostatics(request, null);
    openShipDraughts = result.curves.map(({ draught_m: draughtM }) => draughtM);
    if (chosenDraught !== null && !openShipDraughts.includes(chosenDraught)) chosenDraught = null;
    return result;
  }

  return NavalWeb.createShipPage(store, app, {
    id: PAGE_ID, title: "Hydrostatics", exampleId: PAGE_ID, graphs: graphs.GRAPHS, tableParts: graphs.TABLE_PARTS,
    charts: { heights: NavalWeb.createHeightChart },
    notes: [{ module: "hydrostatics/hydrostatic_curves", text: "Hydrostatic curves" },
      { module: "hydrostatics/hull_geometry", text: "Hull geometry" },
      { module: "hydrostatics/bonjean_curves", text: "Bonjean curves" }],
  }, ({ frame, calculateSoon, redraw }) => {
    const editor = NavalWeb.createOffsetsEditor(core, store, {
      onEdited() {
        inputs.show();
        calculateSoon();
      },
      onStationShown() {
        inputs.show();
        redraw();
      },
    });
    const inputs = NavalWeb.createHydrostaticsInputs(frame.inputs, core, page, store, editor, calculateSoon);
    const shownStation = () => (hullOffsets.isTable(store.current().hydrostatics.offsets) ? null : editor.station());
    return {
      inputs, calculate,
      ownTables: { offsets: editor.node },
      startShip() {
        chosenDraught = null;
        editor.showStation(0);
      },
      graphOf: (lines, graphId) => graphs.graphOf(lines, graphId, {
        draughtM: chosenDraught, station: shownStation(),
        chooseDraught(draughtM) {
          chosenDraught = draughtM;
          redraw();
        },
      }),
      showResults: (container, lines) => results.show(container, lines, {
        common: store.commonInUse(lines[0].ship).values, onThisPage: store.valuesUsedBy(PAGE_ID, lines[0].ship).values,
      }),
      summary: ({ atMeanDraught }) => ["displacement_mass_t", "transverse_metacentre_above_baseline_m"].map((key) =>
        `${quantities.of(key).symbol} ${quantities.textWithUnit(key, atMeanDraught[key])}`),
      methodIds: ([{ result: { atMeanDraught, curves, bonjean } }]) => [
        ...(atMeanDraught || curves.length > 0 ? ["hydrostatics/hull_geometry", "hydrostatics/hydrostatic_curves"] : []),
        ...(bonjean ? ["hydrostatics/bonjean_curves"] : [])],
      ownView: () => ({ station: editor.station() }),
      showOwnView: ({ station = 0 }) => editor.showStation(station),
      validation: { validations, reportCount: validationReports.length, report: (i) => validationReports[i] },
    };
  });
};
