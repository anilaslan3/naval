"use strict";
// A table whose cells are input boxes, and the line above it for messages and questions. Used for the offsets
// of the hull and for the weights and tanks.
globalThis.NavalWeb ??= {};

// onChosen(cell, before): the user is in another cell { row, column } now, `before` can be null
// onChanged(input): a cell has another text
// onPasted(text): cells were pasted. A single number goes into its cell without this call.
NavalWeb.createInputGrid = ({ onChosen, onChanged, onPasted }) => {
  const { element } = NavalWeb.html;
  const { parse } = NavalWeb.numberText;
  const node = element("div", {});
  let chosen = null;

  const cellOf = (input) => ({ row: Number(input.dataset.row), column: Number(input.dataset.column) });
  const inputNode = (row, column) => node.querySelector(`input[data-row="${row}"][data-column="${column}"]`);
  const input = (row, column, text, label) => element("input", {
    type: "text", autocomplete: "off", spellcheck: "false", value: text, "aria-label": label, "data-row": row, "data-column": column,
  });

  node.addEventListener("focusin", ({ target }) => {
    if (!target.matches("input")) return;
    const before = chosen;
    chosen = cellOf(target);
    onChosen(chosen, before);
    target.select();
  });
  node.addEventListener("change", ({ target }) => onChanged(target));
  node.addEventListener("keydown", (event) => {
    const step = { ArrowUp: -1, ArrowDown: 1, Enter: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const { row, column } = cellOf(event.target);
    const next = inputNode(row + step, column);
    if (next) next.focus();
    else event.target.blur();  // takes the typed text
  });
  node.addEventListener("paste", (event) => {
    const text = event.clipboardData.getData("text");
    if (!/[\t\n]/.test(text.trim()) && parse(text) !== null) return;
    event.preventDefault();
    onPasted(text);
  });

  return {
    node, input, cellOf,
    chosen: () => chosen,
    focus: (row, column) => inputNode(row, column)?.focus(),
    show(table) {
      chosen = null;
      node.replaceChildren(table);
    },
  };
};

// Questions stand on the page itself, because a page inside another page may not open a dialog box.
// showUsual(): what the line says when there is nothing special
NavalWeb.createEditorMessage = (showUsual) => {
  const { element, button } = NavalWeb.html;
  const node = element("div", { class: "editor-message" });

  // The user can be far below in a long table.
  function put(...children) {
    node.replaceChildren(...children);
    node.scrollIntoView({ block: "nearest" });
  }

  function show(text, isProblem = false) {
    const line = element("p", { class: isProblem ? "is-problem" : "muted", role: "status" }, text);
    if (isProblem) put(line);
    else node.replaceChildren(...(text ? [line] : []));
  }

  // Two buttons below a question. The answer "no" changes nothing.
  function ask(question, yesText, onYes) {
    const no = button("Cancel", showUsual);
    put(element("div", { class: "box is-warning", role: "alertdialog", "aria-label": question },
      element("p", {}, question),
      element("div", { class: "list-buttons" }, button(yesText, () => { showUsual(); onYes(); }), no)));
    no.focus();
  }

  // A browser lets a page read copied cells only when the user pastes them somewhere.
  function askForCells(placeholder, use) {
    const box = element("textarea", {
      rows: 5, spellcheck: "false", "aria-label": "Copied cells", placeholder,
      onpaste: (event) => {
        event.preventDefault();
        use(event.clipboardData.getData("text"));
      },
    });
    put(element("p", { class: "muted" }, "Paste the cells copied from Excel here."), box,
      element("div", { class: "list-buttons" }, button("Use this text", () => use(box.value)), button("Cancel", showUsual)));
    box.focus();
  }

  // One line of text, for example a new name
  function askForText(question, text, yesText, use) {
    const box = element("input", { type: "text", value: text, "aria-label": question, autocomplete: "off" });
    const answer = (event) => {
      event.preventDefault();
      showUsual();
      use(box.value);
    };
    put(element("form", { class: "text-question", onsubmit: answer }, element("p", { class: "muted" }, question), box,
      element("div", { class: "list-buttons" }, element("button", { type: "submit" }, yesText), button("Cancel", showUsual))));
    box.select();
  }

  return { node, show, ask, askForCells, askForText };
};
