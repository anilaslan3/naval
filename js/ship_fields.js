"use strict";
// The Common values of a ship: their boxes, and the speeds of the table and the graph.
globalThis.NavalWeb ??= {};

NavalWeb.shipFields = (() => {
  const LARGEST_NUMBER_OF_SPEEDS = 200;
  const WANTED_CURVE_POINTS = 60;

  // The keys are the names in the core (include/common/ship_data.hpp). The boxes of each group are
  // in this order on the Common page and on the pages that use the group.
  const speed = [
    { key: "ship_speed_knots", label: "Speed", unit: "kn" },
    { key: "lowest_speed_knots", label: "Speed range", unit: "kn" },  // one row with two boxes
    { key: "highest_speed_knots", label: "Speed range", unit: "kn" },
    { key: "speed_step_knots", label: "Speed step", unit: "kn" },
  ];
  const mainDimensions = [
    { key: "waterline_length_m", label: "Waterline length", unit: "m" },
    { key: "length_between_perpendiculars_m", label: "Length between perpendiculars", unit: "m" },
    { key: "moulded_breadth_m", label: "Breadth", unit: "m" },
    { key: "draught_forward_m", label: "Draft forward", unit: "m" },
    { key: "draught_aft_m", label: "Draft aft", unit: "m" },
    { key: "displacement_volume_m3", label: "Displacement volume", unit: "m³" },
  ];
  const centreOfGravityHeight = [
    { key: "vertical_centre_of_gravity_m", label: "KG above base", unit: "m" },
  ];
  const centreOfGravity = [
    { key: "centre_of_gravity_from_midship_m", label: "LCG forward of midship", unit: "m", mayBeNegative: true },
  ];
  const rudder = [
    { key: "rudder_area_m2", label: "Rudder area", unit: "m²" },
    { key: "rudder_area_with_horn_m2", label: "Rudder area with horn", unit: "m²" },
    { key: "rudder_height_m", label: "Rudder height", unit: "m" },
    { key: "rudder_rate_deg_per_s", label: "Rudder rate", unit: "°/s" },
  ];
  const propeller = [
    { key: "propeller_diameter_m", label: "Propeller diameter", unit: "m" },
    { key: "propeller_rotation_rate_rpm", label: "Propeller speed", unit: "rpm" },
  ];
  const all = [...speed, ...mainDimensions, ...centreOfGravityHeight, ...centreOfGravity, ...rudder, ...propeller];
  const fieldOf = (key) => all.find((field) => field.key === key);

  const waterChoices = [
    { id: "seawater", text: "Sea, 15 °C" },
    { id: "fresh_water", text: "Fresh, 15 °C" },
    { id: "own_values", text: "Own values" },
  ];

  // Common can take these from the offsets of the Hydrostatics page.
  const linkedHullKeys = ["waterline_length_m", "moulded_breadth_m", "displacement_volume_m3"];
  const hullSources = [
    { id: "own_values", text: "Own values" },
    { id: "hydrostatics_page", text: "Hydrostatics page" },
  ];
  // Where the diameter and the speed of the propeller come from
  const propellerSources = [
    { id: "propulsion_page", text: "Propulsion page" },
    { id: "own_values", text: "Own values" },
  ];

  // The core has one name for the density and the viscosity.
  const labelOf = (key) => (key === "water" ? "Water density or viscosity" : fieldOf(key)?.label);

  // The small addition keeps the last speed when the division gives 9.9999999.
  const numberOfSteps = (lowest, highest, step) =>
    Math.floor(Math.min((highest - lowest) / step, 1e6) + 1e-9);

  // Problems of the speed range and the step, by field key. Empty when there are none.
  function speedRangeProblems(values) {
    const { lowest_speed_knots: lowest, highest_speed_knots: highest, speed_step_knots: step } = values;
    const problems = {};
    if (!(lowest > 0) || !(highest > lowest)) {
      problems.lowest_speed_knots = "Enter two rising speeds above 0";
    }
    if (!(step > 0)) {
      problems.speed_step_knots = "Enter a number above 0";
    } else if (!problems.lowest_speed_knots
        && numberOfSteps(lowest, highest, step) >= LARGEST_NUMBER_OF_SPEEDS) {
      problems.speed_step_knots = `More than ${LARGEST_NUMBER_OF_SPEEDS} speeds, enter a larger step`;
    }
    return problems;
  }

  // The speeds of the table, from the lowest speed in steps.
  function tableSpeeds(values) {
    if (Object.keys(speedRangeProblems(values)).length > 0) return [];
    const lowest = values.lowest_speed_knots;
    const step = values.speed_step_knots;
    const count = numberOfSteps(lowest, values.highest_speed_knots, step) + 1;
    return Array.from({ length: count }, (_, i) => lowest + i * step);
  }

  // The table speeds, with enough speeds between them for a smooth curve.
  function curveSpeeds(values) {
    const table = tableSpeeds(values);
    if (table.length === 0) return [];
    const parts = Math.ceil(WANTED_CURVE_POINTS / Math.max(table.length - 1, 1));
    const speeds = [];
    for (let i = 0; i + 1 < table.length; i += 1) {
      for (let part = 0; part < parts; part += 1) {
        speeds.push(table[i] + (table[i + 1] - table[i]) * part / parts);
      }
    }
    speeds.push(table.at(-1));
    // The step may not end exactly at the highest speed.
    if (values.highest_speed_knots > table.at(-1) + 1e-6) speeds.push(values.highest_speed_knots);
    return speeds;
  }

  const shownName = ({ name }) => name || "Ship without a name";

  return {
    speed, mainDimensions, centreOfGravityHeight, centreOfGravity, rudder, propeller, all, fieldOf, waterChoices, labelOf,
    linkedHullKeys, hullSources, propellerSources,
    speedRangeProblems, tableSpeeds, curveSpeeds, shownName,
  };
})();
