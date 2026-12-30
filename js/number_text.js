"use strict";
// Reads typed numbers and writes all numbers of the page, in the same way as the desktop program
// (ui/src/data/number_text.cpp).
globalThis.NavalWeb ??= {};

NavalWeb.numberText = (() => {
  const NO_BREAK_SPACE = "\u00a0";

  // A decimal comma or point. null when the text is not a number.
  function parse(text) {
    const plain = text.trim().replace(",", ".");
    if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(plain)) return null;
    const value = Number(plain);
    return Number.isFinite(value) ? value : null;
  }

  function withGroupedDigits(text) {
    const [whole, decimals] = text.split(".");
    const grouped = whole.replace(/\B(?=(\d{3})+$)/g, NO_BREAK_SPACE);
    return decimals === undefined ? grouped : `${grouped}.${decimals}`;
  }

  function fixed(value, decimals) {
    const text = value.toFixed(decimals);
    return withGroupedDigits(Number(text) === 0 ? text.replace("-", "") : text);
  }

  // 0.5, 1025, 1.717e+08: no zeros at the end, and a power of ten for very large or small numbers.
  function significant(value, digits) {
    if (value === 0) return "0";
    const exponentText = value.toExponential(digits - 1);
    const exponent = Number(exponentText.split("e")[1]);
    if (exponent >= -4 && exponent < digits) return String(Number(value.toPrecision(digits)));
    const mantissa = String(Number(exponentText.split("e")[0]));
    return `${mantissa}e${exponent < 0 ? "-" : "+"}${String(Math.abs(exponent)).padStart(2, "0")}`;
  }

  const input = (value) => significant(value, 7);

  function speed(knots) {
    const oneDecimalIsEnough = Math.abs(knots * 10 - Math.round(knots * 10)) < 1e-6;
    return knots.toFixed(oneDecimalIsEnough ? 1 : 2);
  }

  const force = (kilonewtons) =>
    fixed(kilonewtons, kilonewtons !== 0 && Math.abs(kilonewtons) < 1 ? 3 : 1);

  const power = (kilowatts) => fixed(kilowatts, Math.abs(kilowatts) < 100 ? 1 : 0);
  const fuel = (amount) => fixed(amount, amount < 100 ? 1 : 0);
  const volume = (cubicMetres) => fixed(cubicMetres, cubicMetres < 10 ? 3 : 1);

  // "12°", "0.34°/s", "26 kn"
  function withUnit(number, unit) {
    if (unit === "") return number;
    return unit.startsWith("°") ? `${number}${unit}` : `${number} ${unit}`;
  }

  // A result that the core gives with its unit and its number of digits
  const otherResult = ({ value, unit, digits, digitsAreSignificant }) =>
    withUnit(digitsAreSignificant ? significant(value, digits) : fixed(value, digits), unit);

  return { parse, fixed, significant, input, speed, force, power, fuel, volume, withUnit, otherResult };
})();
