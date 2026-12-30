"use strict";
// The inputs of the Shaft page. Power and speed come from the Propulsion page, or are entered here.
globalThis.NavalWeb ??= {};

NavalWeb.createShaftInputs = (container, page, store, onChange) => {
  const { fixed, power } = NavalWeb.numberText;
  const DIAMETER_STEP_MM = 5;
  const LOAD_DECIMALS = 1;

  const panel = NavalWeb.createPageInputs("shaft", page, container, store, onChange);
  const { inputs, numberRow, choiceRow, switchRow, group } = panel;

  const isLinked = () => inputs().choices.power_source === "propulsion_page";
  const shafts = () => panel.result()?.result;
  const load = () => panel.result()?.load;
  const diameterText = (readShaft) => (shafts() ? `${fixed(readShaft(shafts()).diameterM * 1000, 1)} mm` : "-");

  // Own values start at the linked values, as they stand in the locked boxes.
  function chooseSource(id) {
    const { powerW, rotationRateRpm } = load() ?? {};
    panel.change((each) => {
      each.choices.power_source = id;
      if (id !== "own_values" || !powerW || !rotationRateRpm) return;
      each.numbers.rated_power_kw = Number((powerW / 1000).toFixed(LOAD_DECIMALS));
      each.numbers.rated_rotation_rate_rpm = Number(rotationRateRpm.toFixed(LOAD_DECIMALS));
    }, true);
  }

  // My diameters start at the next round number above the required ones.
  function startDiameters(each) {
    const nextStep = (diameterM) => Math.ceil(diameterM * 1000 / DIAMETER_STEP_MM) * DIAMETER_STEP_MM;
    if (!shafts()) return;
    panel.fillWhenEmpty(each, "chosen_propeller_shaft_diameter_mm", nextStep(shafts().propellerShaftAft.diameterM), 0);
    panel.fillWhenEmpty(each, "chosen_intermediate_shaft_diameter_mm", nextStep(shafts().intermediateShaft.diameterM), 0);
  }

  const loadRow = (key, label, unit, text) => (isLinked()
    ? panel.lockedRow(key, label, unit, ({ load: linked }) => text(linked)) : numberRow(key));

  panel.describe(() => [
    group("power", "Power and speed", () => (isLinked() ? "From Propulsion" : "Own values"), {},
      choiceRow("power_source", { choose: chooseSource }),
      loadRow("rated_power_kw", "Power per shaft", "kW", ({ powerW }) => powerW && power(powerW / 1000)),
      loadRow("rated_rotation_rate_rpm", "Shaft speed", "rpm", ({ rotationRateRpm }) =>
        rotationRateRpm && fixed(rotationRateRpm, LOAD_DECIMALS)),
      choiceRow("drive")),
    group("propeller_shaft", "Propeller shaft", () => diameterText((each) => each.propellerShaftAft), {},
      choiceRow("propeller_fit"), choiceRow("propeller_shaft_forward_feature"),
      numberRow("propeller_shaft_tensile_strength_n_per_mm2"), numberRow("propeller_shaft_bore_mm")),
    group("intermediate_shaft", "Intermediate shaft", () => diameterText((each) => each.intermediateShaft), {},
      choiceRow("intermediate_shaft_feature"), choiceRow("intermediate_shaft_steel"),
      numberRow("intermediate_shaft_tensile_strength_n_per_mm2"), numberRow("intermediate_shaft_bore_mm")),
    group("diameters", "My diameters", () => "", {},
      switchRow("check_my_diameters", { switchedOn: startDiameters }),
      ...(inputs().switches.check_my_diameters
        ? [numberRow("chosen_propeller_shaft_diameter_mm"), numberRow("chosen_intermediate_shaft_diameter_mm")] : [])),
  ], (result) => {
    const messages = panel.emptyBoxMessages(page.numbers.map(({ key }) => key)
      .filter((key) => !isLinked() || !["rated_power_kw", "rated_rotation_rate_rpm"].includes(key)));
    if (!result) return messages;
    if (isLinked()) {
      messages.push({ key: "rated_power_kw", kind: "note", text: result.load.powerNote },
        { key: "rated_rotation_rate_rpm", kind: "note", text: result.load.speedNote });
    }
    const checkDiameter = (key, isSufficient, requiredM) => {
      if (isSufficient !== false) return;
      messages.push({ key, kind: "warning", text: `Below the required ${fixed(requiredM * 1000, 2)} mm` });
    };
    const found = result.result;
    if (found) {
      checkDiameter("chosen_propeller_shaft_diameter_mm", found.isChosenPropellerShaftSufficient,
        found.propellerShaftAft.diameterM);
      checkDiameter("chosen_intermediate_shaft_diameter_mm", found.isChosenIntermediateShaftSufficient,
        found.intermediateShaft.diameterM);
    }
    return [...messages, ...panel.coreMessages(result)];
  });
  return panel;
};
