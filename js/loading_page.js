"use strict";
// Puts the parts of the Loading conditions page together. The page compares the conditions of one ship, not
// ships.
globalThis.NavalWeb ??= {};

NavalWeb.createLoadingConditionsPage = (core, store, app) => {
  const { fixed } = NavalWeb.numberText;
  const { seriesColour } = NavalWeb.chartScale;
  const { GRAPHS, TABLE_PARTS, graphOf } = NavalWeb.loadingGraphs;
  const PAGE_ID = "loading_conditions";
  const CALCULATING = { result: null, noResult: { text: "Calculating…", fieldKeys: [] }, isWaitingForInputs: true, warnings: [] };
  const definitions = core.loadingConditionsDefinitions();
  const results = NavalWeb.createLoadingResults(definitions);
  const calculation = NavalWeb.createRememberedCalculation(core, "calculateLoadingCondition");  // takes 1 to 2 seconds
  let shownIndex = 0;
  let chosenDeg = null;  // null: the angle of the largest GZ of the shown condition
  let cases = [];        // the last results: { name, colour, result, noResult, isWaitingForInputs, warnings }

  const conditions = {
    list: () => store.current()[PAGE_ID].conditions,
    shownIndex: () => shownIndex,
    shown: () => conditions.list()[shownIndex],
    nameOf: ({ name }) => name.trim() || "Unnamed condition",
    sums: () => (conditions.shown() ? core.sumsOfLoadingCondition(conditions.shown())
      : { totals: null, reason: "", isWaitingForInputs: false, massesT: [] }),
    show(index) { showCondition(index); },
  };
  let showCondition = () => {};

  function resultOf(newCases) {
    cases = newCases;
    const [first] = cases;
    const hasNone = cases.every(({ result, noResult }) => !result && noResult.text !== CALCULATING.noResult.text);
    return { cases, warnings: [], failure: hasNone ? first?.noResult ?? { text: "No loading condition yet.", fieldKeys: [] } : null };
  }

  // One condition after the other. A new, deleted or renamed condition is in the graph and the table at once.
  // While only values change, the last results stay until the new ones are there.
  async function calculate(ship, showNow) {
    const { conditions: list, ...settings } = ship[PAGE_ID];
    const names = list.map(conditions.nameOf);
    const newCases = names.map((name, i) => ({ name, colour: seriesColour(i), ...CALCULATING }));
    const hasSameNames = names.length === cases.length && names.every((name, i) => name === cases[i].name);
    if (!hasSameNames) showNow(resultOf(newCases.map((each) => ({ ...each, ...cases.find(({ name }) => name === each.name), colour: each.colour }))));
    const { values, water } = store.commonInUse(ship);
    const { length_between_perpendiculars_m } = values;
    const shipValues = NavalWeb.commonFields.coreValues({ values: { length_between_perpendiculars_m }, water }, core.waterAt15DegC);
    for (const [i, { items }] of list.entries()) {
      const calculated = await calculation.calculate({ shipValues, hull: ship.hydrostatics, settings, condition: { name: names[i], items } });
      if (calculated === null) return null;
      Object.assign(newCases[i], calculated);
    }
    return resultOf(newCases);
  }

  function summary() {
    const { result } = cases[shownIndex] ?? {};
    return result ? [`GM ${fixed(result.levers.initialMetacentricHeightM, 2)} m`, `${fixed(result.totals.displacementMassT, 0)} t`]
      : ["No result, see Results"];
  }

  return NavalWeb.createShipPage(store, app, {
    id: PAGE_ID, title: "Loading conditions", exampleId: "stability", graphs: GRAPHS, tableParts: TABLE_PARTS, comparesShips: false,
    notes: [{ module: "stability/loading_conditions", text: "Loading conditions" },
      { module: "stability/righting_levers", text: "Righting levers" },
      { module: "stability/intact_stability_criteria", text: "Intact stability criteria" }],
  }, ({ frame, calculateSoon, calculateNow, redraw, showResult }) => {
    const inputs = NavalWeb.createLoadingInputs(frame.inputs, definitions.page, store, conditions, calculateSoon);
    const editor = NavalWeb.createLoadingEditor(definitions, store, conditions, {
      onEdited() {
        inputs.showResult(inputs.result());  // the sums
        calculateSoon();
      },
      onListChanged(index) {
        showCondition(index);
        calculateNow();
      },
    });
    showCondition = (index) => {
      shownIndex = index;
      inputs.show();
      editor.show();
      redraw();
    };
    return {
      inputs,
      calculate: (ship) => calculate(ship, showResult),
      stop: calculation.stop,
      ownTables: { items: editor.node },
      startShip() {
        shownIndex = 0;
        chosenDeg = null;
        cases = [];
        editor.show();
      },
      graphOf: () => graphOf(cases, shownIndex, chosenDeg, (heelDeg) => {
        chosenDeg = heelDeg;
        redraw();
      }),
      showResults: (container, [{ name }]) => results.show(container, name, store.current()[PAGE_ID], cases, shownIndex),
      summary,
      methodIds: () => (cases.some(({ result }) => result) ? ["hydrostatics/hull_geometry", "stability/loading_conditions",
        "stability/righting_levers", "stability/intact_stability_criteria"] : []),
      ownView: () => ({ condition: shownIndex }),
      showOwnView: ({ condition = 0 }) => showCondition(condition),
      validation: {
        validations: definitions.validations, reportCount: definitions.validationReportCount, report: core.loadingConditionsValidationReport,
      },
    };
  });
};
