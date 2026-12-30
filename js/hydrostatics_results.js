"use strict";
// The results of the Hydrostatics page: displacement and KM at the mean draft, checks against Common,
// and all values.
globalThis.NavalWeb ??= {};

NavalWeb.createHydrostaticsResults = (quantities) => {
  const { element, box, nameValueRow, largeNumber, checkRow, warningBoxes } = NavalWeb.html;
  const { fixed, withUnit } = NavalWeb.numberText;
  const { draftText } = NavalWeb;
  const LARGEST_DIFFERENCE_PERCENT = 1;

  const heading = (text) => element("h2", {}, text);
  const rows = (values, keys) => keys.map((key) => nameValueRow(quantities.of(key).name, quantities.textWithUnit(key, values[key])));

  const mainValues = (values) => [
    ...["displacement_mass_t", "transverse_metacentre_above_baseline_m"].flatMap((key) =>
      largeNumber(quantities.numberText(key, values[key]), quantities.of(key).unit, quantities.of(key).name)),
    element("p", { class: "muted" }, `At ${draftText(values.draught_m)} m draft, even keel`),
  ];

  // ------------------------------------------------------------------------ checks

  function comparison(common, commonKey, key, values) {
    const { name, unit, decimals } = quantities.of(key);
    // Displacement is compared as a volume, because that is what Common has.
    const shownName = `${commonKey === "displacement_volume_m3" ? "Displacement" : name} ${quantities.textWithUnit(key, values[key])}`;
    const inCommon = common[commonKey];
    if (inCommon === null) return checkRow("information", shownName, "Common has no value");
    const percent = 100 * (values[key] - inCommon) / inCommon;
    const percentText = fixed(percent, 1);
    const sign = percent > 0 && percentText !== "0.0" ? "+" : "";
    return checkRow(Math.abs(percent) > LARGEST_DIFFERENCE_PERCENT ? "warning" : "ok", shownName,
      `Common has ${withUnit(fixed(inCommon, decimals), unit)} (${sign}${percentText} %)`);
  }

  // common: the values on the Common page. doesCommonFollow: it takes the hull from this page.
  function checks(values, { common, doesCommonFollow, hasSmoothSections }) {
    const found = [];
    if (values) {
      if (doesCommonFollow) {
        found.push(checkRow("ok", "Common follows this page", "Waterline length, breadth and displacement"));
      }
      found.push(comparison(common, "displacement_volume_m3", "displacement_volume_m3", values),
        comparison(common, "waterline_length_m", "waterline_length_m", values),
        comparison(common, "moulded_breadth_m", "waterline_breadth_m", values));
      if (!doesCommonFollow) {
        found.push(checkRow("information", "Common is not changed",
          "To use these values on the other pages, choose Source: Hydrostatics page in Common."));
      }
    }
    found.push(checkRow("information", "Coefficients use LPP and the breadth in Common",
      "The Resistance methods use their own, on the waterline length."));
    if (hasSmoothSections) {
      // From hull_geometry.md and hydrostatic_curves.md of the core.
      found.push(checkRow("information", "Smooth curves bend long inclined straight parts",
        "The usual case is a straight rise of floor with closely spaced points next to it. For the SL-7 the volume is about "
        + "0.09 % larger. Enter one more point on the straight part, close to its end, or choose Straight lines."));
    }
    found.push(checkRow("information", "MCT 1 cm uses BM, longitudinal", "In place of GM, longitudinal."));
    return found;
  }

  // ------------------------------------------------------------------------ values

  function realWaterline({ failure, bonjean, noBonjean }, { draught_aft_m: aftM, draught_forward_m: forwardM }) {
    if (failure || aftM === forwardM) return [];
    return [
      heading("At the real waterline"),
      nameValueRow("Draft, aft and forward", `${draftText(aftM)} and ${draftText(forwardM)} m`),
      ...(bonjean ? rows({
        displacement_volume_m3: bonjean.displacementVolumeM3, displacement_mass_t: bonjean.displacementMassT,
        lcb_from_aft_perpendicular_m: bonjean.lcbFromAftPerpendicularM, vertical_centre_of_buoyancy_m: bonjean.verticalCentreOfBuoyancyM,
      }, ["displacement_volume_m3", "displacement_mass_t", "lcb_from_aft_perpendicular_m", "vertical_centre_of_buoyancy_m"])
        : [box("error", `No result. ${noBonjean.text}`)]),
    ];
  }

  const allValues = (values) => [
    heading(`At ${draftText(values.draught_m)} m draft`),
    ...rows(values, ["displacement_volume_m3", "displacement_mass_t", "lcb_from_aft_perpendicular_m", "lcf_from_aft_perpendicular_m",
      "vertical_centre_of_buoyancy_m", "transverse_metacentric_radius_m", "transverse_metacentre_above_baseline_m",
      "longitudinal_metacentric_radius_m", "longitudinal_metacentre_above_baseline_m", "tonnes_per_cm_immersion",
      "moment_to_change_trim_t_m_per_cm", "waterplane_area_m2", "wetted_hull_area_m2"]),
    heading("Waterplane and sections"),
    ...rows(values, ["waterline_length_m", "waterline_breadth_m", "waterline_aft_end_m", "waterline_forward_end_m",
      "transverse_waterplane_inertia_m4", "longitudinal_waterplane_inertia_m4", "midship_section_area_m2", "immersed_transom_area_m2"]),
    heading("Form coefficients"),
    ...rows(values, ["block_coefficient", "prismatic_coefficient", "midship_section_coefficient", "waterplane_area_coefficient",
      "vertical_prismatic_coefficient"]),
  ];

  // lines: [{ ship, name, result }], the open ship first. used: { common, onThisPage } its values
  function show(container, lines, { common, onThisPage }) {
    const [{ ship, name, result }, ...compared] = lines;
    const { failure, hull, atMeanDraught, noCurves } = result;
    const isOffsetsProblem = failure?.fieldKeys.includes("offsets");
    const parts = [element("p", { class: "muted" }, `${name}, hydrostatics`)];
    if (atMeanDraught) parts.push(...mainValues(atMeanDraught));
    else if (hull || !isOffsetsProblem) parts.push(box("error", `No result. ${failure.text}`));
    else parts.push(box("warning", failure.text));
    parts.push(heading("Checks"),
      ...checks(atMeanDraught, {
        common, doesCommonFollow: ship.hullSource === "hydrostatics_page", hasSmoothSections: ship.hydrostatics.choices.section_curves === "smooth",
      }),
      ...warningBoxes([
        ...result.warnings.map(({ text }) => text),
        ...(atMeanDraught && noCurves ? [`No curves. ${noCurves.text}`] : []),
        ...compared.flatMap((line) => line.result.warnings.map(({ text }) => `${line.name}: ${text}`))]),
      ...realWaterline(result, onThisPage));
    if (atMeanDraught) parts.push(...allValues(atMeanDraught));
    container.replaceChildren(...parts);
  }

  return { show };
};
