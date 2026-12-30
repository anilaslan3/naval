"use strict";
// Reads the inputs, the tables and the results that a page shows, for a file of the Output page. So a file
// has the same numbers as the page. The members of the results are described in output_content.js.
globalThis.NavalWeb ??= {};

NavalWeb.pageReader = (() => {
  const { shownNumber } = NavalWeb.outputValueText;
  const NOT_ENTERED = "not entered";
  const AUTOMATIC = "automatic";
  const SORT_ARROWS = /[↕▼▲]/g;
  const WARNINGS_HEADING = /^(\d+ warnings?|Warnings .*|Checks)$/;  // the messages have a part of their own in a file

  // A no-break space stays, because it belongs to a number.
  const oneLine = (text) => text.replace(/[ \n\t]+/g, " ").trim();
  const textOf = (node) => oneLine(node?.textContent ?? "");

  // ------------------------------------------------------------------------ inputs

  const chosenText = (select) => textOf(select.selectedOptions[0]) || "-";
  const messageOf = (row) => textOf(row.querySelector(".field-note.is-message"));

  // The page says below an empty box what is used instead: "Empty: half of the speed ahead, 7.5 kn".
  function emptyBox(name, box, message) {
    if (message.startsWith("Empty: ")) {
      const used = message.slice("Empty: ".length);
      const lastComma = used.lastIndexOf(", ");
      const number = lastComma < 0 ? null : shownNumber(used.slice(lastComma + 2));
      if (number) {
        return { name, value: number.numberText, unit: number.unit, isNumber: true, note: `${AUTOMATIC}: ${used.slice(0, lastComma)}` };
      }
      return { name, value: /^(no|not) /.test(used) ? NOT_ENTERED : AUTOMATIC, note: used };
    }
    if (box.placeholder === "-") return { name, value: NOT_ENTERED, note: message };
    // The method uses something of its own.
    return { name, value: AUTOMATIC, note: [box.placeholder, message].filter(Boolean).join(". ") };
  }

  const filledBox = (name, box, unit, note) => {
    const text = oneLine(box.value);
    return text === "-" ? { name, value: text, note } : { name, value: text, unit, note, isNumber: shownNumber(text) !== null };
  };
  const boxValue = (name, box, unit, note) =>
    (box.value.trim() === "" ? emptyBox(name, box, note) : filledBox(name, box, unit, note));

  // Two boxes in one row are a range.
  function rangeValue(name, boxes, unit, note) {
    const texts = boxes.map((box) => oneLine(box.value) || "-");
    const isEmpty = texts.every((text) => text === "-");
    return { name, value: isEmpty ? NOT_ENTERED : texts.join(" to "), unit: isEmpty ? "" : unit, note };
  }

  // Rows such as "Command 1" with the units in the line above all of them: "Time, s"
  function commandValues(row, boxes) {
    const titles = [...row.parentElement.querySelectorAll(".command-titles span")].map(textOf);
    return boxes.map((box, i) => boxValue(box.getAttribute("aria-label"), box, titles[i]?.split(", ").at(-1) ?? "", messageOf(row)));
  }

  function valuesOfRow(row) {
    const name = textOf(row.querySelector("label"));
    const note = messageOf(row);
    const boxes = [...row.querySelectorAll('input[type="text"]')];
    const select = row.querySelector("select");
    const onOff = row.querySelector('input[type="checkbox"]');
    if (row.matches(".is-command")) return commandValues(row, boxes);
    // A coefficient: its value, and where it comes from
    if (select && boxes.length === 1) return [boxValue(name, boxes[0], "", [chosenText(select), note].filter(Boolean).join(". "))];
    if (select) return [{ name, value: chosenText(select), note }];
    if (onOff) return [{ name, value: onOff.checked ? "On" : "Off", note }];
    const unit = textOf(row.querySelector(".unit")).replace(/^-$/, "");  // "-" stands for no unit on a page
    if (boxes.length === 2) return [rangeValue(name, boxes, unit, note)];
    return boxes.map((box) => boxValue(name, box, unit, note));  // nothing for a row that has only a button
  }

  // Two rows can have the same name below different headings. Then the heading belongs to the name.
  function readFields(container) {
    const values = [];
    let heading = "";
    for (const node of container.querySelectorAll("h3, .field")) {
      if (node.matches("h3")) heading = textOf(node);
      else values.push(...valuesOfRow(node).map((value) => ({ heading, value })));
    }
    const isTwice = ({ name }) => values.filter(({ value }) => value.name === name).length > 1;
    return values.map(({ heading: above, value }) => (above && isTwice(value) ? { ...value, name: `${above}: ${value.name}` } : value));
  }

  // The groups of the inputs column without the Common values
  const readInputGroups = (inputs) => [...inputs.querySelectorAll("details.group")]
    .filter((group) => !group.closest(".common-group"))
    .map((group) => ({ title: textOf(group.querySelector("summary > span")), values: readFields(group), notes: [] }))
    .filter(({ values }) => values.length > 0);

  // ------------------------------------------------------------------------ tables

  function readCell(cell) {
    const box = cell.querySelector("input");
    const text = oneLine(box ? box.value : cell.textContent);
    const number = shownNumber(text);
    // A heading of a row is a name when it has more than a number, and a name in a box is always one.
    const isValue = number !== null && !cell.matches(".is-name") && (cell.matches("td") || number.unit === "");
    return { text, isValue, hasWarning: cell.matches(".has-warning") };
  }

  // A cell without a number, or an orange one, has its reason in the tooltip.
  const reasonsIn = (table) => [...table.querySelectorAll("td[title]")]
    .filter((cell) => cell.matches(".has-warning") || textOf(cell) === "-")
    .flatMap((cell) => cell.title.split("\n").map(oneLine)).filter(Boolean);

  // The table in this place of the page, with the notes above it
  function readTable(place, title) {
    const notes = [...place.querySelectorAll(".table-note, .list-bar > p")].map(textOf);
    const table = place.querySelector("table");
    if (!table) return { title, headers: [], rows: [], notes };
    return {
      title,
      headers: [...table.querySelectorAll("thead th")].map((cell) => oneLine(cell.textContent.replace(SORT_ARROWS, ""))),
      rows: [...table.querySelectorAll("tbody tr, tfoot tr")].map((row) =>
        ({ cells: [...row.children].map(readCell), isMarked: row.matches(".is-marked") })),
      notes: [...new Set([...notes, ...reasonsIn(table)])],
    };
  }

  // ----------------------------------------------------------------------- results

  function valueOf(name, text, extra = {}) {
    const number = shownNumber(text);
    const isNumber = number !== null && !number.unit.includes(",");  // "90°, beam waves" is a text
    return isNumber ? { name, value: number.numberText, unit: number.unit, isNumber, ...extra } : { name, value: text, ...extra };
  }

  const markOf = (node) => ["ok", "warning", "error"].find((mark) => node.matches(`.is-${mark}`)) ?? "information";

  // { title, mainResults, groups, messages }
  function readResults(panel) {
    const results = { title: "", mainResults: [], groups: [], messages: [] };
    let heading = "Results";
    const group = () => {  // of the last heading
      if (results.groups.at(-1)?.title !== heading) results.groups.push({ title: heading, values: [], notes: [] });
      return results.groups.at(-1);
    };
    let previous = null;
    for (const node of panel.children) {
      const text = textOf(node);
      const isNameOfNumber = previous?.matches(".large-number");
      previous = node;
      if (isNameOfNumber) {
        results.mainResults.at(-1).name = text;
      } else if (node.matches(".large-number")) {
        results.mainResults.push(valueOf("", text));
      } else if (node.matches("h2, h3")) {
        if (!WARNINGS_HEADING.test(text)) heading = text;
      } else if (node.matches(".maneuver-name")) {
        results.title += `: ${text}`;
      } else if (node.matches(".box")) {
        results.messages.push({ mark: markOf(node), name: "", text });
      } else if (node.matches(".check-row")) {
        const [name, explanation] = [...node.querySelectorAll("p")].map(textOf);
        results.messages.push({ mark: markOf(node), name, text: explanation });
      } else if (node.matches(".name-value, .component")) {
        const [name, value, share = ""] = [...node.querySelectorAll("span")].map(textOf);
        group().values.push(valueOf(name, value, { note: share, isExplaining: node.matches(".muted") }));
      } else if (node.matches("p")) {
        if (results.title === "") results.title = text;
        else if (text.endsWith(":")) heading = text.slice(0, -1);  // it belongs to the values below it
        else group().notes.push(text);
      } else if (!node.matches("button")) {
        console.warn("Not in the file:", text);
      }
    }
    return results;
  }

  return { textOf, readFields, readInputGroups, readTable, readResults };
})();
