"use strict";
// The result of the propeller in use at one speed: engine power, checks, warnings, fuel, and the way
// from the resistance to the engine.
globalThis.NavalWeb ??= {};

NavalWeb.propulsionResults = (() => {
  const { element, button, box, nameValueRow, largeNumber, checkRow, warningBoxes } = NavalWeb.html;
  const { fixed, force, power, fuel, volume, speed: speedText, input: inputText } = NavalWeb.numberText;
  const { areaRatioText, cavitationText } = NavalWeb.propulsionCalculation;

  const heading = (text) => element("h2", {}, text);
  const kilowatts = (watts) => `${power(watts / 1000)} kW`;
  const check = (isOk, name, text) => checkRow(isOk ? "ok" : "warning", name, text);

  // ------------------------------------------------------------------------ checks

  function bladeAreaChecks(point, { result, cavitationMethod }) {
    const chosen = areaRatioText(result.chosen.expandedAreaRatio);
    const { cavitation } = point.power.openWater;
    const rows = [check(point.isAreaSufficient, `Cavitation, ${cavitationMethod}`,
      point.smallestAreaRatio === null
        ? `Min. Ae/Ao unknown: the cavitation number is below the range of the method. Chosen ${chosen}`
        : `Min. Ae/Ao ${fixed(point.smallestAreaRatio, 3)}, chosen ${chosen}`)];
    // Gawn-Burrill only: what the cavitation does at this speed
    if (cavitationText(cavitation)) {
      rows.push(check(false, "Cavitation at this speed", cavitationText(cavitation)));
    } else if (cavitation !== "not_calculated" && !point.isAreaSufficient) {
      // The method can give a too high efficiency when the blade area is too small.
      rows.push(check(false, "Efficiency and power", "Not reliable with this Ae/Ao."));
    }
    return rows;
  }

  function engineChecks(point, result) {
    const { engine, reachedSpeed: reached } = result;
    const state = point.engineState;
    const rows = [];
    if (state) {
      // Below its rated rpm an engine cannot give full power, so its torque decides.
      rows.push(
        check(state.isTorqueSufficient,
          `Engine load ${fixed(state.loadPercent, 1)} %, torque ${fixed(state.torquePercent, 1)} %`,
          `${kilowatts(point.power.serviceBrakePowerW)} of ${kilowatts(engine.ratedPowerW * result.propellerCount)}, `
            + `torque limit ${inputText(result.margins.largestEngineLoadPercent)} %`),
        check(state.isRotationRateSufficient, `Engine speed ${fixed(state.rotationRateRpm, 0)} rpm`,
          `Rated ${inputText(engine.ratedSpeedRpm)} rpm`));
    } else {
      rows.push(check(false, "Engine load", point.engineFailure));
    }
    if (!reached) return [...rows, check(false, "Speed with these engines", result.reachedSpeedFailure)];
    const limit = {
      torque: "Limited by engine torque.", rotation_rate: "Limited by engine speed.",
      end_of_speeds: "Highest speed with a resistance; more may be possible.",
    }[reached.limitedBy];
    return [...rows, check(reached.speedKnots >= result.designSpeedKnots - 1e-6,
      `Speed with these engines ${fixed(reached.speedKnots, 1)} kn`,
      `${limit} Load ${fixed(reached.loadPercent, 1)} % at ${fixed(reached.engineSpeedRpm, 0)} rpm. Not validated.`)];
  }

  function warningTexts(point, { result, comparedWarnings }) {
    const texts = result.warnings.map(({ text }) => text);
    for (const { text } of point.warnings) {
      // At the design speed they are already in the list, with the name of the method.
      if (!texts.some((each) => each.endsWith(text))) texts.push(`Resistance: ${text}`);
    }
    return [...texts, ...comparedWarnings];
  }

  // ----------------------------------------------------------------------- results

  function totals(point, result) {
    const { neededRatedPowerW, propellerSpeedRpm } = point.power;
    return [
      ...largeNumber(power(neededRatedPowerW / 1000), "kW", "Required engine power"),
      element("p", { class: "muted" }, `${result.propellerCount} × ${kilowatts(neededRatedPowerW / result.propellerCount)}, `
        + `at most ${inputText(result.margins.largestEngineLoadPercent)} % loaded`),
      ...largeNumber(fixed(propellerSpeedRpm, 1), "rpm", "Propeller speed"),
    ];
  }

  function fuelAndRange({ failure, power: cruising, result }, findsRange) {
    if (!result) return [heading("Fuel and range"), box("warning", `No result. ${failure.text}`)];
    const kind = (isFound) => (isFound ? "strong" : "");
    return [
      heading(`Fuel and range at ${speedText(cruising.speedKnots)} kn`),
      nameValueRow("Engine output in service", kilowatts(cruising.serviceBrakePowerW)),
      nameValueRow("Fuel per hour", `${fuel(result.litresPerH)} L`),
      nameValueRow("Fuel per hour, mass", `${fuel(result.kgPerH)} kg`),
      nameValueRow("Fuel per nautical mile", `${fuel(result.kgPerNauticalMile)} kg`),
      nameValueRow("Sailing time", `${fixed(result.sailingTimeH, 1)} h`),
      nameValueRow("Range", `${fixed(result.rangeNauticalMiles, 0)} nm`, kind(findsRange)),
      nameValueRow("Tank volume", `${volume(result.tankVolumeM3)} m³`, kind(!findsRange)),
      element("p", { class: "muted" }, "The SFC is the same at every load here. A real engine needs more per kWh at "
        + "low load, so its range at low speed is shorter."),
    ];
  }

  const propellerRows = (point, { chosen }) => [
    heading("Propeller"),
    nameValueRow("Type", chosen.name),
    nameValueRow("Blades", String(chosen.bladeCount)),
    nameValueRow("Ae/Ao", areaRatioText(chosen.expandedAreaRatio)),
    nameValueRow("Diameter", `${fixed(chosen.diameterM, 3)} m`),
    nameValueRow("Pitch ratio P/D", fixed(chosen.pitchRatio, 3)),
    nameValueRow("Advance ratio J", fixed(point.power.openWater.advanceCoefficient, 4)),
    nameValueRow("Thrust per propeller", `${force(point.power.thrustPerPropellerN / 1000)} kN`),
    nameValueRow("Wake fraction w", fixed(point.power.wakeFraction, 4)),
  ];

  function powerSteps(point, { margins, relativeRotativeEfficiency }) {
    const { power: at } = point;
    const powerRow = (name, watts) => nameValueRow(name, kilowatts(watts), "strong");
    const step = (name, text) => nameValueRow(name, text, "muted");
    return [
      heading("From resistance to engine"),
      nameValueRow("Resistance", `${force(at.totalResistanceN / 1000)} kN`),
      powerRow("Effective power", at.effectivePowerW),
      step("Hull efficiency", `÷ ${fixed(at.hullEfficiency, 4)}`),
      step("Open-water efficiency", `÷ ${fixed(at.openWater.openWaterEfficiency, 4)}`),
      step("Relative rotative eff.", `÷ ${fixed(relativeRotativeEfficiency, 4)}`),
      powerRow("Delivered power", at.deliveredPowerW),
      step("Shaft efficiency", `÷ ${inputText(margins.shaftEfficiency)}`),
      ...(margins.gearboxEfficiency === 1 ? [] : [step("Gearbox efficiency", `÷ ${inputText(margins.gearboxEfficiency)}`)]),
      powerRow("Engine output, calm water", at.brakePowerW),
      step("Sea margin", `+ ${inputText(margins.seaMarginPercent)} %`),
      powerRow("Engine output in service", at.serviceBrakePowerW),
      step("Largest load", `÷ ${inputText(margins.largestEngineLoadPercent)} %`),
      powerRow("Required engine power", at.neededRatedPowerW),
    ];
  }

  // content: { shipName, result, point, speed, cavitationMethod, findsRange, comparedWarnings,
  //            backToDesignSpeed }. `point` is the result at `speed`, or null.
  function show(container, content) {
    const { result, point, speed } = content;
    const at = speed === null ? "" : ` at ${speedText(speed)} kn`;
    const propeller = result.chosen ? `, ${result.chosen.name}` : "";
    const parts = [element("p", { class: "muted" }, `${content.shipName}${propeller}${at}`)];
    const hasResult = Boolean(point?.isCalculated);
    if (hasResult) parts.push(...totals(point, result));
    else parts.push(box("error", `No result. ${result.failure?.text ?? point?.failureReason ?? "Enter a speed."}`));
    if (result.designSpeedKnots !== null && speed !== null && speed !== result.designSpeedKnots) {
      parts.push(button(`Back to ${speedText(result.designSpeedKnots)} kn`, content.backToDesignSpeed));
    }
    if (hasResult) {
      parts.push(heading("Checks"), ...bladeAreaChecks(point, content),
        ...(result.engine ? engineChecks(point, result) : []), ...warningBoxes(warningTexts(point, content)));
    }
    // At its own speed, also when the chosen speed has no result
    if (result.chosen) parts.push(...fuelAndRange(result.fuel, content.findsRange));
    if (hasResult) parts.push(...propellerRows(point, result), ...powerSteps(point, result));
    container.replaceChildren(...parts);
  }

  return { show };
})();
