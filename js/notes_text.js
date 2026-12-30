"use strict";
// Turns the Markdown of the module notes into parts of the page. It knows what these notes use: headings,
// paragraphs, lists, tables, code, bold and italic text and links. A text is never read as HTML.
globalThis.NavalWeb ??= {};

NavalWeb.notesText = (() => {
  const { element } = NavalWeb.html;

  const FENCE = /^ *```/;
  const INDENTED_CODE = /^ {4}/;  // after an empty line, for example a formula
  const HEADING = /^(#{1,5}) +(.*)$/;
  const LIST_ITEM = /^( *)([-*]|\d+\.) +(?=\S)/;
  const TABLE_LINE = /^\|.*\|\s*$/;
  const TABLE_RULE = /^\|[\s:|-]+\|\s*$/;

  // `code`, **bold**, *italic* and [text](https://address)
  const INLINE = /`([^`]+)`|\*\*(.+?)\*\*|(?<![\w*])\*([^\s*](?:[^*]*[^\s*])?)\*(?![\w*])|\[([^\]]+)\]\((https?:[^\s)]+)\)/s;

  function inline(text) {
    const parts = [];
    let rest = text;
    for (let found = INLINE.exec(rest); found; found = INLINE.exec(rest)) {
      const [whole, code, bold, italic, linkText, address] = found;
      parts.push(rest.slice(0, found.index));
      if (code !== undefined) parts.push(element("code", {}, code));
      else if (bold !== undefined) parts.push(element("strong", {}, ...inline(bold)));
      else if (italic !== undefined) parts.push(element("em", {}, ...inline(italic)));
      else parts.push(element("a", { href: address, target: "_blank", rel: "noopener noreferrer" }, ...inline(linkText)));
      rest = rest.slice(found.index + whole.length);
    }
    return [...parts, rest].filter((part) => part !== "");
  }

  // "| a | `b|c` |" -> ["a", "`b|c`"]
  const cellsOf = (line) => line.trim().slice(1, -1).split(/(?<!\\)\|/).map((cell) => cell.trim().replaceAll("\\|", "|"));

  function table(lines) {
    const [headings, , ...rows] = lines.map(cellsOf);
    return element("div", { class: "notes-table" }, element("table", {},
      element("thead", {}, element("tr", {}, ...headings.map((text) => element("th", { scope: "col" }, ...inline(text))))),
      element("tbody", {}, ...rows.map((cells) =>
        element("tr", {}, ...headings.map((_, i) => element("td", {}, ...inline(cells[i] ?? ""))))))));
  }

  const withoutIndent = (line, indent) => line.slice(Math.min(indent, line.search(/\S|$/)));
  const startsBlock = (line) => FENCE.test(line) || HEADING.test(line) || LIST_ITEM.test(line);

  function blocks(lines) {
    const parts = [];
    let i = 0;
    const takeWhile = (condition) => {
      const first = i;
      while (i < lines.length && condition(lines[i])) i += 1;
      return lines.slice(first, i);
    };

    const code = (codeLines, indent) =>
      element("pre", {}, element("code", {}, codeLines.map((line) => withoutIndent(line, indent)).join("\n")));

    // One item: its first line, then what is indented below it, also after an empty line
    function listItem() {
      const [start] = LIST_ITEM.exec(lines[i]);
      const own = [lines[i].slice(start.length)];
      i += 1;
      while (i < lines.length) {
        const next = lines.slice(i).find((line) => line.trim() !== "") ?? "";
        const isInside = next.search(/\S/) >= start.length;
        if (!isInside && (lines[i].trim() === "" || startsBlock(lines[i]))) break;
        own.push(withoutIndent(lines[i], start.length));
        i += 1;
      }
      const content = blocks(own);
      // A single paragraph needs no space around it.
      return element("li", {}, ...(content[0]?.matches("p") ? [...content[0].childNodes, ...content.slice(1)] : content));
    }

    function list() {
      const [, indent, mark] = LIST_ITEM.exec(lines[i]);
      const isNumbered = mark.endsWith(".");
      const items = [];
      const isNext = () => {
        const found = LIST_ITEM.exec(lines[i] ?? "");
        return found && found[1].length === indent.length && found[2].endsWith(".") === isNumbered;
      };
      while (isNext()) {
        items.push(listItem());
        const emptyLines = takeWhile((line) => line.trim() === "").length;
        if (!isNext()) i -= emptyLines;
      }
      const start = Number.parseInt(mark, 10);
      return element(isNumbered ? "ol" : "ul", { start: start > 1 ? start : null }, ...items);
    }

    while (i < lines.length) {
      const line = lines[i];
      const heading = HEADING.exec(line);
      if (line.trim() === "") {
        i += 1;
      } else if (FENCE.test(line)) {
        const indent = line.search(/\S/);
        i += 1;
        parts.push(code(takeWhile((each) => !FENCE.test(each)), indent));
        i += 1;
      } else if (INDENTED_CODE.test(line)) {
        parts.push(code(takeWhile((each) => INDENTED_CODE.test(each)), 4));
      } else if (heading) {
        i += 1;
        parts.push(element(`h${heading[1].length + 1}`, {}, ...inline(heading[2])));  // the page title is the h1
      } else if (LIST_ITEM.test(line)) {
        parts.push(list());
      } else if (TABLE_LINE.test(line) && TABLE_RULE.test(lines[i + 1] ?? "")) {
        parts.push(table(takeWhile((each) => TABLE_LINE.test(each))));
      } else {
        i += 1;
        const text = [line, ...takeWhile((each) => each.trim() !== "" && !startsBlock(each))];
        parts.push(element("p", {}, ...inline(text.map((each) => each.trim()).join("\n"))));
      }
    }
    return parts;
  }

  return { elementsOf: (markdown) => blocks(markdown.split("\n")) };
})();
