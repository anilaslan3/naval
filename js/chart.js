"use strict";
// Draws curves over the speed or the time. A click, a touch or an arrow key chooses a point.
globalThis.NavalWeb ??= {};

NavalWeb.createChart = (container, onChosen) => {
  const { svg, element } = NavalWeb.html;
  const { fixed } = NavalWeb.numberText;
  const { roundStep, ticks, decimalsOf, nearestIndex } = NavalWeb.chartScale;
  const MARGIN = { left: 58, right: 18, top: 26, bottom: 44 };

  // content: { xs, xLabel, markedX, unit, emptyText,
  //            columns: [{ name, colour, isDashed, values, markedValue }] }   null: no value there
  let content = null;
  let toValue = null;  // from a place on the screen to a value of the x axis

  // A curve with gaps where there is no result.
  function curvePath(values, x, y) {
    let isDrawing = false;
    return values.map((value, i) => {
      if (value === null) {
        isDrawing = false;
        return "";
      }
      const command = isDrawing ? "L" : "M";
      isDrawing = true;
      return `${command}${x(content.xs[i]).toFixed(1)} ${y(value).toFixed(1)}`;
    }).join("");
  }

  function draw() {
    container.replaceChildren();
    toValue = null;
    if (!content) return;
    const values = content.columns.flatMap((column) => column.values).filter((value) => value !== null);
    if (content.xs.length < 2 || values.length === 0) {
      container.append(element("p", { class: "empty-text" }, content.emptyText));
      return;
    }
    const width = container.clientWidth - 16;
    const height = container.clientHeight - 4;
    if (width < 100 || height < 100) return;  // hidden just now

    const plot = {
      left: MARGIN.left, right: width - MARGIN.right, top: MARGIN.top, bottom: height - MARGIN.bottom,
    };
    const firstX = content.xs[0];
    const lastX = content.xs.at(-1);
    const range = Math.max(...values, 0) - Math.min(...values, 0) || 1;
    const valueStep = roundStep(range / 5);
    const lowest = Math.floor(Math.min(...values, 0) / valueStep + 1e-9) * valueStep;
    const highest = Math.ceil(Math.max(...values, 0) / valueStep - 1e-9) * valueStep || valueStep;
    const x = (value) =>
      plot.left + (value - firstX) / (lastX - firstX) * (plot.right - plot.left);
    const y = (value) =>
      plot.bottom - (value - lowest) / (highest - lowest) * (plot.bottom - plot.top);
    const line = (kind, x1, y1, x2, y2) => svg("line", { class: kind, x1, y1, x2, y2 });

    const chart = svg("svg", {
      viewBox: `0 0 ${width} ${height}`, role: "img", tabindex: 0,
      "aria-label": `${content.columns.map((column) => column.name).join(", ")} in ${content.unit} `
        + `over ${content.xLabel}. Left and right arrow keys choose another point.`,
    });
    for (const value of ticks(lowest, highest, valueStep)) {
      chart.append(line("grid", plot.left, y(value), plot.right, y(value)),
        svg("text", { x: plot.left - 8, y: y(value) + 4, "text-anchor": "end" },
          fixed(value, decimalsOf(valueStep))));
    }
    const xStep = roundStep((lastX - firstX) / Math.min(8, width / 70));
    for (const value of ticks(firstX, lastX, xStep)) {
      chart.append(line("grid", x(value), plot.top, x(value), plot.bottom),
        svg("text", { x: x(value), y: plot.bottom + 18, "text-anchor": "middle" },
          fixed(value, decimalsOf(xStep))));
    }
    chart.append(
      line("axis", plot.left, plot.top, plot.left, plot.bottom),
      line("axis", plot.left, y(0), plot.right, y(0)),
      svg("text", { x: plot.left - 8, y: plot.top - 12, "text-anchor": "end" }, content.unit),
      svg("text", { x: plot.right, y: plot.bottom + 37, "text-anchor": "end" }, content.xLabel));

    for (const column of content.columns) {
      chart.append(svg("path", {
        class: column.isDashed ? "curve is-dashed" : "curve", d: curvePath(column.values, x, y), style: `stroke: ${column.colour}`,
      }));
    }
    const marked = content.markedX;
    if (marked !== null && marked >= firstX && marked <= lastX) {
      chart.append(line("marker", x(marked), plot.top, x(marked), plot.bottom));
      for (const column of content.columns) {
        if (column.markedValue === null) continue;
        chart.append(svg("circle", {
          cx: x(marked), cy: y(column.markedValue), r: 5, style: `fill: ${column.colour}`,
        }));
      }
    }
    toValue = (screenX) => firstX
      + (screenX - plot.left) / (plot.right - plot.left) * (lastX - firstX);
    chart.addEventListener("click", chooseFromPointer);
    chart.addEventListener("keydown", chooseFromKey);
    container.append(chart);
  }

  function chooseFromPointer(event) {
    const x = toValue(event.clientX - event.currentTarget.getBoundingClientRect().left);
    onChosen(content.xs[nearestIndex(content.xs, x)]);
  }

  function chooseFromKey(event) {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    const index = nearestIndex(content.xs, content.markedX ?? content.xs[0]) + direction;
    onChosen(content.xs[Math.min(Math.max(index, 0), content.xs.length - 1)]);
    container.querySelector("svg")?.focus();
  }

  new ResizeObserver(draw).observe(container);
  return {
    show(newContent) {
      content = newContent;
      draw();
    },
  };
};
