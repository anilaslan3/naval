"use strict";
// The result at one speed.
globalThis.NavalWeb ??= {};

NavalWeb.resistanceResults = (() => {
  const { element, svg, button, box, nameValueRow, largeNumber } = NavalWeb.html;
  const { fixed, force, power, speed: speedText, otherResult } = NavalWeb.numberText;

  // A thin bar for a share of the total. All bars have the same scale. A negative share is orange
  // and goes to the left of zero.
  function shareBar(share, lowest, highest) {
    const x = (value) => (value - lowest) / (highest - lowest) * 100;
    const bar = svg("svg", { class: "share-bar", viewBox: "0 0 100 5", preserveAspectRatio: "none", "aria-hidden": "true" });
    bar.append(svg("rect", {
      x: Math.min(x(0), x(share)), y: 0, width: Math.abs(x(share) - x(0)), height: 5,
      style: `fill: var(${share < 0 ? "--warning" : "--accent"})`,
    }));
    return bar;
  }

  function components(result) {
    const shares = result.components.map((each) => each.resistanceN / result.totalResistanceN);
    const lowest = Math.min(0, ...shares);
    const highest = Math.max(1, ...shares);
    return [
      element("h2", {}, "Components"),
      lowest < 0 ? element("p", { class: "muted" },
        "A negative part lowers the total. Its bar is orange and goes left from zero.") : null,
      ...result.components.map((component, i) => element("div", { class: "component" },
        element("span", {}, component.name),
        element("span", {}, `${force(component.resistanceN / 1000)} kN`),
        element("span", { class: "share" }, `${fixed(shares[i] * 100, 1)}%`),
        shareBar(shares[i], lowest, highest))),
    ];
  }

  // content: { shipName, methodName, speed, shipSpeed, result, comparedWarnings, backToShipSpeed }
  function show(container, content) {
    const { result, speed, shipSpeed } = content;
    const at = speed === null ? "" : ` at ${speedText(speed)} kn`;
    const parts = [element("p", { class: "muted" }, `${content.shipName}, ${content.methodName}${at}`)];
    if (speed === null) {
      parts.push(box("error", "No result. Enter a speed."));
    } else if (!result.isCalculated) {
      parts.push(box("error", `No result. ${result.failureReason}`));
    } else {
      parts.push(...largeNumber(force(result.totalResistanceN / 1000), "kN", "Total resistance"),
        ...largeNumber(power(result.effectivePowerW / 1000), "kW", "Effective power"));
    }
    if (shipSpeed !== null && speed !== shipSpeed) {
      parts.push(button(`Back to ${speedText(shipSpeed)} kn`, content.backToShipSpeed));
    }
    if (result?.isCalculated) {
      parts.push(...(result.warnings.length > 0
        ? result.warnings.map((warning) => box("warning", warning.text))
        : [element("p", { class: "muted" }, "Method limits: no warning")]));
    }
    if (content.comparedWarnings.length > 0) {
      parts.push(element("h2", {}, "Warnings of the compared curves"),
        ...content.comparedWarnings.map((text) => box("warning", text)));
    }
    if (result?.isCalculated) {
      parts.push(...components(result), element("h2", {}, "Other results"),
        ...result.otherResults.map((other) => nameValueRow(other.name, otherResult(other))));
    }
    container.replaceChildren(...parts.filter(Boolean));
  }

  return { show };
})();
