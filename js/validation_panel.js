"use strict";
// Compares published examples with the values that this page calculates now.
globalThis.NavalWeb ??= {};

NavalWeb.validationPanel = (() => {
  const { element, box } = NavalWeb.html;
  const { significant } = NavalWeb.numberText;
  const DIGITS = 5;  // as in the validation report of the core

  const signed = (value, text) => (value > 0 ? `+${text}` : text);

  // The core gives no percentage when the published value is 0. Then the difference itself.
  const differenceText = (check) => (check.publishedValue === 0
    ? signed(check.deviation, significant(check.deviation, 2))
    : `${signed(check.deviationPercent, significant(check.deviationPercent, 2))}%`);

  const checkRow = (check) => element("div", { class: "check" },
    element("div", {},
      element("span", { class: check.passed ? "mark-ok" : "mark-error" }, check.passed ? "✓ " : "✗ "),
      check.quantity),
    element("div", { class: "numbers" },
      element("span", {}, `Published ${significant(check.publishedValue, DIGITS)}`),
      element("span", {}, `Calculated ${significant(check.computedValue, DIGITS)}`),
      element("span", {}, differenceText(check))),
    check.note ? element("p", { class: "muted" }, check.note) : null);

  function example(report) {
    const passed = report.checks.filter((check) => check.passed).length;
    return [
      element("h2", {}, report.title),
      element("p", { class: "muted" }, `Source: ${report.source}`),
      element("details", { open: !report.passed },
        element("summary", {}, `${passed} of ${report.checks.length} values within tolerance`),
        ...report.checks.map(checkRow)),
    ];
  }

  // Gives true when every published value is reproduced.
  function show(container, method, reports) {
    const allPassed = reports.every((report) => report.passed);
    container.replaceChildren(
      allPassed
        ? box("ok", "✓ Published examples reproduced. Every value is within its tolerance. "
            + "This page calculated them now.")
        : box("error", "✗ At least one value is outside its tolerance."),
      box(method.validationStatus === "validated" ? "ok" : "warning",
        `Status of the method: ${method.validationStatus}. ${method.validationReason}`),
      ...reports.flatMap(example));
    return allPassed;
  }

  return { show };
})();
