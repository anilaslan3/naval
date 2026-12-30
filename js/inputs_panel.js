"use strict";
// The input boxes: the values of the ship and the inputs of the chosen method.
globalThis.NavalWeb ??= {};

NavalWeb.createInputsPanel = (container, actions) => {
  const { element } = NavalWeb.html;
  const { parse, input: inputText } = NavalWeb.numberText;
  const { mainDimensions, waterChoices } = NavalWeb.shipFields;
  const NOT_A_NUMBER = "This is not a number";

  let rows = new Map();        // field key -> row
  let ownNotes = new Map();    // field key -> note that belongs to the box itself
  let wrongTexts = new Set();  // keys of boxes with a text that is not a number

  function row(key, label, unit, control, note = "", isWide = false) {
    const noteId = `note_${key}`;
    const labelled = control.matches("input, select") ? control : control.querySelector("input");
    labelled.id ||= `field_${key}`;
    labelled.setAttribute("aria-describedby", noteId);
    const node = element("div", { class: isWide ? "field is-wide" : "field" },
      element("label", { for: labelled.id }, label), control,
      isWide ? null : element("span", { class: "unit" }, unit),
      element("p", { class: "field-note", id: noteId }, note));
    rows.set(key, node);
    ownNotes.set(key, note);
    return node;
  }

  // A box for a number. An empty box gives null.
  function numberBox(key, value, { emptyText = "", mayBeNegative = false, label = null } = {}, onChange) {
    return element("input", {
      type: "text", id: `field_${key}`, value: value === null || value === undefined ? "" : inputText(value),
      inputmode: mayBeNegative ? "text" : "decimal",  // the number keyboard of an iPhone has no minus
      autocomplete: "off", spellcheck: "false", placeholder: emptyText, "aria-label": label,
      oninput: (event) => {
        const text = event.target.value;
        const number = parse(text);
        if (text.trim() !== "" && number === null) wrongTexts.add(key);
        else wrongTexts.delete(key);
        onChange(number);
      },
    });
  }

  function group(id, title, ...content) {
    const isOpen = groupIsOpen.get(id) ?? true;
    return element("details", {
      class: "group", open: isOpen, ontoggle: (event) => groupIsOpen.set(id, event.target.open),
    }, element("summary", {}, title), element("div", { class: "group-content" }, ...content));
  }
  const groupIsOpen = new Map();

  // Asks on the page itself, because a page inside another page may not open a dialog box.
  function deleteActions() {
    const button = (text, onclick) => element("button", { type: "button", onclick }, text);
    const area = element("div", { class: "ship-actions" });
    const show = (...buttons) => {
      area.replaceChildren(...buttons);
      buttons.at(-1).focus();
    };
    const keep = button("Keep it", () => show(first));
    const first = button("Delete this ship", () =>
      show(button("Delete, cannot be undone", actions.deleteShip), keep));
    area.append(first);
    return area;
  }

  function shipGroup(ship) {
    const setValue = (key) => (value) => actions.changeShip((each) => { each.values[key] = value; });
    const speedBox = (key, label) => numberBox(key, ship.values[key], { label }, setValue(key));
    const name = element("input", {
      type: "text", class: "is-name", value: ship.name, autocomplete: "off",
      oninput: (event) => actions.renameShip(event.target.value),
    });
    const speedRange = element("div", { class: "two-boxes" },
      speedBox("lowest_speed_knots", "Lowest speed"), "-",
      speedBox("highest_speed_knots", "Highest speed"));

    return group("ship", "Ship",
      row("ship_name", "Name", "", name, "", true),
      ship.isExample
        ? element("div", { class: "ship-actions" },
          element("button", { type: "button", onclick: actions.resetShip }, "Reset to the published example"))
        : deleteActions(),
      element("h3", {}, "Speed"),
      row("ship_speed_knots", "Speed", "kn", speedBox("ship_speed_knots")),
      row("lowest_speed_knots", "Speed range", "kn", speedRange),
      row("speed_step_knots", "Speed step", "kn", speedBox("speed_step_knots")),
      element("h3", {}, "Main dimensions"),
      ...mainDimensions.map(({ key, label, unit }) =>
        row(key, label, unit, numberBox(key, ship.values[key], {}, setValue(key)))),
      element("h3", {}, "Water"),
      ...waterRows(ship.water));
  }

  function waterRows(water) {
    const choice = element("select", {
      onchange: (event) => {
        actions.changeShip((ship) => { ship.water.choice = event.target.value; });
        actions.showInputsAgain();
      },
    }, ...waterChoices.map(({ id, text }) =>
      element("option", { value: id, selected: id === water.choice }, text)));
    const isOwn = water.choice === "own_values";
    const used = actions.waterInUse();
    const ownBox = (key, member, value, factor) => {
      const box = numberBox(key, value === null ? null : value * factor, {}, (number) =>
        actions.changeShip((ship) => { ship.water[member] = number === null ? null : number / factor; }));
      box.disabled = !isOwn;
      return box;
    };
    return [
      row("water", "Water", "", choice, "", true),
      row("water_density_kg_per_m3", "Density", "kg/m³",
        ownBox("water_density_kg_per_m3", "densityKgPerM3", used.densityKgPerM3, 1)),
      // Shown as a multiple of 1e-6 m2/s, because the SI number is hard to read.
      row("water_kinematic_viscosity_m2_per_s", "Viscosity × 10⁶", "m²/s",
        ownBox("water_kinematic_viscosity_m2_per_s", "kinematicViscosityM2PerS",
          used.kinematicViscosityM2PerS, 1e6)),
    ];
  }

  function methodRow(field, inputs, notes) {
    const value = inputs[field.key];
    const setValue = (number) => actions.changeMethodInput(field.key, number);
    let control;
    if (field.isSwitch) {
      control = element("input", {
        type: "checkbox", checked: value === 1,
        onchange: (event) => {
          setValue(event.target.checked ? 1 : 0);
          actions.showInputsAgain();
        },
      });
    } else if (field.choices.length > 0) {
      control = element("select", { onchange: (event) => setValue(Number(event.target.value)) },
        ...field.choices.map((choice) =>
          element("option", { value: choice.value, selected: choice.value === value }, choice.text)));
    } else {
      control = numberBox(field.key, value,
        { emptyText: field.mayBeEmpty ? field.emptyText : "", mayBeNegative: field.mayBeNegative }, setValue);
    }
    return row(field.key, field.label, field.unit, control, notes[field.key] ?? field.tooltip);
  }

  // The two papers define the beam and the deadrise differently. The entered values stay.
  function savitskyNotes(inputs) {
    return inputs.apply_blount_fox_correction === 1
      ? { planing_beam_m: "Enter the maximum chine beam",
          deadrise_deg: "Enter the deadrise at mid-chine length" }
      : { planing_beam_m: "Average chine beam", deadrise_deg: "Average deadrise" };
  }

  function methodGroup(method, inputs) {
    const notes = method.id === "savitsky" ? savitskyNotes(inputs) : {};
    return group("method", method.name,
      ...method.fields
        .filter((field) => !field.shownWithSwitch || inputs[field.shownWithSwitch] === 1)
        .map((field) => methodRow(field, inputs, notes)));
  }

  function mark(key, kind, text) {
    // The core has one name for density and viscosity.
    const rowKey = key === "water" ? "water_density_kg_per_m3" : key;
    const node = rows.get(rowKey);
    if (!node || node.classList.contains("is-error")) return;  // the first message stays
    node.classList.remove("is-warning");
    node.classList.add(`is-${kind}`);
    node.querySelector(".field-note").textContent = text;
  }

  return {
    // Builds all boxes again. Not called while the user types, so the cursor stays in its box.
    show(ship, method) {
      rows = new Map();
      ownNotes = new Map();
      wrongTexts = new Set();
      container.replaceChildren(shipGroup(ship), methodGroup(method, ship.methodInputs[method.id]));
    },

    // Marks the boxes that the result at the speed of the ship is about.
    showMessages(speedProblems, result) {
      for (const [key, node] of rows) {
        node.classList.remove("is-warning", "is-error");
        node.querySelector(".field-note").textContent = ownNotes.get(key);
      }
      for (const key of wrongTexts) {
        mark(key === "highest_speed_knots" ? "lowest_speed_knots" : key, "error", NOT_A_NUMBER);
      }
      for (const [key, text] of Object.entries(speedProblems)) mark(key, "error", text);
      if (!result) return;
      for (const key of result.missingFieldKeys) mark(key, "error", "Enter a number");
      if (result.failure?.fieldKeys.length > 0) {
        mark(result.failure.fieldKeys[0], "error", result.failureReason);
      }
      for (const warning of result.warnings) {
        if (warning.fieldKeys.length > 0) mark(warning.fieldKeys[0], "warning", warning.text);
      }
    },
  };
};
