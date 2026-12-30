"use strict";
// The ships and their values. They are kept in this browser only and are never sent anywhere.
//
// A ship: { id, name, isExample,
//   values, water, propellerSource                       Common, used by every page
//   hullSource                    "own_values", or "hydrostatics_page": Common takes the waterline length, the
//                                 breadth and the displacement from the offsets
//   pageValues: { <page id>: { isOn, values, water, propellerSource } }   what a page has instead
//   methodId, methodInputs        Resistance: the shown method, and the inputs of every method
//   propulsion                    Propulsion: { seriesId, picked: { <series id>: propeller }, numbers,
//                                 choices, isEnteredByHand, hasEngine, moreResistances }
//   modelId, maneuvering,         Maneuvering: the shown model, and the inputs of every model
//   hydrostatics,                 pages that the core describes: { numbers, choices, switches }, for
//   loading_conditions,           Hydrostatics also the offsets (hull_offsets.js), for Loading conditions also
//   stability, shaft, rudder,     the conditions: [{ name, items: [{ kind, name, numbers }] }]
//   seakeeping }
globalThis.NavalWeb ??= {};

// propulsion: core.propulsionDefinitions()
// describedPages: { <page id>: { page, examples } }    page: its boxes (web/include/web/page_inputs.hpp)
//   examples: [{ id, name, shipValues, water, inputs: { <page id>: inputs } }]
// calculateLinkedHull(shipValues, hydrostatics inputs): { shipValues, failure }, see hullSource
// isKept: false for copies of ships that the browser must not keep, see openCopy()
NavalWeb.createShipStore = (methods, models, defaultManeuvers, propulsion, describedPages, calculateLinkedHull,
  { isKept = true } = {}) => {
  const STORAGE_KEY = "navalsuite.web.ships.1";
  const PAGES_WITH_COMMON_VALUES = ["hydrostatics", "stability", "resistance", "propulsion", "maneuvering", "rudder", "seakeeping"];

  // ------------------------------------------------------------- the inputs of a ship

  // An optional value of the example stays empty for a method that the example does not belong to,
  // so it cannot take the place of the ship's own data unnoticed.
  function inputsForOtherShip(method) {
    const inputs = { ...method.exampleInputs };
    for (const field of method.fields) {
      if (field.mayBeEmpty) inputs[field.key] = null;
    }
    return inputs;
  }

  function defaultManeuvering() {
    const coefficients = {};
    for (const { key, defaultValue } of models.flatMap((model) => model.coefficients)) {
      coefficients[key] = { source: "own_value", ownValue: defaultValue };
    }
    return {
      maneuver: "turning_circle", side: "starboard", zigzagTest: "10_10", hullType: "merchant_ship",
      ...structuredClone(defaultManeuvers), coefficients,
    };
  }

  // The resistance comes from the method that the ship has on the Resistance page.
  function completedPropulsion(ship) {
    const { defaultInputs } = propulsion;
    const own = ship.propulsion ?? examples.find(({ id }) => id === ship.id)?.make().propulsion ?? {};
    return {
      seriesId: "wageningen_b", picked: {}, ...structuredClone(defaultInputs), ...own,
      numbers: {
        ...defaultInputs.numbers, cruising_speed_knots: ship.values.ship_speed_knots ?? null, ...own.numbers,
      },
      choices: { ...defaultInputs.choices, resistance_source: ship.methodId ?? methods[0].id, ...own.choices },
    };
  }

  const completedPage = ({ defaultInputs }, own = {}) => ({
    ...structuredClone(defaultInputs), ...own,
    numbers: { ...defaultInputs.numbers, ...own.numbers },
    choices: { ...defaultInputs.choices, ...own.choices },
    switches: { ...defaultInputs.switches, ...own.switches },
  });

  // Everything that a ship needs. The values of `ship` stay. A ship that an older version of this
  // page has kept has no inputs yet for the pages that came later.
  function completed(ship) {
    const defaults = defaultManeuvering();
    const emptyValues = Object.fromEntries(NavalWeb.shipFields.all.map(({ key }) => [key, null]));
    return {
      methodId: methods[0].id,
      modelId: models[0].id,
      hullSource: "own_values",
      ...ship,
      values: { ...emptyValues, ...ship.values },
      propellerSource: ship.propellerSource ?? (hasOwnPropeller(ship) ? "own_values" : "propulsion_page"),
      pageValues: Object.fromEntries(PAGES_WITH_COMMON_VALUES.map((pageId) =>
        [pageId, ship.pageValues?.[pageId] ?? noPageValues()])),
      methodInputs: Object.fromEntries(methods.map((method) =>
        [method.id, { ...inputsForOtherShip(method), ...ship.methodInputs?.[method.id] }])),
      propulsion: completedPropulsion(ship),
      maneuvering: {
        ...defaults, ...ship.maneuvering,
        coefficients: { ...defaults.coefficients, ...ship.maneuvering?.coefficients },
      },
      ...Object.fromEntries(Object.entries(describedPages).map(([pageId, { page }]) =>
        [pageId, completedPage(page, ship[pageId])])),
    };
  }

  // A published ship with its propeller, or a ship that was kept before there was a choice
  const hasOwnPropeller = (ship) => [ship.values, ship.pageValues?.maneuvering?.values]
    .some((values) => values?.propeller_diameter_m);

  const noPageValues = () => ({ isOn: false, values: {}, water: null, propellerSource: null });
  const seawater = { choice: "seawater", densityKgPerM3: null, kinematicViscosityM2PerS: null };

  // ------------------------------------------------------------------- the examples

  function valuesAndWater(exampleShipValues) {
    const {
      water_density_kg_per_m3: densityKgPerM3,
      water_kinematic_viscosity_m2_per_s: kinematicViscosityM2PerS, ...values
    } = exampleShipValues;
    return { values, water: { choice: "own_values", densityKgPerM3, kinematicViscosityM2PerS } };
  }

  const shipFromMethod = (method) => ({
    methodId: method.id, ...valuesAndWater(method.exampleShipValues),
    methodInputs: { [method.id]: { ...method.exampleInputs } },
    ...(method.id === "holtrop_mennen" ? { propulsion: structuredClone(propulsion.holtropMennenExampleInputs) } : {}),
  });

  const shipForPropulsion = () => ({
    methodId: "holtrop_mennen", ...valuesAndWater(propulsion.example.shipValues),
    methodInputs: { holtrop_mennen: { ...propulsion.example.holtropMennenInputs } },
    propulsion: structuredClone(propulsion.example.inputs),
  });

  const shipFromModel = (model) => ({
    modelId: model.id, values: { ...model.exampleShipValues }, water: { ...seawater },
    maneuvering: { maneuver: model.exampleManeuver },
  });

  // An example of the core without a water has seawater.
  const shipOfPage = ({ shipValues, inputs }) => {
    const { values, water } = valuesAndWater(shipValues);
    return structuredClone({ values, water: water.densityKgPerM3 === undefined ? seawater : water, ...inputs });
  };

  const examples = [
    ...methods.map((method) =>
      ({ id: `example_${method.id}`, name: `${method.name} example`, make: () => shipFromMethod(method) })),
    { id: "example_propulsion", name: "Propulsion example", make: shipForPropulsion },
    ...models.filter((model) => model.exampleShipValues).map((model) =>
      ({ id: `example_${model.id}`, name: `${model.name.split(",")[0]} example`, make: () => shipFromModel(model) })),
    ...Object.values(describedPages).flatMap((page) => page.examples ?? []).map((example) =>
      ({ id: `example_${example.id}`, name: example.name, make: () => shipOfPage(example) })),
  ];

  const newShip = (id, name, isExample, example) => completed({ id, name, isExample, ...example.make() });
  // Of a method, a model, "propulsion" or a described page. The Nomoto models share the example of one of them.
  function exampleOf(id) {
    const model = models.find((each) => each.id === id);
    const source = model && !model.exampleShipValues
      ? models.find((each) => each.group === model.group && each.exampleShipValues) : { id };
    return examples.find((each) => each.id === `example_${source.id}`);
  }
  const exampleShip = (example) => newShip(example.id, example.name, true, example);

  // ------------------------------------------------------------- reading and keeping

  function savedState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      const isUsable = Array.isArray(saved?.ships)
        && saved.ships.every((ship) => ship.id && ship.values && ship.water);
      return isUsable ? { ...saved, ships: saved.ships.map(completed) } : null;
    } catch {
      return null;  // nothing saved, or the browser does not allow it
    }
  }

  const saved = isKept ? savedState() : null;
  const ships = saved?.ships ?? [];
  // The examples in their usual order, then the ships of the user.
  const known = new Map(ships.map((ship) => [ship.id, ship]));
  ships.splice(0, ships.length,
    ...examples.map((example) => known.get(example.id) ?? exampleShip(example)),
    ...ships.filter((ship) => !examples.some((example) => example.id === ship.id)));
  let currentId = known.has(saved?.currentId) ? saved.currentId : ships[0].id;
  let pageId = saved?.pageId ?? null;

  function save() {
    if (!isKept) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ currentId, pageId, ships }));
    } catch {
      // Without storage the page works, but the ships are gone after closing it.
    }
  }

  const current = () => ships.find((ship) => ship.id === currentId);
  const isSameWater = (a, b) => a.choice === b.choice && (a.choice !== "own_values"
    || (a.densityKgPerM3 === b.densityKgPerM3 && a.kinematicViscosityM2PerS === b.kinematicViscosityM2PerS));

  // ------------------------------------------------- the hull that Common takes from its offsets

  const linkedHulls = new WeakMap();  // ship -> { inputs (as text), linked }: calculated again after a change

  function linkedHull(ship = current()) {
    if (ship.hullSource !== "hydrostatics_page") return { shipValues: {}, failure: "" };
    const { draught_forward_m: forwardM, draught_aft_m: aftM } = ship.values;
    const inputs = JSON.stringify([forwardM, aftM, ship.hydrostatics.choices, ship.hydrostatics.offsets]);
    if (linkedHulls.get(ship)?.inputs !== inputs) {
      linkedHulls.set(ship, { inputs, linked: calculateLinkedHull(ship.values, ship.hydrostatics) });
    }
    return linkedHulls.get(ship).linked;
  }

  // { values, water, propellerSource } of Common
  function commonInUse(ship = current()) {
    const { values, water, propellerSource } = ship;
    if (ship.hullSource !== "hydrostatics_page") return { values, water, propellerSource };
    const { shipValues } = linkedHull(ship);
    const linkedValues = Object.fromEntries(NavalWeb.shipFields.linkedHullKeys.map((key) => [key, shipValues[key] ?? null]));
    return { values: { ...values, ...linkedValues }, water, propellerSource };
  }

  return {
    ships,
    current,
    linkedHull,
    commonInUse,
    setHullSource(source) {
      current().hullSource = source;
      save();
    },
    lastPageId: () => pageId,
    keepPageId(id) {
      pageId = id;
      save();
    },
    select(id) {
      currentId = id;
      save();
    },
    change(change) {
      change(current());
      save();
    },

    // ------------------------------------------------ Common, and what a page has instead

    // { values, water, propellerSource } that a page calculates with
    valuesUsedBy(id, ship = current()) {
      const { values, water, propellerSource } = commonInUse(ship);
      const own = ship.pageValues[id];
      if (!own.isOn) return { values, water, propellerSource };
      return {
        values: { ...values, ...own.values },
        water: own.water ?? water,
        propellerSource: own.propellerSource ?? propellerSource,
      };
    },
    // A change in Common is applied on every page, also where a page had its own value.
    setCommonValue(key, value) {
      current().values[key] = value;
      for (const own of Object.values(current().pageValues)) delete own.values[key];
      save();
    },
    setCommonWater(water) {
      current().water = water;
      for (const own of Object.values(current().pageValues)) own.water = null;
      save();
    },
    setCommonPropellerSource(source) {
      current().propellerSource = source;
      for (const own of Object.values(current().pageValues)) own.propellerSource = null;
      save();
    },
    // A change on a page stays on that page. Typing the Common value again removes it.
    setPageValue(id, key, value) {
      const own = current().pageValues[id];
      if (value === commonInUse().values[key]) delete own.values[key];
      else own.values[key] = value;
      save();
    },
    setPageWater(id, water) {
      current().pageValues[id].water = isSameWater(water, current().water) ? null : water;
      save();
    },
    setPagePropellerSource(id, source) {
      current().pageValues[id].propellerSource = source === current().propellerSource ? null : source;
      save();
    },
    setEditHere(id, isOn) {
      current().pageValues[id].isOn = isOn;
      save();
    },
    goBackToCommon(id) {
      current().pageValues[id] = noPageValues();
      save();
    },

    // --------------------------------------------------------------------- the list

    exampleOf: (exampleId) => ships.find((ship) => ship.id === exampleOf(exampleId).id),
    // As in the desktop program: a new ship starts from a published example.
    addNewShip(exampleId) {
      let number = 1;
      while (ships.some((ship) => ship.id === `ship_${number}`)) number += 1;
      const ship = newShip(`ship_${number}`, `New ship ${number}`, false, exampleOf(exampleId));
      if (models.some((model) => model.id === exampleId)) ship.modelId = exampleId;
      ships.push(ship);
      currentId = ship.id;
      save();
    },
    resetCurrentExample() {
      ships[ships.indexOf(current())] = exampleShip(examples.find((each) => each.id === currentId));
      save();
    },
    deleteCurrent() {
      ships.splice(ships.indexOf(current()), 1);
      currentId = ships[0].id;
      save();
    },
    // Only for a store that is not kept: a copy of this ship takes the place of all ships.
    openCopy(ship) {
      ships.splice(0, ships.length, structuredClone(ship));
      currentId = ship.id;
    },
  };
};
