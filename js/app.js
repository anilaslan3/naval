"use strict";
// Starts the calculation core, makes the pages, and shows one of them. The address of the page has
// its name at the end, for example #maneuvering, so a link or a bookmark can lead to it.
globalThis.NavalWeb ??= {};

NavalWeb.startApp = (core) => {
  const { element, button, setChoices, byId } = NavalWeb.html;
  const FIRST_PAGE = "resistance";  // as in the desktop program

  const store = NavalWeb.createShipStore(core.resistanceMethods(), core.maneuveringModels(), core.defaultManeuvers());
  const pages = [];
  let shownPage = null;

  function showShipNames() {
    setChoices(byId("ship"), store.ships.map(({ id, name }) => ({ id, text: name || "Ship without a name" })),
      store.current().id);
  }

  // What the pages can ask for.
  const app = {
    pages,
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
    exampleButtons(methodOrModelId) {
      const example = store.exampleOf(methodOrModelId);
      return example === store.current() ? []
        : [button(`Open the ${example.name}`, () => app.changeShips(() => store.select(example.id)))];
    },
    // The result under a phone's thumb stays visible while a value is changed.
    showPhoneSummary(parts, isError = false) {
      byId("phone-summary").classList.toggle("is-error", isError);
      byId("phone-summary").replaceChildren(...parts);
    },
  };

  pages.push(NavalWeb.createCommonPage(core, store, app), NavalWeb.createResistancePage(core, store, app),
    NavalWeb.createManeuveringPage(core, store, app));

  function showPage(id) {
    shownPage = pages.find((page) => page.id === id) ?? pages.find((page) => page.id === FIRST_PAGE);
    for (const page of pages) page.main.hidden = page !== shownPage;
    document.body.dataset.page = shownPage.id;
    document.title = `NavalSuite - ${shownPage.title}`;
    for (const link of byId("page-links").children) {
      if (link.hash === `#${shownPage.id}`) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    byId("page-choice").value = shownPage.id;
    store.keepPageId(shownPage.id);
    window.scrollTo(0, 0);
    shownPage.show();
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
