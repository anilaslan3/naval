"use strict";
// The ships and their values. They are kept in this browser only and are never sent anywhere.
globalThis.NavalWeb ??= {};

NavalWeb.createShipStore = (methods) => {
  const STORAGE_KEY = "navalsuite.web.ships.1";

  // An optional value of the example stays empty for a method that the example does not belong to,
  // so it cannot take the place of the ship's own data unnoticed.
  function inputsForOtherShip(method) {
    const inputs = { ...method.exampleInputs };
    for (const field of method.fields) {
      if (field.mayBeEmpty) inputs[field.key] = null;
    }
    return inputs;
  }

  function shipFromExample(id, name, exampleMethod, isExample) {
    const values = { ...exampleMethod.exampleShipValues };
    const water = {
      choice: "own_values",
      densityKgPerM3: values.water_density_kg_per_m3,
      kinematicViscosityM2PerS: values.water_kinematic_viscosity_m2_per_s,
    };
    delete values.water_density_kg_per_m3;
    delete values.water_kinematic_viscosity_m2_per_s;
    const methodInputs = {};
    for (const method of methods) {
      methodInputs[method.id] =
        method === exampleMethod ? { ...method.exampleInputs } : inputsForOtherShip(method);
    }
    return { id, name, isExample, methodId: exampleMethod.id, values, water, methodInputs };
  }

  const exampleShip = (method) =>
    shipFromExample(`example_${method.id}`, `${method.name} example`, method, true);

  function savedState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      const isUsable = Array.isArray(saved?.ships) && saved.ships.every((ship) =>
        ship.id && ship.values && ship.water && methods.some((method) => method.id === ship.methodId)
        && methods.every((method) => ship.methodInputs?.[method.id]));
      return isUsable ? saved : null;
    } catch {
      return null;  // nothing saved, or the browser does not allow it
    }
  }

  const saved = savedState();
  const ships = saved?.ships ?? [];
  for (const method of methods) {
    if (!ships.some((ship) => ship.id === `example_${method.id}`)) ships.push(exampleShip(method));
  }
  let currentId = ships.some((ship) => ship.id === saved?.currentId) ? saved.currentId : ships[0].id;

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ currentId, ships }));
    } catch {
      // Without storage the page works, but the ships are gone after closing it.
    }
  }

  const current = () => ships.find((ship) => ship.id === currentId);

  return {
    ships,
    current,
    save,
    select(id) {
      currentId = id;
      save();
    },
    // As in the desktop program: a new ship starts from the published example of the method.
    addNewShip(method) {
      let number = 1;
      while (ships.some((ship) => ship.id === `ship_${number}`)) number += 1;
      ships.push(shipFromExample(`ship_${number}`, `New ship ${number}`, method, false));
      currentId = `ship_${number}`;
      save();
    },
    resetCurrentExample() {
      const index = ships.findIndex((ship) => ship.id === currentId);
      ships[index] = exampleShip(methods.find((method) => `example_${method.id}` === currentId));
      save();
    },
    deleteCurrent() {
      ships.splice(ships.findIndex((ship) => ship.id === currentId), 1);
      currentId = ships[0].id;
      save();
    },
  };
};
