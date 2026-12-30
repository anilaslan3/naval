"use strict";
// Texts that the pages Stability and Loading conditions share.
globalThis.NavalWeb ??= {};

NavalWeb.stabilityTexts = (() => {
  const { fixed } = NavalWeb.numberText;

  // 35, or 34.7 when the first decimal matters
  const angle = (angleDeg) => fixed(angleDeg, Math.abs(angleDeg - Math.round(angleDeg)) < 1e-6 ? 0 : 1);

  // Below the box of the downflooding angle: what it changes in the criteria of the GZ curve
  function downfloodingNote(upperAngleDeg, enteredDeg) {
    if (enteredDeg === null) return `Empty: the areas go up to ${angle(upperAngleDeg)}°`;
    return enteredDeg > upperAngleDeg ? `Above ${angle(upperAngleDeg)}°: no effect on the criteria`
      : "The areas go up to this angle";
  }

  // "All 6 criteria met", or how many are not
  const criteriaBox = (count, notMetCount) => (notMetCount === 0
    ? NavalWeb.html.box("ok", `All ${count} criteria met`)
    : NavalWeb.html.box("warning", `${notMetCount} of ${count} criteria not met`));

  const freeTrimCheck = () => NavalWeb.html.checkRow("information", "Free trim: not validated",
    "There is no published example. It agrees with an exact box and with a separate calculation of this project.");

  return { angle, downfloodingNote, criteriaBox, freeTrimCheck };
})();
