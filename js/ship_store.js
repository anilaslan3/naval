"use strict";
// The ships and their values. They are kept in this browser only and are never sent anywhere.
//
// A ship: { id, name, isExample,
//   values, water                 Common, used by every page
//   pageValues: { <page id>: { isOn, values, water } }   what a page has instead of Common
//   methodId, methodInputs        Resistance: the shown method, and the inputs of every method
//   modelId, maneuvering }        Maneuvering: the shown model, and the inputs of every model
globalThis.NavalWeb ??= {};

NavalWeb.createShipStore = (methods, models, defaultManeuvers) => {
  const STORAGE_KEY = "navalsuite.web.ships.1";
  const PAGES_WITH_COMMON_VALUES = ["resistance", "maneuvering"];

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

  // Everything that a ship needs. The values of `ship` stay. A ship that an older version of this
  // page has kept has no rudder, no propeller and no maneuvering inputs yet.
  function completed(ship) {
    const defaults = defaultManeuvering();
    const emptyValues = Object.fromEntries(NavalWeb.shipFields.all.map(({ key }) => [key, null]));
    return {
      methodId: methods[0].id,
      modelId: models[0].id,
      ...ship,
      values: { ...emptyValues, ...ship.values },
      pageValues: Object.fromEntries(PAGES_WITH_COMMON_VALUES.map((pageId) =>
        [pageId, ship.pageValues?.[pageId] ?? noPageValues()])),
      methodInputs: Object.fromEntries(methods.map((method) =>
        [method.id, { ...inputsForOtherShip(method), ...ship.methodInputs?.[method.id] }])),
      maneuvering: {
        ...defaults, ...ship.maneuvering,
        coefficients: { ...defaults.coefficients, ...ship.maneuvering?.coefficients },
      },
    };
  }

  const noPageValues = () => ({ isOn: false, values: {}, water: null });
  const seawater = { choice: "seawater", densityKgPerM3: null, kinematicViscosityM2PerS: null };

  // ------------------------------------------------------------------- the examples

  function shipFromMethod(method) {
    const {
      water_density_kg_per_m3: densityKgPerM3,
      water_kinematic_viscosity_m2_per_s: kinematicViscosityM2PerS, ...values
    } = method.exampleShipValues;
    return {
      methodId: method.id, values,
      water: { choice: "own_values", densityKgPerM3, kinematicViscosityM2PerS },
      methodInputs: { [method.id]: { ...method.exampleInputs } },
    };
  }

  const shipFromModel = (model) => ({
    modelId: model.id, values: { ...model.exampleShipValues }, water: { ...seawater },
    maneuvering: { maneuver: model.exampleManeuver },
  });

  const examples = [
    ...methods.map((method) =>
      ({ id: `example_${method.id}`, name: `${method.name} example`, make: () => shipFromMethod(method) })),
    ...models.filter((model) => model.exampleShipValues).map((model) =>
      ({ id: `example_${model.id}`, name: `${model.name.split(",")[0]} example`, make: () => shipFromModel(model) })),
  ];

  const newShip = (id, name, isExample, example) => completed({ id, name, isExample, ...example.make() });
  // The Nomoto models share the example of one of them.
  function exampleOf(methodOrModelId) {
    const model = models.find((each) => each.id === methodOrModelId);
    const source = model && !model.exampleShipValues
      ? models.find((each) => each.group === model.group && each.exampleShipValues) : { id: methodOrModelId };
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

  const saved = savedState();
  const ships = saved?.ships ?? [];
  // The examples in their usual order, then the ships of the user.
  const known = new Map(ships.map((ship) => [ship.id, ship]));
  ships.splice(0, ships.length,
    ...examples.map((example) => known.get(example.id) ?? exampleShip(example)),
    ...ships.filter((ship) => !examples.some((example) => example.id === ship.id)));
  let currentId = known.has(saved?.currentId) ? saved.currentId : ships[0].id;
  let pageId = saved?.pageId ?? null;

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ currentId, pageId, ships }));
    } catch {
      // Without storage the page works, but the ships are gone after closing it.
    }
  }

  const current = () => ships.find((ship) => ship.id === currentId);
  const isSameWater = (a, b) => a.choice === b.choice && (a.choice !== "own_values"
    || (a.densityKgPerM3 === b.densityKgPerM3 && a.kinematicViscosityM2PerS === b.kinematicViscosityM2PerS));

  return {
    ships,
    current,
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

    // { values, water } that a page calculates with
    valuesUsedBy(id, ship = current()) {
      const own = ship.pageValues[id];
      return own.isOn
        ? { values: { ...ship.values, ...own.values }, water: own.water ?? ship.water }
        : { values: ship.values, water: ship.water };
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
    // A change on a page stays on that page. Typing the Common value again removes it.
    setPageValue(id, key, value) {
      const own = current().pageValues[id];
      if (value === current().values[key]) delete own.values[key];
      else own.values[key] = value;
      save();
    },
    setPageWater(id, water) {
      current().pageValues[id].water = isSameWater(water, current().water) ? null : water;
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

    exampleOf: (methodOrModelId) => ships.find((ship) => ship.id === exampleOf(methodOrModelId).id),
    // As in the desktop program: a new ship starts from the published example of a method or model.
    addNewShip(methodOrModelId) {
      let number = 1;
      while (ships.some((ship) => ship.id === `ship_${number}`)) number += 1;
      const ship = newShip(`ship_${number}`, `New ship ${number}`, false, exampleOf(methodOrModelId));
      if (models.some((model) => model.id === methodOrModelId)) ship.modelId = methodOrModelId;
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
  };
};
