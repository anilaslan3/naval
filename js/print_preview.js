"use strict";
// Shows the pages of the PDF, drawn from the same shapes and with the same font. See print_chart.js for the shapes.
globalThis.NavalWeb ??= {};

NavalWeb.createPrintPreview = () => {
  const { element, svg } = NavalWeb.html;
  const { PAPER, printFont } = NavalWeb;
  const main = element("div", { class: "print-preview", role: "region", "aria-label": "Preview of the PDF", tabindex: "0" });
  let pages = [];          // each a list of shapes
  const visible = new Set();  // page numbers from 0

  const strokeOf = ({ colour, lineWidth, dashes }) =>
    ({ fill: "none", stroke: colour, "stroke-width": lineWidth, "stroke-dasharray": dashes?.join(" ") });

  function nodeOf(shape) {
    const { x, y } = shape;
    switch (shape.kind) {
      case "rect":
        return svg("rect", { x, y, width: shape.width, height: shape.height, fill: shape.colour, "fill-opacity": shape.opacity });
      case "line":
        return svg("line", { x1: shape.x1, y1: shape.y1, x2: shape.x2, y2: shape.y2, ...strokeOf(shape) });
      case "circle":
        return svg("circle", { cx: x, cy: y, r: shape.radius, fill: shape.colour });
      case "path": {
        const path = svg("path", { d: shape.d, ...(shape.fill ? { fill: shape.fill, "fill-opacity": shape.opacity } : strokeOf(shape)) });
        if (!shape.clip) return path;
        const { x: left, y: top, width, height } = shape.clip;
        return svg("svg", { x: left, y: top, width, height, viewBox: `${left} ${top} ${width} ${height}` }, path);
      }
      case "text":
        return svg("text", { x, y, fill: shape.colour, "font-size": shape.size, "font-weight": shape.isBold ? 700 : 400,
          "text-anchor": shape.anchor }, printFont.printable(shape.text));
      case "drawing":
        return svg("g", { transform: `translate(${x} ${y}) scale(${shape.scale})` }, ...shape.shapes.map(nodeOf));
      default:
        throw new Error(`No preview for ${shape.kind}`);
    }
  }

  // A long file has hundreds of pages. Only those on the screen and their neighbours are drawn.
  function drawNeededPages() {
    [...main.children].forEach((sheet, i) => {
      const isNeeded = [i - 1, i, i + 1].some((page) => visible.has(page));
      if (isNeeded === sheet.hasChildNodes()) return;
      sheet.replaceChildren(...(isNeeded
        ? [svg("svg", { viewBox: `0 0 ${PAPER.width} ${PAPER.height}`, "font-family": printFont.FAMILY }, ...pages[i].map(nodeOf))] : []));
    });
  }
  const watcher = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const page = Number(target.dataset.page);
      if (isIntersecting) visible.add(page);
      else visible.delete(page);
    }
    drawNeededPages();
  });

  return {
    main,
    show(newPages) {
      const { scrollTop } = main;
      watcher.disconnect();
      visible.clear();
      pages = newPages;
      main.replaceChildren(...pages.map((_, i) =>
        element("div", { class: "print-page", "data-page": i, role: "group", "aria-label": `Page ${i + 1} of ${pages.length}` })));
      main.scrollTop = scrollTop;  // the user stays at the same page after another choice
      for (const sheet of main.children) watcher.observe(sheet);
    },
  };
};
