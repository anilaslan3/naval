"use strict";
// The Common page: the values of the ship that every page uses.
globalThis.NavalWeb ??= {};

NavalWeb.createCommonPage = (core, store, app) => {
  const { element, button } = NavalWeb.html;
  const { commonFields } = NavalWeb;
  const { propulsionLink } = app;
  const CALCULATION_DELAY_MS = 400;  // after the last typed character
  const form = NavalWeb.createFieldRows("common");
  const sections = element("div", { class: "sections" });
  const main = element("main", { class: "page common-page", id: "common-page", hidden: true },
    element("h2", { class: "page-title" }, "Common"),
    element("p", { class: "muted" },
      "A change here is applied on every page. A change made on another page stays on that page."),
    sections);

  const section = (title, ...content) =>
    element("section", { class: "section" }, element("h2", {}, title), ...content);

  // Asks on the page itself, because a page inside another page may not open a dialog box.
  function deleteButtons() {
    const area = element("div", { class: "ship-actions" });
    const show = (...buttons) => {
      area.replaceChildren(...buttons);
      buttons.at(-1).focus();
    };
    const first = button("Delete this ship", () =>
      show(button("Delete, cannot be undone", () => app.changeShips(store.deleteCurrent)), keep));
    const keep = button("Keep it", () => show(first));
    area.append(first);
    return area;
  }

  function shipSection(ship) {
    const name = element("input", {
      type: "text", class: "is-name", value: ship.name, autocomplete: "off",
      oninput: (event) => {
        store.change((each) => { each.name = event.target.value; });
        app.showShipNames();
      },
    });
    return section("Ship",
      form.row("ship_name", "Ship name", "", name, { kind: "is-wide" }),
      element("div", { class: "ship-actions" },
        button("New ship", app.addNewShip),
        ship.isExample
          ? button("Reset to the published example", () => app.changeShips(store.resetCurrentExample))
          : deleteButtons()));
  }

  function showMessages() {
    const inUse = store.commonInUse();
    const { hullSource } = store.current();
    const { failure } = store.linkedHull();
    const linked = propulsionLink.resultOf(store.current());
    commonFields.showLinkedPropeller(form, inUse, linked);
    form.showMessages([...commonFields.speedMessages(inUse.values), ...commonFields.propellerNotes(inUse, linked),
      ...(hullSource === "hydrostatics_page" && failure ? [{ key: "hull_source", kind: "error", text: failure }] : []),
      ...commonFields.commonPageMessages(store, app.pages)]);
  }

  // The propeller of the Propulsion page depends on many of the values here.
  let timer = 0;
  function calculatePropellerSoon() {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (main.hidden || store.current().propellerSource !== commonFields.PROPULSION_PAGE) return;
      const linked = await propulsionLink.calculate(store.current());
      if (linked && !main.hidden) showMessages();
    }, CALCULATION_DELAY_MS);
  }

  function show() {
    const ship = store.current();
    form.rebuild(sections, () => [
      shipSection(ship),
      ...commonFields.groups(form, store.commonInUse(), propulsionLink.resultOf(ship), {
        waterAt15DegC: core.waterAt15DegC,
        currentWater: () => store.current().water,
        setValue(key, value) {
          store.setCommonValue(key, value);
          // Another draft gives other values from the offsets.
          if (ship.hullSource === "hydrostatics_page" && key.startsWith("draught_")) show();
          else showMessages();
          calculatePropellerSoon();
        },
        setWater(water) {
          const before = store.current().water.choice;
          store.setCommonWater(water);
          if (water.choice === before) showMessages();
          else show();
          calculatePropellerSoon();
        },
        setPropellerSource(id) {
          store.setCommonPropellerSource(id);
          show();
        },
      }, {
        isEditable: true, groupIds: ["speed", "all_dimensions", "water", "rudder", "propeller"],
        hull: {
          source: ship.hullSource,
          choose(source) {
            store.setHullSource(source);
            show();
          },
        },
      })
        .map(({ title, rows }) => section(title, ...rows)),
    ]);
    showMessages();
    calculatePropellerSoon();
  }

  return {
    id: "common", title: "Common", main, show,
    valueSections: () => [...sections.children].slice(1),  // for a file: without the section with the ship's name
  };
};
