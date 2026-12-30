"use strict";
// Small helpers that make parts of the page.
globalThis.NavalWeb ??= {};

NavalWeb.html = (() => {
  const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

  function fill(node, attributes, children) {
    for (const [name, value] of Object.entries(attributes)) {
      if (value === false || value === null || value === undefined) continue;
      if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
      else node.setAttribute(name, value === true ? "" : value);
    }
    node.append(...children.filter((child) => child !== null && child !== undefined));
    return node;
  }

  // element("p", { class: "muted" }, "text", otherElement). A text is never read as HTML.
  const element = (tag, attributes = {}, ...children) =>
    fill(document.createElement(tag), attributes, children);

  const svg = (tag, attributes = {}, ...children) =>
    fill(document.createElementNS(SVG_NAMESPACE, tag), attributes, children);

  const box = (kind, text) => element("p", { class: `box is-${kind}` }, text);

  const nameValueRow = (name, value) =>
    element("div", { class: "name-value" }, element("span", {}, name), element("span", {}, value));

  const byId = (id) => document.getElementById(id);

  return { element, svg, box, nameValueRow, byId };
})();
