"use strict";
// Starts the calculation core, makes the pages, and shows one of them. The address of the page has
// its name at the end, for example #maneuvering, so a link or a bookmark can lead to it.
globalThis.NavalWeb ??= {};

NavalWeb.startApp = (core) => {
  const { element, button, setChoices, byId } = NavalWeb.html;
  const FIRST_PAGE = "resistance";  // as in the desktop program
  const USUAL_PHONE_VIEWS = { inputs: "Inputs", graph: "Graph", output: "Results" };

  const loading = core.loadingConditionsDefinitions();
  const describedPages = {
    hydrostatics: core.hydrostaticsDefinitions(), loading_conditions: loading, stability: core.stabilityDefinitions(),
    shaft: core.shaftDefinitions(), rudder: core.rudderDefinitions(), seakeeping: core.seakeepingDefinitions(),
  };
  // The SL-7 has three ships: with the drafts of the published hydrostatic values, with the displacement and KG
  // of the published righting levers, and with a speed and a sea that are not from a publication.
  const { hydrostatics, stability, rudder, seakeeping } = describedPages;
  const sl7Loading = { ...loading.page.defaultInputs, conditions: loading.exampleConditions };
  hydrostatics.examples = [{ id: "hydrostatics", name: "SL-7 example", shipValues: hydrostatics.example.shipValues,
    inputs: { hydrostatics: hydrostatics.example.inputs, loading_conditions: sl7Loading } }];
  stability.examples = [{ id: "stability", name: "SL-7 stability example", shipValues: stability.example.shipValues,
    inputs: { ...stability.example.inputs, loading_conditions: sl7Loading } }];
  rudder.examples = [{ id: "rudder", name: "Rudder example", shipValues: rudder.example.shipValues, inputs: { rudder: rudder.example.inputs } }];
  seakeeping.examples = [{ id: "seakeeping", name: "SL-7 seakeeping example", ...seakeeping.example }];
  const createStore = (settings) => NavalWeb.createShipStore(core.resistanceMethods(), core.maneuveringModels(),
    core.defaultManeuvers(), core.propulsionDefinitions(), describedPages,
    (shipValues, inputs) => core.linkedHull({ shipValues, inputs }), settings);
  const store = createStore({ isKept: true });
  const propulsionLink = NavalWeb.createPropulsionLink(core, store);
  const pages = [];
  let shownPage = null;

  function showShipNames() {
    setChoices(byId("ship"), store.ships.map((ship) => ({ id: ship.id, text: NavalWeb.shipFields.shownName(ship) })),
      store.current().id);
  }

  // What the pages can ask for.
  const app = {
    pages,
    propulsionLink,
    showShipNames,
    // Another ship, a new one, or one less
    changeShips(change) {
      change();
      showShipNames();
      shownPage.show();
    },
    // As in the desktop program: the new ship is the example of what the page shows, and its values
    // are ready to be changed on the Common page.
    addNewShip() {
      store.addNewShip(shownPage.exampleForNewShip?.() ?? store.current().methodId);
      showShipNames();
      if (shownPage.id === "common") shownPage.show();
      else location.hash = "common";
    },
    // For a page without a result: the way to a ship that has all values for it
    exampleButtons(exampleId) {
      const example = store.exampleOf(exampleId);
      return example === store.current() ? []
        : [button(`Open the ${example.name}`, () => app.changeShips(() => store.select(example.id)))];
    },
    // The result under a phone's thumb stays visible while a value is changed.
    showPhoneSummary(parts, isError = false) {
      byId("phone-summary").classList.toggle("is-error", isError);
      byId("phone-summary").replaceChildren(...parts);
    },
    createHiddenPages,
  };

  const createValuePages = (ofStore, ofApp) => [
    NavalWeb.createCommonPage, NavalWeb.createHydrostaticsPage, NavalWeb.createLoadingConditionsPage,
    NavalWeb.createStabilityPage, NavalWeb.createResistancePage, NavalWeb.createPropulsionPage, NavalWeb.createShaftPage,
    NavalWeb.createManeuveringPage, NavalWeb.createRudderPage, NavalWeb.createSeakeepingPage,
  ].map((createPage) => createPage(core, ofStore, ofApp));

  // A second set of the pages for one ship, with which calculation_reader.js makes the content of a file. It is not
  // a part of the document, so nobody sees it.
  function createHiddenPages() {
    const hiddenStore = createStore({ isKept: false });
    const hiddenApp = {
      pages: [], propulsionLink: NavalWeb.createPropulsionLink(core, hiddenStore), isForFiles: true,
      showShipNames() {}, changeShips() {}, addNewShip() {}, exampleButtons: () => [], showPhoneSummary() {},
    };
    hiddenApp.pages.push(...createValuePages(hiddenStore, hiddenApp));
    return { store: hiddenStore, pages: hiddenApp.pages, propulsionLink: hiddenApp.propulsionLink };
  }

  pages.push(...createValuePages(store, app), NavalWeb.createOutputPage(core, store, app));

  function showPage(id) {
    shownPage?.hide?.();
    shownPage = pages.find((page) => page.id === id) ?? pages.find((page) => page.id === FIRST_PAGE);
    for (const page of pages) page.main.hidden = page !== shownPage;
    document.body.dataset.page = shownPage.id;
    document.title = `NavalSuite - ${shownPage.title}`;
    for (const link of byId("page-links").children) {
      if (link.hash === `#${shownPage.id}`) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    byId("page-choice").value = shownPage.id;
    showPhoneViews(shownPage.phoneViews ?? USUAL_PHONE_VIEWS);
    store.keepPageId(shownPage.id);
    window.scrollTo(0, 0);
    shownPage.show();
  }

  // names: { <view>: the text of its button }, "graph" is always one of them
  function showPhoneViews(names) {
    for (const button of document.querySelectorAll("[data-shows]")) {
      const name = names[button.dataset.shows];
      button.hidden = name === undefined;
      button.textContent = name ?? "";
    }
    if (!names[document.body.dataset.view]) showPhoneView("graph");
  }

  function showPhoneView(name) {
    document.body.dataset.view = name;
    for (const button of document.querySelectorAll("[data-shows]")) {
      button.setAttribute("aria-current", String(button.dataset.shows === name));
    }
  }

  byId("pages").append(...pages.map((page) => page.main));
  byId("page-links").replaceChildren(...pages.map((page) => element("a", { href: `#${page.id}` }, page.title)));
  setChoices(byId("page-choice"), pages.map(({ id, title }) => ({ id, text: title })), "");
  byId("page-choice").addEventListener("change", (event) => { location.hash = event.target.value; });
  byId("ship").addEventListener("change", (event) => app.changeShips(() => store.select(event.target.value)));
  byId("new-ship").addEventListener("click", app.addNewShip);
  for (const button of document.querySelectorAll("[data-shows]")) {
    button.addEventListener("click", () => {
      showPhoneView(button.dataset.shows);
      window.scrollTo(0, 0);
    });
  }
  window.addEventListener("hashchange", () => showPage(location.hash.slice(1)));

  showPhoneView("graph");
  showShipNames();
  showPage(location.hash.slice(1) || store.lastPageId());
};

(async () => {
  const message = document.getElementById("start-message");
  document.body.classList.add("is-loading");
  try {
    const core = await createNavalCore();
    document.body.classList.remove("is-loading");
    NavalWeb.startApp(core);
    message.remove();
  } catch (error) {
    console.error(error);
    message.classList.add("is-error");
    message.textContent = "The page could not start. Use a current version of Chrome, Edge, Firefox or Safari.";
  }
})();
