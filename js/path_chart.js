"use strict";
// Draws the path of the ship seen from above, with the same scale ahead and to starboard. A click,
// a touch or an arrow key chooses a point of the first path.
globalThis.NavalWeb ??= {};

NavalWeb.createPathChart = (container, onPointChosen) => {
  const { svg, element } = NavalWeb.html;
  const { fixed } = NavalWeb.numberText;
  const { roundStep, ticks, decimalsOf } = NavalWeb.chartScale;
  const MARGIN = { left: 62, right: 18, top: 28, bottom: 44 };
  const FREE_EDGE = 1.08;  // room around the path
  const PIXELS_BETWEEN_TICKS = 70;
  const LARGEST_CLICK_DISTANCE = 40;
  const ARROW_KEY_STEPS = 200;  // from the start to the end of the path

  // content: { lines: [{ name, colour, points: [{ ahead, toStarboard }], markedIndex }], emptyText }
  let content = null;
  let place = null;  // { x(metres to starboard), y(metres ahead) } on the screen

  const range = (values) => {
    const lowest = Math.min(...values);
    const highest = Math.max(...values);
    return { middle: (lowest + highest) / 2, size: highest - lowest };
  };

  function draw() {
    container.replaceChildren();
    place = null;
    if (!content) return;
    if (content.lines.length === 0) {
      container.append(element("p", { class: "empty-text" }, content.emptyText));
      return;
    }
    const width = container.clientWidth - 16;
    const height = container.clientHeight - 4;
    if (width < 100 || height < 100) return;  // hidden just now
    const chart = drawing(width, height);
    chart.addEventListener("click", chooseFromPointer);
    chart.addEventListener("keydown", chooseFromKey);
    container.append(chart);
  }

  function drawing(width, height) {
    const plot = {
      left: MARGIN.left, right: width - MARGIN.right, top: MARGIN.top, bottom: height - MARGIN.bottom,
    };
    const points = content.lines.flatMap((line) => line.points);
    const across = range(points.map((point) => point.toStarboard));
    const along = range(points.map((point) => point.ahead));
    const metresPerPixel = FREE_EDGE * Math.max(across.size / (plot.right - plot.left),
      along.size / (plot.bottom - plot.top), 1e-6);
    const x = (metres) => (plot.left + plot.right) / 2 + (metres - across.middle) / metresPerPixel;
    const y = (metres) => (plot.top + plot.bottom) / 2 - (metres - along.middle) / metresPerPixel;
    place = { x, y };

    const chart = svg("svg", {
      viewBox: `0 0 ${width} ${height}`, role: "img", tabindex: 0,
      "aria-label": `Path of the ship: ${content.lines.map((line) => line.name).join(", ")}. `
        + `Left and right arrow keys choose another moment.`,
    });
    drawAxes(chart, plot, across.middle, along.middle, metresPerPixel);
    for (const line of content.lines) {
      const d = line.points.map((point, i) =>
        `${i === 0 ? "M" : "L"}${x(point.toStarboard).toFixed(1)} ${y(point.ahead).toFixed(1)}`).join("");
      chart.append(svg("path", { class: "curve", d, style: `stroke: ${line.colour}` }));
    }
    for (const line of content.lines) {
      const marked = line.points[line.markedIndex];
      if (marked) {
        chart.append(svg("circle", {
          class: "marked-point", cx: x(marked.toStarboard), cy: y(marked.ahead), r: 7, style: `fill: ${line.colour}`,
        }));
      }
    }
    return chart;
  }

  function drawAxes(chart, plot, middleAcross, middleAhead, metresPerPixel) {
    const step = roundStep(PIXELS_BETWEEN_TICKS * metresPerPixel);
    const line = (kind, x1, y1, x2, y2) => svg("line", { class: kind, x1, y1, x2, y2 });
    const text = (value) => fixed(value, decimalsOf(step));
    const halfWidth = (plot.right - plot.left) / 2 * metresPerPixel;
    const halfHeight = (plot.bottom - plot.top) / 2 * metresPerPixel;
    for (const value of ticks(middleAcross - halfWidth, middleAcross + halfWidth, step)) {
      const x = place.x(value);
      chart.append(line("grid", x, plot.top, x, plot.bottom),
        svg("text", { x, y: plot.bottom + 18, "text-anchor": "middle" }, text(value)));
    }
    for (const value of ticks(middleAhead - halfHeight, middleAhead + halfHeight, step)) {
      const y = place.y(value);
      chart.append(line("grid", plot.left, y, plot.right, y),
        svg("text", { x: plot.left - 8, y: y + 4, "text-anchor": "end" }, text(value)));
    }
    chart.append(
      line("axis", plot.left, plot.top, plot.left, plot.bottom),
      line("axis", plot.left, plot.bottom, plot.right, plot.bottom),
      svg("text", { x: 4, y: plot.top - 12 }, "Ahead, m"),
      svg("text", { x: plot.right, y: plot.bottom + 37, "text-anchor": "end" }, "To starboard, m"));
  }

  function chooseFromPointer(event) {
    const { left, top } = event.currentTarget.getBoundingClientRect();
    const distances = content.lines[0].points.map((point) =>
      Math.hypot(place.x(point.toStarboard) - (event.clientX - left), place.y(point.ahead) - (event.clientY - top)));
    const smallest = Math.min(...distances);
    if (smallest < LARGEST_CLICK_DISTANCE) onPointChosen(distances.indexOf(smallest));
  }

  function chooseFromKey(event) {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    const { points, markedIndex } = content.lines[0];
    const index = markedIndex + direction * Math.ceil(points.length / ARROW_KEY_STEPS);
    onPointChosen(Math.min(Math.max(index, 0), points.length - 1));
    container.querySelector("svg")?.focus();
  }

  new ResizeObserver(draw).observe(container);
  return {
    show(newContent) {
      content = newContent;
      draw();
    },
    // For a file: { svg, height, emptyText } of this width. svg is null without a path.
    drawingFor(width) {
      const height = NavalWeb.chartScale.heightInFile(width, true);
      const svgOfFile = content.lines.length > 0 ? drawing(width, height) : null;
      draw();  // the places on the screen again
      return { svg: svgOfFile, height, emptyText: content.emptyText };
    },
  };
};
