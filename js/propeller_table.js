"use strict";
// The list of suitable propellers. A click on a heading sorts it, a click on a row uses that
// propeller. Propellers with a too small blade area are always last.
globalThis.NavalWeb ??= {};

NavalWeb.createPropellerTable = (container, { usePropeller, backToBest }) => {
  const { element, button, table } = NavalWeb.html;
  const { fixed, power } = NavalWeb.numberText;
  const { isSamePropeller, pickedPropeller } = NavalWeb.propulsionCalculation;
  const FIRST_ROWS = 40;

  // `read` gives the value to sort by.
  const COLUMNS = [
    { id: "name", title: "Propeller", read: (each) => each.name,
      tooltip: "Series, blades and Ae/Ao: B 5-85 has 5 blades and 0.85." },
    { id: "diameter", title: "Diameter, m", read: (each) => each.diameterM, text: (value) => fixed(value, 3) },
    { id: "pitch_ratio", title: "P/D", read: (each) => each.pitchRatio, text: (value) => fixed(value, 3),
      tooltip: "The best pitch ratio of this propeller." },
    { id: "rotation_rate", title: "Speed, rpm", read: (each) => each.rotationRateRpm, text: (value) => fixed(value, 1),
      tooltip: "Propeller speed at the design speed." },
    { id: "efficiency", title: "Efficiency", read: (each) => each.openWaterEfficiency, text: (value) => fixed(value, 4),
      tooltip: "Open-water efficiency at the design speed.", startsWithHighest: true },
    { id: "delivered_power", title: "Delivered, kW", read: (each) => each.deliveredPowerW, text: (value) => power(value / 1000),
      tooltip: "Delivered power of one propeller." },
    // No value: outside the method. Last when the lowest comes first.
    { id: "smallest_area", title: "Min. Ae/Ao", read: (each) => each.smallestAreaRatio ?? Infinity,
      text: (value) => (value === Infinity ? "-" : fixed(value, 3)),
      tooltip: "The smallest Ae/Ao that the cavitation method allows." },
  ];

  let sortedBy = { id: "delivered_power", isDescending: false };
  let showsAll = false;
  let content = null;  // { result, isEnteredByHand, hasFreeBladeCount }

  function sorted(candidates) {
    const { read } = COLUMNS.find(({ id }) => id === sortedBy.id);
    const compare = (a, b) => (a === b ? 0 : (a < b ? -1 : 1));
    return [...candidates].sort((a, b) =>
      b.isAreaSufficient - a.isAreaSufficient
      || compare(read(a), read(b)) * (sortedBy.isDescending ? -1 : 1)
      // Equal in this column, such as all propellers of one diameter: the lowest power first
      || a.deliveredPowerW - b.deliveredPowerW);
  }

  function sortBy(column) {
    const isSame = sortedBy.id === column.id;
    sortedBy = { id: column.id, isDescending: isSame ? !sortedBy.isDescending : Boolean(column.startsWithHighest) };
    draw();
    container.scrollTop = 0;
    document.getElementById(`propellers_${column.id}`).focus({ preventScroll: true });
  }

  function heading(column) {
    const arrow = sortedBy.id !== column.id ? "↕" : (sortedBy.isDescending ? "▼" : "▲");
    const title = column.id === "delivered_power" && content.result.propellerCount > 1
      ? "Delivered each, kW" : column.title;
    return button(`${title} ${arrow}`, () => sortBy(column), {
      id: `propellers_${column.id}`, class: sortedBy.id === column.id ? "sort-button is-chosen" : "sort-button",
      title: `${column.tooltip ?? ""} Click to sort.`.trim(),
    });
  }

  function rowOf(propeller, isChosen, note) {
    const messages = [...propeller.warnings];
    if (!propeller.isAreaSufficient) {
      messages.unshift(propeller.smallestAreaRatio === null
        ? "Min. Ae/Ao unknown: the cavitation number is below the range of the method."
        : "Its Ae/Ao is too small against cavitation.");
    }
    return {
      name: `${propeller.isAreaSufficient ? "" : "! "}${propeller.name}${note}`,
      isMarked: isChosen, hasWarning: !propeller.isAreaSufficient,
      chooseText: `Use ${propeller.name}, diameter ${fixed(propeller.diameterM, 3)} m`,
      onChoose: () => usePropeller(pickedPropeller(propeller)),
      cells: COLUMNS.slice(1).map(({ read, text }) =>
        ({ text: text(read(propeller)), note: messages.join("\n"), hasWarning: !propeller.isAreaSufficient })),
    };
  }

  // The propeller in use is always visible: on top when it is not among the shown rows.
  function rows() {
    const { result, isEnteredByHand } = content;
    const { chosen } = result;
    const shown = sorted(result.candidates).slice(0, showsAll ? undefined : FIRST_ROWS);
    const isChosen = (propeller) => chosen !== null && isSamePropeller(propeller, chosen);
    const own = isEnteredByHand ? " (own)" : "";
    const list = shown.map((propeller) => rowOf(propeller, isChosen(propeller), isChosen(propeller) ? own : ""));
    return chosen === null || shown.some(isChosen) ? list : [rowOf(chosen, true, own || " (in use)"), ...list];
  }

  function listBar() {
    const { result, hasFreeBladeCount } = content;
    const count = result.candidates.length;
    const enough = result.candidates.filter((propeller) => propeller.isAreaSufficient).length;
    const more = result.impossibleCount === 0 ? ""
      : ` ${result.impossibleCount} more combinations cannot do the work and are not in the list.`;
    return element("div", { class: "list-bar" },
      element("p", {}, enough === 0 ? `None of ${count} passes cavitation.` : `${enough} of ${count} pass cavitation.`,
        element("span", { class: "muted" }, " The order of the list is not validated."
          + (hasFreeBladeCount ? " It does not know about vibration, which often decides the number of blades." : "")
          + more)),
      element("div", { class: "list-buttons" },
        result.chosen && !result.isBest ? button("Back to best", backToBest) : null,
        count > FIRST_ROWS ? button(showsAll ? `Show the first ${FIRST_ROWS}` : `Show all ${count}`, () => {
          showsAll = !showsAll;
          draw();
        }) : null));
  }

  function draw() {
    if (!content || (content.result.candidates.length === 0 && !content.result.chosen)) {
      container.replaceChildren();
      return;
    }
    container.replaceChildren(...[content.result.candidates.length > 0 ? listBar() : null,
      table(COLUMNS.map(heading), rows())].filter(Boolean));
  }

  return {
    show(newContent) {
      content = newContent;
      draw();
    },
    // How the user looks at the list: the order, and all rows or the first ones
    view: () => ({ sortedBy, showsAll }),
    showView(view) {
      ({ sortedBy, showsAll } = view);
      draw();
    },
  };
};
