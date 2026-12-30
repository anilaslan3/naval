"use strict";
// The propeller of the Propulsion page at its design speed, for the pages that use it. It is calculated
// beside the page and kept as long as its inputs stay the same.
globalThis.NavalWeb ??= {};

NavalWeb.createPropulsionLink = (core, store) => {
  const { requestFor, withFailureText } = NavalWeb.propulsionCalculation;
  const { centreOfGravityHeight, centreOfGravity, rudder, propeller } = NavalWeb.shipFields;
  const NOT_USED_KEYS = [...centreOfGravityHeight, ...centreOfGravity, ...rudder, ...propeller].map(({ key }) => key);

  const methods = core.resistanceMethods();
  const calculation = NavalWeb.createRememberedCalculation(core, "calculatePropulsion");
  const known = new Map();  // ship id -> { inputs, linked }
  let running = null;       // { inputs, promise }

  function requestOf(ship) {
    const used = store.valuesUsedBy("propulsion", ship);
    const values = Object.fromEntries(Object.entries(used.values).filter(([key]) => !NOT_USED_KEYS.includes(key)));
    const water = NavalWeb.commonFields.waterInUse(used.water, core.waterAt15DegC);
    return requestFor(ship.propulsion.seriesId, ship, { values }, water, []);  // no other speeds
  }

  // What the other pages use (LinkedPropulsion in web/include/web/maneuver.hpp has the same members)
  function linkedValues(result) {
    const { chosen, atDesignSpeed } = result;
    const isAtSpeed = atDesignSpeed?.isCalculated ?? false;
    const failureReason = result.failure?.text ?? "";
    return {
      failureReason,
      propeller: chosen,
      wakeFraction: result.wakeFraction,
      thrustDeductionFraction: result.thrustDeductionFraction,
      propellerCount: result.propellerCount,
      speedFailureReason: atDesignSpeed?.failureReason ?? failureReason,
      shipSpeedKnots: isAtSpeed ? atDesignSpeed.speedKnots : null,
      rotationRateRpm: isAtSpeed ? atDesignSpeed.power.propellerSpeedRpm : null,
      neededRatedPowerW: isAtSpeed ? atDesignSpeed.power.neededRatedPowerW : null,  // all engines together
    };
  }

  // null: not calculated yet with the present inputs
  function resultOf(ship) {
    const last = known.get(ship.id);
    return last && last.inputs === JSON.stringify(requestOf(ship)) ? last.linked : null;
  }

  async function calculateNew(ship, request, inputs) {
    const result = await calculation.calculate(request);
    if (result === null) return null;
    const linked = linkedValues(withFailureText(result, methods));
    known.set(ship.id, { inputs, linked });
    running = null;
    return linked;
  }

  return {
    resultOf,
    // null: another calculation has started meanwhile. One at a time, because one page is visible.
    calculate(ship) {
      const linked = resultOf(ship);
      if (linked) return Promise.resolve(linked);
      const request = requestOf(ship);
      const inputs = JSON.stringify(request);
      if (running?.inputs !== inputs) {
        calculation.stop();
        running = { inputs, promise: calculateNew(ship, request, inputs) };
      }
      return running.promise;
    },
  };
};
