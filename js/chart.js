"use strict";
// Draws curves, mostly over the speed or the time. A click, a touch or an arrow key chooses a point.
globalThis.NavalWeb ??= {};

NavalWeb.createChart = (container, onChosen = null) => {
  const { svg, element } = NavalWeb.html;
  const { fixed } = NavalWeb.numberText;
  const { roundStep, ticks, decimalsOf, nearestIndex } = NavalWeb.chartScale;
  const MARGIN = { left: 58, right: 18, top: 26, bottom: 44 };

  // content: { xs, xLabel, markedX, unit, emptyText,
  //            columns: [{ name, colour, isDashed, values, markedValue,       null: no value there
  //                        joinsGaps }],         the empty values belong to points of other columns
  //            areas: [{ colour, column, level, fromX, toX }],   filled between a column and a horizontal line
  //            reference: { value, text },   a horizontal line, or null
  //            startsAtZero,                 false: the value axis starts near the lowest value
  //            choose }                      takes the chosen x, instead of onChosen
  let content = null;
  let toValue = null;  // from a place on the screen to a value of the x axis

  // A curve with gaps where there is no result.
  function curvePath({ values, joinsGaps = false }, x, y) {
    let isDrawing = false;
    return values.map((value, i) => {
      if (value === null) {
        isDrawing &&= joinsGaps;
        return "";
      }
      const command = isDrawing ? "L" : "M";
      isDrawing = true;
      return `${command}${x(content.xs[i]).toFixed(1)} ${y(value).toFixed(1)}`;
    }).join("");
  }

  // The whole curve closed along the line, cut to the part between the two x values
  function areaShape({ colour, column, level, fromX, toX }, x, y, plot) {
    const points = content.columns[column].values.map((value, i) => ({ value, x: content.xs[i] })).filter(({ value }) => value !== null);
    const corners = [{ value: level, x: points[0].x }, ...points, { value: level, x: points.at(-1).x }];
    const left = x(Math.max(fromX, content.xs[0]));
    const right = x(Math.min(toX, content.xs.at(-1)));
    return svg("svg", {
      class: "area", x: left, y: plot.top, width: right - left, height: plot.bottom - plot.top, style: `fill: ${colour}`,
      viewBox: `${left} ${plot.top} ${right - left} ${plot.bottom - plot.top}`,
    }, svg("path", { d: `M${corners.map((corner) => `${x(corner.x).toFixed(1)} ${y(corner.value).toFixed(1)}`).join("L")}Z` }));
  }

  const shownValues = () => content.columns.flatMap((column) => column.values).filter((value) => value !== null);
  const hasCurves = () => content.xs.length >= 2 && shownValues().length > 0;

  function draw() {
    container.replaceChildren();
    toValue = null;
    if (!content) return;
    if (!hasCurves()) {
      container.append(element("p", { class: "empty-text" }, content.emptyText));
      return;
    }
    const width = container.clientWidth - 16;
    const height = container.clientHeight - 4;
    if (width < 100 || height < 100) return;  // hidden just now
    const { chart, plot, firstX, lastX } = drawing(width, height);
    toValue = (screenX) => firstX
      + (screenX - plot.left) / (plot.right - plot.left) * (lastX - firstX);
    const choose = content.choose ?? onChosen;
    if (choose) {
      chart.addEventListener("click", (event) => chooseFromPointer(event, choose));
      chart.addEventListener("keydown", (event) => chooseFromKey(event, choose));
    }
    container.append(chart);
  }

  function drawing(width, height) {
    const values = shownValues();
    const plot = {
      left: MARGIN.left, right: width - MARGIN.right, top: MARGIN.top, bottom: height - MARGIN.bottom,
    };
    const firstX = content.xs[0];
    const lastX = content.xs.at(-1);
    const { reference = null, startsAtZero = true } = content;
    if (reference) values.push(reference.value);
    if (startsAtZero) values.push(0);
    const range = Math.max(...values) - Math.min(...values) || Math.abs(values[0]) || 1;
    const valueStep = roundStep(range / 5);
    const lowest = Math.floor(Math.min(...values) / valueStep + 1e-9) * valueStep;
    const highest = Math.max(Math.ceil(Math.max(...values) / valueStep - 1e-9) * valueStep, lowest + valueStep);
    const x = (value) =>
      plot.left + (value - firstX) / (lastX - firstX) * (plot.right - plot.left);
    const y = (value) =>
      plot.bottom - (value - lowest) / (highest - lowest) * (plot.bottom - plot.top);
    const line = (kind, x1, y1, x2, y2) => svg("line", { class: kind, x1, y1, x2, y2 });

    const choose = content.choose ?? onChosen;
    const names = content.columns.map((column) => column.name).join(", ");
    const chart = svg("svg", {
      viewBox: `0 0 ${width} ${height}`, role: "img", tabindex: choose ? 0 : null, class: choose ? "can-choose" : null,
      "aria-label": `${names}${content.unit ? ` in ${content.unit}` : ""} over ${content.xLabel}.`
        + (choose ? " Left and right arrow keys choose another point." : ""),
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
      line("axis", plot.left, y(Math.max(lowest, 0)), plot.right, y(Math.max(lowest, 0))),
      svg("text", { x: plot.left - 8, y: plot.top - 12, "text-anchor": "end" }, content.unit),
      svg("text", { x: plot.right, y: plot.bottom + 37, "text-anchor": "end" }, content.xLabel));

    if (reference) {
      const isNearTop = y(reference.value) < plot.top + 16;
      chart.append(line("reference", plot.left, y(reference.value), plot.right, y(reference.value)),
        svg("text", { x: plot.left + 8, y: y(reference.value) + (isNearTop ? 16 : -6) }, reference.text));
    }
    chart.append(...(content.areas ?? []).filter(({ fromX, toX }) => toX > fromX).map((area) => areaShape(area, x, y, plot)));
    for (const column of content.columns) {
      chart.append(svg("path", {
        class: column.isDashed ? "curve is-dashed" : "curve", d: curvePath(column, x, y), style: `stroke: ${column.colour}`,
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
    return { chart, plot, firstX, lastX };
  }

  function chooseFromPointer(event, choose) {
    const x = toValue(event.clientX - event.currentTarget.getBoundingClientRect().left);
    choose(content.xs[nearestIndex(content.xs, x)]);
  }

  function chooseFromKey(event, choose) {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    const index = nearestIndex(content.xs, content.markedX ?? content.xs[0]) + direction;
    choose(content.xs[Math.min(Math.max(index, 0), content.xs.length - 1)]);
    container.querySelector("svg")?.focus();
  }

  new ResizeObserver(draw).observe(container);
  return {
    show(newContent) {
      content = newContent;
      draw();
    },
    // For a file: { svg, height, emptyText } of this width. svg is null without a curve.
    drawingFor: (width) => {
      const height = NavalWeb.chartScale.heightInFile(width);
      return { svg: hasCurves() ? drawing(width, height).chart : null, height, emptyText: content.emptyText };
    },
  };
};
