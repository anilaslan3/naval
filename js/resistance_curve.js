"use strict";
// Calculates one method at many speeds, and says where a curve has gaps or warnings.
globalThis.NavalWeb ??= {};

NavalWeb.resistanceCurve = (() => {
  const { speed: speedText } = NavalWeb.numberText;
  const LONGEST_BLOCK_MS = 25;  // the page stays usable between two blocks

  const wait = () => new Promise((resolve) => setTimeout(resolve, 0));

  // The core names the method at the start of an error. The page shows the name itself.
  function withoutMethodName(text, method) {
    const prefix = `${method.name}: `;
    if (!text.startsWith(prefix)) return text;
    const rest = text.slice(prefix.length);
    return rest.charAt(0).toUpperCase() + rest.slice(1);
  }

  // "Savitsky needs: Breadth, Deadrise." The core gives only the names of the missing inputs.
  function missingInputsText(method, missingFieldKeys) {
    const labels = missingFieldKeys.map((key) => NavalWeb.shipFields.labelOf(key)
      ?? method.fields.find((field) => field.key === key).label);
    const text = `${method.name} needs: ${labels.join(", ")}`;
    return text.endsWith(".") ? text : `${text}.`;
  }

  // The result of the core, with `failureReason` and `failureFieldKeys` when there is none.
  function calculate(core, method, shipValues, methodInputs, speedKnots) {
    const result = core.calculateResistance(method.id,
      { ...shipValues, ship_speed_knots: speedKnots }, methodInputs);
    if (result.missingFieldKeys.length > 0) {
      result.failureReason = missingInputsText(method, result.missingFieldKeys);
      result.failureFieldKeys = result.missingFieldKeys;
    } else if (result.failure) {
      result.failureReason = withoutMethodName(result.failure.text, method);
      result.failureFieldKeys = result.failure.fieldKeys;
    }
    return result;
  }

  // Calculates in short blocks. Gives null when isCancelled() becomes true on the way.
  async function calculateCurve(calculateAt, speedsKnots, isCancelled) {
    const points = [];
    let blockStart = performance.now();
    for (const speedKnots of speedsKnots) {
      if (performance.now() - blockStart > LONGEST_BLOCK_MS) {
        await wait();
        if (isCancelled()) return null;
        blockStart = performance.now();
      }
      points.push({ speedKnots, result: calculateAt(speedKnots) });
    }
    return points;
  }

  // The speeds whose result meets the condition, for example "3.0 to 8.2, 12.0".
  function speedsText(points, condition) {
    const ranges = [];
    let first = null;
    points.forEach((point, i) => {
      if (!condition(point.result)) return;
      first ??= point;
      const next = points[i + 1];
      if (next && condition(next.result)) return;
      const from = speedText(first.speedKnots);
      const to = speedText(point.speedKnots);
      ranges.push(from === to ? from : `${from} to ${to}`);
      first = null;
    });
    return ranges.join(", ");
  }

  // One text for each reason why parts of the curve are missing.
  function gapNotes(points) {
    const reasons = new Set(points.map((point) => point.result.failureReason).filter(Boolean));
    return [...reasons].map((reason) => {
      const speeds = speedsText(points, (result) => result.failureReason === reason);
      return `No result at ${speeds} kn. ${reason}`;
    });
  }

  const hasWarning = (result, text) => result.warnings.some((warning) => warning.text === text);

  // Each warning text once, with the speeds where it applies.
  function curveWarnings(points) {
    const results = points.map((point) => point.result);
    const resultCount = results.filter((result) => result.isCalculated).length;
    const texts = new Set(results.flatMap((result) => result.warnings.map((warning) => warning.text)));
    return [...texts].map((text) => {
      const pointCount = results.filter((result) => hasWarning(result, text)).length;
      return {
        text,
        speeds: speedsText(points, (result) => hasWarning(result, text)),
        pointCount,
        isAtEveryResult: pointCount === resultCount,
      };
    });
  }

  return { missingInputsText, calculate, calculateCurve, gapNotes, curveWarnings, hasWarning };
})();
