"use strict";
// The list "Compare with". It opens over the graph, and the user ticks what is shown beside the open ship.
globalThis.NavalWeb ??= {};

// Every page can compare ships. A page with several methods gives them as `methods`. It compares either several
// methods for the open ship or several ships with one method, so its list has a switch: Methods | Ships.
//   methods: { title, plural, others() }    others() gives [{ id, name, colour }], without the chosen method
NavalWeb.createCompareList = (pageId, store, onChange, methods = null) => {
  const { element, button } = NavalWeb.html;
  const { shownName } = NavalWeb.shipFields;

  // What the switch can choose. Each remembers its own ticks.
  const kinds = {
    ...(methods && { methods: { ...methods, tickedIds: new Set() } }),
    ships: {
      title: "Ships", plural: "ships", tickedIds: new Set(),
      others: () => store.ships.filter((ship) => ship !== store.current()).map((ship) => ({ id: ship.id, name: shownName(ship), ship })),
    },
  };
  let kindId = Object.keys(kinds)[0];

  const switchButtons = Object.entries(kinds).map(([id, { title }]) =>
    button(title, () => chooseKind(id), { id: `${pageId}_compare_${id}` }));
  const chosenText = element("span", {});
  const summary = element("summary", {}, chosenText);
  const rows = element("div", {});
  const node = element("details", { class: "compare-list" }, summary, element("div", { class: "compare-items" },
    methods && element("div", { class: "two-part-switch", role: "group", "aria-label": "What to compare" }, ...switchButtons), rows));

  const tickedOf = (id) => (kindId === id ? kinds[id].others().filter((each) => kinds[id].tickedIds.has(each.id)) : []);

  function showSummary() {
    const ticked = tickedOf(kindId);
    chosenText.textContent = ["None", ticked[0]?.name][ticked.length] ?? `${ticked.length} ${kinds[kindId].plural}`;
  }

  function show() {
    showSummary();
    Object.keys(kinds).forEach((id, i) => switchButtons[i].setAttribute("aria-pressed", String(id === kindId)));
    const { others, plural, tickedIds } = kinds[kindId];
    const items = others();
    rows.replaceChildren(...items.map(({ id, name, colour }) => element("label", {},
      element("input", {
        type: "checkbox", id: `${pageId}_compare_${id}`, checked: tickedIds.has(id), onchange: () => toggle(id),
      }), name, colour && element("span", { class: "curve-mark", style: `--curve: ${colour}` }))),
    items.length === 0 ? element("p", {}, `There are no other ${plural}.`) : "");
  }

  function toggle(id) {
    const { tickedIds } = kinds[kindId];
    if (!tickedIds.delete(id)) tickedIds.add(id);
    showSummary();
    onChange();
  }

  function chooseKind(id) {
    kindId = id;
    show();
    onChange();
  }

  function clear() {
    kinds[kindId].tickedIds.clear();
    show();
  }

  // The open list lies over the graph, so a click elsewhere closes it.
  document.addEventListener("click", (event) => { if (!node.contains(event.target)) node.open = false; });
  node.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    node.open = false;
    summary.focus();
  });

  return {
    node, show, clear,
    comparesAnything: () => tickedOf(kindId).length > 0,
    comparedMethodIds: () => tickedOf("methods").map(({ id }) => id),
    comparedShips: () => tickedOf("ships").map(({ ship }) => ship),
  };
};
