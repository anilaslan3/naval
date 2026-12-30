"use strict";
// The graph of the Loading conditions page with the GZ curves of all conditions, and the table that puts the
// conditions side by side.
globalThis.NavalWeb ??= {};

NavalWeb.loadingGraphs = (() => {
  const { fixed } = NavalWeb.numberText;
  const { nearestIndex } = NavalWeb.chartScale;
  const { angle: angleText } = NavalWeb.stabilityTexts;
  const value = (number) => fixed(number, 3);

  const GRAPHS = [{ id: "righting_levers", text: "GZ curves of all conditions" }];
  const TABLE_PARTS = [{ id: "items", title: "Weights and tanks" }, { id: "conditions", title: "All conditions" }];

  // A case: { name, colour, result, noResult: { text }, warnings }, one for each condition
  const notMetCount = ({ criteria: { criteria } }) => criteria.filter(({ isSatisfied }) => !isSatisfied).length;

  // ------------------------------------------------------------------------- graph

  // All conditions are calculated at the same angles, so any curve gives them.
  const anglesOf = (cases) => (cases.find(({ result }) => result)?.result.levers.curve ?? []).map(({ heelDeg }) => heelDeg);

  function markedAngle(anglesDeg, shown, chosenDeg) {
    const wanted = chosenDeg ?? shown?.result?.levers.heelAtLargestRightingLeverDeg ?? null;
    return wanted === null || anglesDeg.length === 0 ? null : anglesDeg[nearestIndex(anglesDeg, wanted)];
  }

  function chart(cases, markedX, choose) {
    const xs = anglesOf(cases);
    return {
      xs, xLabel: "Heel angle, °", markedX, unit: "m", choose, emptyText: cases[0]?.noResult?.text ?? "No loading condition yet.",
      columns: cases.filter(({ result }) => result).map(({ name, colour, result: { levers: { curve } } }) => ({
        name, colour, text: value, values: curve.map(({ rightingLeverM }) => rightingLeverM),
        markedValue: markedX === null ? null : curve[xs.indexOf(markedX)].rightingLeverM,
      })),
    };
  }

  // ------------------------------------------------------------------------- table

  const ROWS = [
    ["Displacement, t", ({ totals }) => fixed(totals.displacementMassT, 1)],
    ["Draft aft, m", ({ draughtAftM }) => value(draughtAftM)],
    ["Draft forward, m", ({ draughtForwardM }) => value(draughtForwardM)],
    ["Trim by stern, m", ({ trimBySternM }) => value(trimBySternM)],
    ["LCG from aft perp., m", ({ totals }) => value(totals.lcgFromAftPerpendicularM)],
    ["KG, m", ({ totals }) => value(totals.verticalCentreOfGravityM)],
    ["Free surface correction, m", ({ totals }) => value(totals.freeSurfaceCorrectionM)],
    ["KM, transverse, m", ({ levers }) => value(levers.transverseMetacentreAboveKeelM)],
    ["GM, corrected, m", ({ levers }) => value(levers.initialMetacentricHeightM)],
    ["Largest GZ, m", ({ levers }) => value(levers.largestRightingLeverM)],
    ["Angle of largest GZ, °", ({ levers }) => fixed(levers.heelAtLargestRightingLeverDeg, 1)],
  ];

  function conditionsTable(cases) {
    if (cases.length === 0) return {};
    // A condition without a result has "-" and the reason.
    const row = (name, text, hasWarning = () => false) => ({
      name,
      cells: cases.map(({ result, noResult }) => (result ? { text: text(result), hasWarning: hasWarning(result) } : { text: "-", note: noResult.text })),
    });
    // The criteria are the same for every condition, because the downflooding angle is.
    const criteria = cases.find(({ result }) => result)?.result.criteria.criteria ?? [];
    return {
      headings: ["Condition", ...cases.map(({ name }) => name)],
      rows: [
        ...ROWS.map(([name, text]) => row(name, text)),
        ...criteria.map(({ shortName }, i) => {
          const own = (result) => result.criteria.criteria[i];
          return row(shortName, (result) => `${own(result).valueText}, ${own(result).isSatisfied ? "met" : "not met"}`,
            (result) => !own(result).isSatisfied);
        }),
        ...(criteria.length === 0 ? [] : [row("IMO criteria",
          (result) => (notMetCount(result) === 0 ? "All met" : `${notMetCount(result)} not met`), (result) => notMetCount(result) > 0)]),
      ],
    };
  }

  // shown: the index of the condition whose largest GZ is marked, until an angle is chosen
  function graphOf(cases, shown, chosenDeg, chooseAngle) {
    const markedX = markedAngle(anglesOf(cases), cases[shown], chosenDeg);
    const hasCurve = cases.some(({ result }) => result);
    return {
      chart: chart(cases, markedX, chooseAngle),
      at: markedX === null ? "" : `GZ at ${angleText(markedX)}° of heel`,
      // Without any curve the reason stands in the empty graph.
      notes: hasCurve ? cases.filter(({ result }) => !result).map(({ name, noResult }) => `${name}: ${noResult.text}`) : [],
      tables: { conditions: conditionsTable(cases) },
    };
  }

  return { GRAPHS, TABLE_PARTS, graphOf, notMetCount };
})();
