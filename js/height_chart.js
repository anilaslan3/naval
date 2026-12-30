"use strict";
// Draws curves with the draft or the height on the vertical axis, as on a hydrostatic curve sheet.
// Nothing is interpolated: only given points are shown as text.
globalThis.NavalWeb ??= {};

NavalWeb.createHeightChart = (container) => {
  const { svg, element } = NavalWeb.html;
  const { fixed } = NavalWeb.numberText;
  const { roundStep, ticks, decimalsOf } = NavalWeb.chartScale;
  const MARGIN = { left: 58, right: 18, top: 28, bottom: 44 };
  const FREE_EDGE = 1.06;  // room around a drawing
  const PIXELS_BETWEEN_TICKS = 70;
  const LARGEST_CURVE_DISTANCE = 40;   // pixels
  const SMALLEST_POINT_DISTANCE = 1.5;  // pixels

  // content: { lines: [{ name, colour, curves: [{ name, xs, heights }] }],
  //            xLabel, heightLabel, emptyText,
  //            markedHeight, markedValues: [value or null of each line],
  //            choose(height),       a click, a touch or the arrow keys up and down choose a height
  //            startsAtZero,         false: the value axis starts near the lowest value
  //            isDrawing,            a body plan: the same scale in both directions, and no sign at the axis
  //            findsNearestCurve,    the curve near the mouse or the finger is highlighted, with
  //            pointText(curve, x, height) }     this text
  let content = null;
  let place = null;  // { x(value), y(height) } on the screen
  let chart = null;

  const allCurves = () => content.lines.flatMap(({ curves }) => curves);

  function findRange() {
    const curves = allCurves();
    const lowestOf = (read) => Math.min(...curves.map((curve) => Math.min(...read(curve))));
    const highestOf = (read) => Math.max(...curves.map((curve) => Math.max(...read(curve))));
    const range = { bottom: lowestOf(({ heights }) => heights), top: highestOf(({ heights }) => heights) };
    const highest = highestOf(({ xs }) => xs);
    if (content.isDrawing) {
      const right = Math.max(highest, -lowestOf(({ xs }) => xs));  // the centreline stays in the middle
      return { ...range, left: -right, right };
    }
    const lowest = Math.min(lowestOf(({ xs }) => xs), content.startsAtZero === false ? Infinity : 0);
    const step = roundStep((highest - lowest || 1) / 6);
    const left = Math.floor(lowest / step + 0.02) * step;
    return { ...range, left, right: Math.max(Math.ceil(highest / step) * step, left + step) };
  }

  const hasCurves = () => new Set(allCurves().flatMap(({ heights }) => heights)).size >= 2;

  function draw() {
    container.replaceChildren();
    place = null;
    chart = null;
    if (!content) return;
    if (!hasCurves()) {
      container.append(element("p", { class: "empty-text" }, content.emptyText));
      return;
    }
    const width = container.clientWidth - 16;
    const height = container.clientHeight - 4;
    if (width < 100 || height < 100) return;  // hidden just now
    drawChart(width, height);
    if (content.choose) {
      chart.addEventListener("click", (event) => chooseFromPointer(event));
      chart.addEventListener("keydown", chooseFromKey);
    }
    container.append(chart);
  }

  // Sets `chart` and `place`.
  function drawChart(width, height) {
    const plot = { left: MARGIN.left, right: width - MARGIN.right, top: MARGIN.top, bottom: height - MARGIN.bottom };
    const shown = findRange();
    if (content.isDrawing) {
      const perPixel = FREE_EDGE * Math.max((shown.right - shown.left) / (plot.right - plot.left),
        (shown.top - shown.bottom) / (plot.bottom - plot.top));
      const middle = (shown.top + shown.bottom) / 2;
      const [halfWidth, halfHeight] = [(plot.right - plot.left) / 2 * perPixel, (plot.bottom - plot.top) / 2 * perPixel];
      Object.assign(shown, { left: -halfWidth, right: halfWidth, bottom: middle - halfHeight, top: middle + halfHeight });
    }
    place = {
      x: (value) => plot.left + (value - shown.left) / (shown.right - shown.left) * (plot.right - plot.left),
      y: (value) => plot.bottom - (value - shown.bottom) / (shown.top - shown.bottom) * (plot.bottom - plot.top),
    };

    const { choose, findsNearestCurve } = content;
    chart = svg("svg", {
      viewBox: `0 0 ${width} ${height}`, role: "img", tabindex: choose ? 0 : null,
      class: choose || findsNearestCurve ? "can-choose" : null,
      "aria-label": `${content.lines.map(({ name }) => name).join(", ")} over ${content.heightLabel}.`
        + (choose ? " Up and down arrow keys choose another draft." : ""),
    });
    drawAxes(plot, shown);
    for (const { colour, curves } of content.lines) {
      for (const curve of curves) {
        chart.append(svg("path", { class: curves.length > 1 ? "curve is-thin" : "curve", d: pathOf(curve), style: `stroke: ${colour}` }));
      }
    }
    drawMarker(plot, shown);
    if (findsNearestCurve) addReading(plot);
  }

  // A section has hundreds of points, many on the same pixel. A point that cannot be seen beside the one
  // before it is left out.
  function pathOf({ xs, heights }) {
    const kept = [];
    xs.forEach((value, i) => {
      const point = [place.x(value), place.y(heights[i])];
      const last = kept.at(-1);
      const isSeen = !last || Math.abs(point[0] - last[0]) + Math.abs(point[1] - last[1]) >= SMALLEST_POINT_DISTANCE;
      if (isSeen || i === xs.length - 1) kept.push(point);
    });
    return `M${kept.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;
  }

  const line = (kind, x1, y1, x2, y2) => svg("line", { class: kind, x1, y1, x2, y2 });

  function drawAxes(plot, shown) {
    const pixelWidth = plot.right - plot.left;
    // A drawing has the same grid in both directions.
    const xStep = roundStep((shown.right - shown.left)
      / (content.isDrawing ? pixelWidth / PIXELS_BETWEEN_TICKS : Math.min(6, pixelWidth / PIXELS_BETWEEN_TICKS)));
    const heightStep = content.isDrawing ? xStep : roundStep((shown.top - shown.bottom) / 5);
    for (const value of ticks(shown.left, shown.right, xStep)) {
      const isCentreline = value === 0 && shown.left < 0;
      chart.append(line(isCentreline ? "axis" : "grid", place.x(value), plot.top, place.x(value), plot.bottom),
        svg("text", { x: place.x(value), y: plot.bottom + 18, "text-anchor": "middle" },
          fixed(content.isDrawing ? Math.abs(value) : value, decimalsOf(xStep))));
    }
    for (const value of ticks(shown.bottom, shown.top, heightStep)) {
      chart.append(line("grid", plot.left, place.y(value), plot.right, place.y(value)),
        svg("text", { x: plot.left - 8, y: place.y(value) + 4, "text-anchor": "end" }, fixed(value, decimalsOf(heightStep))));
    }
    chart.append(line("axis", plot.left, plot.top, plot.left, plot.bottom), line("axis", plot.left, plot.bottom, plot.right, plot.bottom),
      svg("text", { x: 4, y: plot.top - 12 }, content.heightLabel),
      svg("text", { x: plot.right, y: plot.bottom + 37, "text-anchor": "end" }, content.xLabel));
  }

  function drawMarker(plot, shown) {
    const { markedHeight, markedValues = [] } = content;
    if (markedHeight === null || markedHeight < shown.bottom - 1e-6 || markedHeight > shown.top + 1e-6) return;
    chart.append(line("marker", plot.left, place.y(markedHeight), plot.right, place.y(markedHeight)));
    markedValues.forEach((value, i) => {
      if (value === null) return;
      chart.append(svg("circle", {
        class: "marked-point", cx: place.x(value), cy: place.y(markedHeight), r: 6, style: `fill: ${content.lines[i].colour}`,
      }));
    });
  }

  // ------------------------------------------------------------- the curve at the mouse

  function addReading(plot) {
    const highlighted = svg("path", { class: "curve is-highlighted" });
    const point = svg("circle", { class: "marked-point", r: 5, style: "fill: var(--text)", visibility: "hidden" });
    const text = svg("text", { class: "reading", x: plot.right, y: plot.top - 12, "text-anchor": "end" });
    chart.append(highlighted, point, text);
    const read = (event) => {
      const nearest = nearestPoint(event);
      highlighted.setAttribute("d", nearest ? pathOf(nearest.curve) : "");
      point.setAttribute("visibility", nearest ? "visible" : "hidden");
      text.textContent = nearest ? content.pointText(nearest.curve, nearest.x, nearest.height) : "";
      if (!nearest) return;
      point.setAttribute("cx", place.x(nearest.x));
      point.setAttribute("cy", place.y(nearest.height));
    };
    chart.addEventListener("pointermove", read);
    chart.addEventListener("pointerdown", read);
  }

  function pointerPosition(event) {
    const { left, top } = chart.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  }

  function nearestPoint(event) {
    const pointer = pointerPosition(event);
    let nearest = null;
    let smallest = LARGEST_CURVE_DISTANCE;
    for (const curve of allCurves()) {
      curve.xs.forEach((x, i) => {
        const distance = Math.hypot(place.x(x) - pointer.x, place.y(curve.heights[i]) - pointer.y);
        if (distance >= smallest) return;
        smallest = distance;
        nearest = { curve, x, height: curve.heights[i] };
      });
    }
    return nearest;
  }

  // --------------------------------------------------------------------- choose a height

  const heightsToChoose = () => content.lines[0].curves[0].heights;

  function chooseFromPointer(event) {
    const { y } = pointerPosition(event);
    const distances = heightsToChoose().map((height) => Math.abs(place.y(height) - y));
    content.choose(heightsToChoose()[distances.indexOf(Math.min(...distances))]);
  }

  function chooseFromKey(event) {
    const direction = { ArrowDown: -1, ArrowUp: 1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    const heights = heightsToChoose();
    const now = NavalWeb.chartScale.nearestIndex(heights, content.markedHeight ?? heights[0]);
    content.choose(heights[Math.min(Math.max(now + direction, 0), heights.length - 1)]);
    container.querySelector("svg")?.focus();
  }

  new ResizeObserver(draw).observe(container);
  return {
    show(newContent) {
      content = newContent;
      draw();
    },
    // For a file: { svg, height, emptyText } of this width. svg is null without a curve.
    drawingFor(width) {
      const height = NavalWeb.chartScale.heightInFile(width, Boolean(content.isDrawing));
      if (hasCurves()) drawChart(width, height);
      const svgOfFile = hasCurves() ? chart : null;
      draw();  // the chart on the screen again
      return { svg: svgOfFile, height, emptyText: content.emptyText };
    },
  };
};
