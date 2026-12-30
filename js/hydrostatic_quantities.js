"use strict";
// The hydrostatic values as text. Their names, units and decimals come from the core
// (web/src/hydrostatics.cpp).
globalThis.NavalWeb ??= {};

NavalWeb.createHydrostaticQuantities = (quantities) => {
  const { fixed, withUnit } = NavalWeb.numberText;
  const of = (key) => quantities.find((quantity) => quantity.key === key);
  const joined = (name, unit) => (unit === "" ? name : `${name}, ${unit}`);

  // The core gives 0 for some values that cannot be calculated.
  const numberText = (key, number) =>
    (of(key).isDashWhenZero && number === 0 ? "-" : fixed(number, of(key).decimals));

  return {
    all: quantities,
    of,
    numberText,
    textWithUnit: (key, number) => withUnit(numberText(key, number), of(key).unit),
    nameWithUnit: (key) => joined(of(key).name, of(key).unit),
    symbolWithUnit: (key) => joined(of(key).symbol, of(key).unit),  // for the heading of a table
  };
};

// 9.75, or 9.754 when the third digit matters
NavalWeb.draftText = (draughtM) => {
  const areTwoDecimalsEnough = Math.abs(draughtM * 100 - Math.round(draughtM * 100)) < 1e-6;
  return NavalWeb.numberText.fixed(draughtM, areTwoDecimalsEnough ? 2 : 3);
};
