"use strict";
// Turns the drawing of a chart into shapes for white paper. The preview and the PDF draw the same shapes.
//
// Shapes, in the units of their drawing or page:
//   { kind: "rect", x, y, width, height, colour }
//   { kind: "line", x1, y1, x2, y2, colour, lineWidth, dashes: [drawn, free] }
//   { kind: "path", d, colour, lineWidth, dashes, fill, opacity, clip: { x, y, width, height } }   d: only M, L and Z
//   { kind: "circle", x, y, radius, colour }
//   { kind: "text", x, y, text, size, isBold, colour, anchor: "start", "middle" or "end" }         y: the baseline
//   { kind: "drawing", x, y, scale, shapes }                                                       shapes inside a page
globalThis.NavalWeb ??= {};

NavalWeb.printChart = (() => {
  const TEXT_SIZE = 13;
  // The hues of css/theme.css, darker where they are too light for paper
  const PAPER_COLOURS = {
    "--series-0": "#1162bb", "--series-1": "#b84c14", "--series-2": "#00a888", "--series-3": "#c78705",
    "--series-4": "#af1d5a", "--series-5": "#0aac23", "--text": "#1b1d20", "--muted-text": "#4c525b",
  };
  const LINES = {
    grid: { colour: "#dfe2e6", lineWidth: 1 }, axis: { colour: "#7b828c", lineWidth: 1 },
    marker: { colour: "#1b1d20", lineWidth: 1 }, reference: { colour: "#4c525b", lineWidth: 1, dashes: [3, 4] },
  };

  // "stroke: var(--series-0)"
  const paperColour = (colour) => PAPER_COLOURS[/--[a-z0-9-]+/.exec(colour)[0]];
  const numbersOf = (node, names) => names.map((name) => Number(node.getAttribute(name)));

  function shapesOf(node) {
    if (node.getAttribute("visibility") === "hidden") return [];  // the point below the mouse
    const kind = node.getAttribute("class") ?? "";
    const style = node.getAttribute("style") ?? "";
    switch (node.tagName) {
      case "line": {
        const [x1, y1, x2, y2] = numbersOf(node, ["x1", "y1", "x2", "y2"]);
        return [{ kind: "line", x1, y1, x2, y2, ...LINES[kind] }];
      }
      case "circle": {
        const [x, y, radius] = numbersOf(node, ["cx", "cy", "r"]);
        return [{ kind: "circle", x, y, radius, colour: paperColour(style) }];
      }
      case "path":
        return node.getAttribute("d") ? [{ kind: "path", d: node.getAttribute("d"), colour: paperColour(style),
          lineWidth: kind.includes("is-thin") ? 1.2 : 2, dashes: kind.includes("is-dashed") ? [7, 5] : null }] : [];
      case "text": {
        const [x, y] = numbersOf(node, ["x", "y"]);
        return node.textContent === "" ? [] : [{ kind: "text", x, y, text: node.textContent, size: TEXT_SIZE,
          colour: PAPER_COLOURS["--muted-text"], anchor: node.getAttribute("text-anchor") ?? "start" }];
      }
      case "svg": {  // an area below a curve
        const [x, y, width, height] = numbersOf(node, ["x", "y", "width", "height"]);
        return [{ kind: "path", d: node.firstChild.getAttribute("d"), fill: paperColour(style), opacity: 0.3, clip: { x, y, width, height } }];
      }
      default:
        throw new Error(`No shape for ${node.tagName}`);
    }
  }

  // drawing: { svg, height } of a chart. legend: { items, at } of the page, see page_frame.js
  const pictureOf = ({ svg, height }, width, legend) => ({
    width, height, shapes: [...svg.children].flatMap(shapesOf), at: legend.at,
    legend: legend.items.map(({ name, colour, value, isDashed, isArea }) =>
      ({ text: value === undefined ? name : `${name}: ${value}`, colour: paperColour(colour), isDashed, isArea })),
  });

  return { pictureOf };
})();
