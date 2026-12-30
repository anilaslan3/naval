"use strict";
// Finds the number in a shown text such as "12 345.6 kN", so that a file can have it as a number.
globalThis.NavalWeb ??= {};

NavalWeb.outputValueText = (() => {
  const LONGEST_UNIT = 24;
  // Digits with a no-break space between groups of three, a point or a comma, and an exponent. Then the unit.
  const NUMBER_AND_UNIT = /^([+-]?\d+(?:\u00a0\d{3})*(?:[.,]\d+)?(?:[eE][+-]?\d+)?)\s?([^0-9]*)$/;

  // { value, decimals, unit, numberText }, or null for a text. decimals: -1 with an exponent
  function shownNumber(text) {
    const match = NUMBER_AND_UNIT.exec(text.trim());
    if (!match || match[2].length > LONGEST_UNIT) return null;
    const [, numberText, unit] = match;
    const value = NavalWeb.numberText.parse(numberText.replaceAll("\u00a0", ""));
    if (value === null) return null;
    const decimalSign = numberText.search(/[.,]/);
    const decimals = decimalSign < 0 ? 0 : numberText.length - decimalSign - 1;
    return { value, decimals: /e/i.test(numberText) ? -1 : decimals, unit: unit.trim(), numberText };
  }

  // "12.5 m", but "35.0°"
  const withUnit = ({ value, unit = "" }) => (unit === "" || unit === "°" ? `${value}${unit}` : `${value} ${unit}`);

  return { shownNumber, withUnit };
})();
