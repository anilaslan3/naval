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

  // kind: what the values are compared with, when it is not a published example
  const checkRow = (check, kind = "Published") => element("div", { class: "check" },
    element("div", {},
      element("span", { class: check.passed ? "mark-ok" : "mark-error" }, check.passed ? "✓ " : "✗ "),
      check.quantity),
    element("div", { class: "numbers" },
      element("span", {}, `${kind} ${significant(check.publishedValue, DIGITS)}`),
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
        ...report.checks.map((check) => checkRow(check, report.kind))),
    ];
  }

  function summary(reports, reportCount, provesTheResult) {
    if (reports.some((report) => !report.passed)) return box("error", "✗ At least one value is outside its tolerance.");
    if (reports.length < reportCount) {
      return element("p", { class: "muted" }, `Calculating the published examples: ${reports.length} of ${reportCount}`);
    }
    if (!provesTheResult) {
      return box("warning", "! Not validated. The comparisons below are within their tolerance, but they do not prove the "
        + "results of this page. The reasons are in the next boxes.");
    }
    return box("ok", "✓ Published examples reproduced. Every value is within its tolerance. "
      + "This page calculated them now.");
  }

  // validations: [{ method, status, reason }]. `reports` has fewer than `reportCount` reports while
  // the page still calculates them. provesTheResult: false when only parts of the calculation have examples
  function show(container, validations, reports, reportCount = reports.length, provesTheResult = true) {
    container.replaceChildren(summary(reports, reportCount, provesTheResult),
      ...validations.map(({ method, status, reason }) =>
        box(status === "validated" ? "ok" : "warning", `${method}: ${status}. ${reason}`)),
      ...reports.flatMap(example));
  }

  function mark(reports, reportCount = reports.length) {
    if (reports.some((report) => !report.passed)) return "✗";
    return reports.length < reportCount ? "…" : "✓";
  }

  return { show, mark };
})();
