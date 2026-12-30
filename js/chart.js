"use strict";
// Draws curves over the speed. A click, a touch or an arrow key chooses a speed.
globalThis.NavalWeb ??= {};

NavalWeb.createChart = (container, onSpeedChosen) => {
  const { svg, element } = NavalWeb.html;
  const { fixed } = NavalWeb.numberText;
  const MARGIN = { left: 58, right: 18, top: 26, bottom: 44 };

  // content: { speeds, columns: [{ name, colour, values, markedValue }], unit, markedSpeed, emptyText }
  let content = null;
  let toSpeed = null;  // x on the screen to a speed

  // 1, 2, 2.5 or 5 times a power of ten.
  function roundStep(wanted) {
    const power = 10 ** Math.floor(Math.log10(wanted));
    return [1, 2, 2.5, 5, 10].map((factor) => factor * power)
      .find((step) => step >= wanted * (1 - 1e-9));
  }

  function ticks(lowest, highest, step) {
    const first = Math.ceil(lowest / step - 1e-9);
    const last = Math.floor(highest / step + 1e-9);
    return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
  }

  const decimalsOf = (step) => {
    for (let decimals = 0; decimals < 6; decimals += 1) {
      if (Math.abs(step - Number(step.toFixed(decimals))) < step * 1e-6) return decimals;
    }
    return 6;
  };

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
      return `${command}${x(content.speeds[i]).toFixed(1)} ${y(value).toFixed(1)}`;
    }).join("");
  }

  function draw() {
    container.replaceChildren();
    toSpeed = null;
    if (!content) return;
    const values = content.columns.flatMap((column) => column.values).filter((value) => value !== null);
    if (content.speeds.length < 2 || values.length === 0) {
      container.append(element("p", { class: "empty-text" }, content.emptyText));
      return;
    }
    const width = container.clientWidth - 16;
    const height = container.clientHeight - 4;
    if (width < 100 || height < 100) return;  // hidden just now

    const plot = {
      left: MARGIN.left, right: width - MARGIN.right, top: MARGIN.top, bottom: height - MARGIN.bottom,
    };
    const lowestSpeed = content.speeds[0];
    const highestSpeed = content.speeds.at(-1);
    const range = Math.max(...values, 0) - Math.min(...values, 0) || 1;
    const valueStep = roundStep(range / 5);
    const lowest = Math.floor(Math.min(...values, 0) / valueStep + 1e-9) * valueStep;
    const highest = Math.ceil(Math.max(...values, 0) / valueStep - 1e-9) * valueStep || valueStep;
    const x = (speed) =>
      plot.left + (speed - lowestSpeed) / (highestSpeed - lowestSpeed) * (plot.right - plot.left);
    const y = (value) =>
      plot.bottom - (value - lowest) / (highest - lowest) * (plot.bottom - plot.top);
    const line = (kind, x1, y1, x2, y2) => svg("line", { class: kind, x1, y1, x2, y2 });

    const chart = svg("svg", {
      viewBox: `0 0 ${width} ${height}`, role: "img", tabindex: 0,
      "aria-label": `${content.columns.map((column) => column.name).join(", ")} in ${content.unit} `
        + `over speed. Left and right arrow keys change the speed.`,
    });
    for (const value of ticks(lowest, highest, valueStep)) {
      chart.append(line("grid", plot.left, y(value), plot.right, y(value)),
        svg("text", { x: plot.left - 8, y: y(value) + 4, "text-anchor": "end" },
          fixed(value, decimalsOf(valueStep))));
    }
    const speedStep = roundStep((highestSpeed - lowestSpeed) / Math.min(8, width / 70));
    for (const speed of ticks(lowestSpeed, highestSpeed, speedStep)) {
      chart.append(line("grid", x(speed), plot.top, x(speed), plot.bottom),
        svg("text", { x: x(speed), y: plot.bottom + 18, "text-anchor": "middle" },
          fixed(speed, decimalsOf(speedStep))));
    }
    chart.append(
      line("axis", plot.left, plot.top, plot.left, plot.bottom),
      line("axis", plot.left, y(0), plot.right, y(0)),
      svg("text", { x: plot.left - 8, y: plot.top - 12, "text-anchor": "end" }, content.unit),
      svg("text", { x: plot.right, y: plot.bottom + 37, "text-anchor": "end" }, "Speed, kn"));

    for (const column of content.columns) {
      chart.append(svg("path", {
        class: "curve", d: curvePath(column.values, x, y), style: `stroke: ${column.colour}`,
      }));
    }
    const marked = content.markedSpeed;
    if (marked !== null && marked >= lowestSpeed && marked <= highestSpeed) {
      chart.append(line("marker", x(marked), plot.top, x(marked), plot.bottom));
      for (const column of content.columns) {
        if (column.markedValue === null) continue;
        chart.append(svg("circle", {
          cx: x(marked), cy: y(column.markedValue), r: 5, style: `fill: ${column.colour}`,
        }));
      }
    }
    toSpeed = (screenX) => lowestSpeed
      + (screenX - plot.left) / (plot.right - plot.left) * (highestSpeed - lowestSpeed);
    chart.addEventListener("click", chooseFromPointer);
    chart.addEventListener("keydown", chooseFromKey);
    container.append(chart);
  }

  const nearestSpeedIndex = (speed) => {
    let nearest = 0;
    content.speeds.forEach((each, i) => {
      if (Math.abs(each - speed) < Math.abs(content.speeds[nearest] - speed)) nearest = i;
    });
    return nearest;
  };

  function chooseFromPointer(event) {
    const speed = toSpeed(event.clientX - event.currentTarget.getBoundingClientRect().left);
    onSpeedChosen(content.speeds[nearestSpeedIndex(speed)]);
  }

  function chooseFromKey(event) {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    const index = nearestSpeedIndex(content.markedSpeed ?? content.speeds[0]) + direction;
    onSpeedChosen(content.speeds[Math.min(Math.max(index, 0), content.speeds.length - 1)]);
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
