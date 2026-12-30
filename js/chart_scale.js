"use strict";
// What all charts share: round numbers for the axes, and the colours of the curves.
globalThis.NavalWeb ??= {};

NavalWeb.chartScale = (() => {
  const seriesColour = (index) => `var(--series-${index % 6})`;

  // 1, 2, 2.5 or 5 times a power of ten, not below the wanted step
  function roundStep(wanted) {
    const power = 10 ** Math.floor(Math.log10(wanted));
    return [1, 2, 2.5, 5, 10].map((factor) => factor * power)
      .find((step) => step >= wanted * (1 - 1e-9));
  }

  // The multiples of the step from the lowest to the highest value
  function ticks(lowest, highest, step) {
    const first = Math.ceil(lowest / step - 1e-9);
    const last = Math.floor(highest / step + 1e-9);
    return Array.from({ length: Math.max(last - first + 1, 0) }, (_, i) => (first + i) * step);
  }

  function decimalsOf(step) {
    for (let decimals = 0; decimals < 6; decimals += 1) {
      if (Math.abs(step - Number(step.toFixed(decimals))) < step * 1e-6) return decimals;
    }
    return 6;
  }

  // The position in a rising list that is nearest to the value
  function nearestIndex(risingValues, value) {
    let from = 0;
    let to = risingValues.length - 1;
    while (to - from > 1) {
      const middle = Math.floor((from + to) / 2);
      if (risingValues[middle] <= value) from = middle;
      else to = middle;
    }
    return value - risingValues[from] < risingValues[to] - value ? from : to;
  }

  // The height of a graph in a file. A drawing with the same scale in both directions needs more.
  const heightInFile = (width, isDrawing = false) => Math.round(width * (isDrawing ? 0.8 : 0.5));

  return { heightInFile, seriesColour, roundStep, ticks, decimalsOf, nearestIndex };
})();
