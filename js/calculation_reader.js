"use strict";
// Calculates one ship for a file. It uses the pages of the program themselves, so there is one way to a result
// and not two. These pages are a second set that is never shown: the visible ones keep their ship, their graph
// and their compared ships.
//
// A page gives for this, as `forFiles`:
//   frame                       see page_frame.js
//   graphs()                    [{ id, text }], and graphId(), chooseGraph(id)
//   graphTableIds               the tables that change with the graph
//   drawing(width)              the shown graph: { svg or null, height, emptyText }
//   isReady()                   there are all results of the present inputs
//   methodIds()                 the methods of the core that gave the result of the open ship
//   ownView(), showOwnView(own) what the user looks at besides the graph and the table
globalThis.NavalWeb ??= {};

// view: what the user looks at on a page, { graphId, tableId, own }. The file marks this graph and this table.
NavalWeb.viewOfPage = ({ forFiles }) =>
  ({ graphId: forFiles.graphId(), tableId: forFiles.frame.shownTableId() ?? "table", own: forFiles.ownView() });

// hidden: { store, pages, propulsionLink } of the second set, with a store that is not kept
NavalWeb.createCalculationReader = (core, hidden) => {
  const { readFields, readInputGroups, readTable, readResults, textOf } = NavalWeb.pageReader;
  const { input: inputText } = NavalWeb.numberText;
  const { shipFields } = NavalWeb;
  const { store, propulsionLink } = hidden;
  const GRAPH_WIDTH = 800;  // the texts of a graph are then as large as the small texts of the file
  const MOST_MAIN_RESULTS = 2;
  const ONLY_FOR_THE_VIEW = { hydrostatics: ["Station", "Position"] };  // inputs that only say what the table shows
  const PROPULSION_PAGE = NavalWeb.commonFields.PROPULSION_PAGE;
  const validations = new Map(core.methodValidations().map((method) => [method.id, method]));

  const pageOf = (id) => hidden.pages.find((page) => page.id === id);
  const partsOf = (page) => page.forFiles.frame.tableParts ?? [{ id: "table", title: "Values" }];
  const placeOf = ({ forFiles: { frame } }, id) => frame.tables?.[id] ?? frame.table;
  const isOverHeading = ({ id }, graph) => id === "seakeeping" && NavalWeb.seakeepingGraphs.isOverHeading(graph);
  const isOverHeadingTable = ({ id }, tableId) => id === "seakeeping" && tableId === "headings";

  // Its graph or its table needs the slow part of the Seakeeping page.
  const showsAllHeadings = (page, { graphId, tableId }) => isOverHeading(page, graphId) || isOverHeadingTable(page, tableId);

  // ------------------------------------------------------------------------ graphs

  function readGraph(page, title, isOpen) {
    const { frame, drawing } = page.forFiles;
    const drawn = drawing(GRAPH_WIDTH);
    return {
      title, isOpen, notes: [...frame.notes.querySelectorAll("p")].map(textOf),
      picture: drawn.svg ? NavalWeb.printChart.pictureOf(drawn, GRAPH_WIDTH, frame.legend()) : null,
      reason: drawn.svg ? "" : drawn.emptyText.trim() || "No values for this graph.",
    };
  }

  // ------------------------------------------------------------------------ tables

  // The hull has a table of waterlines, or a list of points for each station. `station`: the shown one
  function readOffsets(title, offsets, station) {
    const number = (value) => {
      const text = value === null ? "" : String(Number(value.toFixed(4)));  // a tenth of a millimetre, as on the page
      return { text, isValue: text !== "" };
    };
    if (NavalWeb.hullOffsets.isTable(offsets)) {
      const { stationPositionsM, waterlineHeightsM, halfBreadthsM } = offsets.table;
      const stationRows = stationPositionsM.map((position, i) => ({ cells: [number(position), ...halfBreadthsM[i].map(number)] }));
      return { title, notes: [], headers: ["Position, m", ...waterlineHeightsM.map((_, i) => `WL ${i + 1}`)],
        rows: [{ cells: [{ text: "Height, m" }, ...waterlineHeightsM.map(number)] },
          ...stationRows.filter(({ cells }) => cells.some(({ text }) => text !== ""))] };
    }
    const rowsOf = ({ positionM, points }, i) => points.map(({ heightM, halfBreadthM }) =>
      ({ cells: [{ text: String(i + 1), isValue: true }, ...[positionM, heightM, halfBreadthM].map(number)] }));
    return { title, notes: [], headers: ["Station", "Position, m", "Height, m", "Half-breadth, m"],
      rows: offsets.stations.flatMap(rowsOf),
      onPage: { rows: offsets.stations[station] ? rowsOf(offsets.stations[station], station) : [], notes: [] } };
  }

  // The page shows the first propellers of a long list.
  function readPropellers(page, title, { propellerList }) {
    const { showOwnView } = page.forFiles;
    const read = (showsAll) => {
      showOwnView({ propellerList: { ...propellerList, showsAll } });
      return readTable(placeOf(page, "propellers"), title);
    };
    const table = read(true);
    if (propellerList.showsAll) return table;
    const shown = read(false);
    return shown.rows.length < table.rows.length ? { ...table, onPage: shown } : table;
  }

  function readPart(page, { id, title }, view) {
    if (page.id === "hydrostatics" && id === "offsets") {
      return readOffsets(title, store.current().hydrostatics.offsets, view.own.station ?? 0);
    }
    if (page.id === "propulsion" && id === "propellers") return readPropellers(page, title, view.own);
    return readTable(placeOf(page, id), title);
  }

  // Goes through all graphs of a page, and through the tables that follow the graph.
  function readGraphsAndTables(page, view, hasAllHeadings) {
    const { graphs, chooseGraph, graphTableIds } = page.forFiles;
    const usedGraphs = graphs().filter(({ id }) => hasAllHeadings || !isOverHeading(page, id));
    const openGraphId = usedGraphs.some(({ id }) => id === view.graphId) ? view.graphId : usedGraphs[0].id;
    const isGraphTable = ({ id }) => graphTableIds.includes(id);
    const graphTables = new Map(graphTableIds.map((id) => [id, []]));
    // Some graphs of a page have the same table. It then stands in the file once, with the names of all of them.
    const addGraphTable = (part, graphName, isOpen) => {
      const tables = graphTables.get(part.id);
      const table = readTable(placeOf(page, part.id), `${part.title}: ${graphName}`);
      const same = tables.find(({ headers, rows }) => JSON.stringify([headers, rows]) === JSON.stringify([table.headers, table.rows]));
      if (!same) {
        tables.push({ ...table, isOpen });
        return;
      }
      same.title += `, ${graphName}`;
      same.isOpen ||= isOpen;
    };
    const graphOutputs = [];
    for (const { id, text } of usedGraphs) {
      chooseGraph(id);
      graphOutputs.push(readGraph(page, text, id === openGraphId));
      for (const part of partsOf(page).filter(isGraphTable)) {
        addGraphTable(part, text, id === openGraphId && part.id === view.tableId);
      }
    }
    chooseGraph(usedGraphs[0].id);
    const isInput = ({ id }) => page.id === "loading_conditions" && id === "items";
    const tables = partsOf(page)
      .filter((part) => !isInput(part) && (hasAllHeadings || !isOverHeadingTable(page, part.id)))
      .flatMap((part) => (isGraphTable(part) ? graphTables.get(part.id)
        : [{ ...readPart(page, part, view), isOpen: part.id === view.tableId }]));
    // The open table can be one of inputs, which stands with the inputs. Then the first table is the open one.
    if (!tables.some(({ isOpen }) => isOpen) && tables.length > 0) tables[0].isOpen = true;
    return { graphs: graphOutputs, tables };
  }

  // ----------------------------------------------------------------------- results

  // "Ship A, Holtrop-Mennen at 25.0 kn" without the ship, which stands above the whole section
  function methodOf(page, title) {
    const { name } = store.current();
    let text = (title.startsWith(name) ? title.slice(name.length) : title).replace(/^[,:]? /, "");
    if (page.id === "propulsion") {
      const series = textOf(page.main.querySelector(".selection-bar select").selectedOptions[0]);
      text = text.startsWith("at ") ? `${series} ${text}` : `${series}: ${text}`;
    }
    text = text.charAt(0).toUpperCase() + text.slice(1);
    return text === page.title ? "" : text;  // the heading of the section says that
  }

  // A page can have more large numbers than the first page of a file has room for.
  function resultsOf(page) {
    const { title, mainResults, groups, messages } = readResults(page.forFiles.frame.results);
    const others = mainResults.slice(MOST_MAIN_RESULTS);
    return { method: methodOf(page, title), mainResults: mainResults.slice(0, MOST_MAIN_RESULTS), messages,
      results: [...(others.length > 0 ? [{ title: "Results", values: others, notes: [] }] : []), ...groups] };
  }

  // All conditions, and not only the one that is shown
  function readConditions(page, { condition = 0 }) {
    const { showOwnView } = page.forFiles;
    const names = store.current().loading_conditions.conditions.map(({ name }) => name.trim() || "Unnamed condition");
    if (names.length === 0) return { ...resultsOf(page), inputTables: [] };
    const inputTables = [];
    const conditions = names.map((name, i) => {
      showOwnView({ condition: i });
      inputTables.push(readTable(placeOf(page, "items"), `Weights and tanks: ${name}`));
      return resultsOf(page);
    });
    const shown = Math.min(condition, names.length - 1);
    const isSame = (a, b) => a.mark === b.mark && a.name === b.name && a.text === b.text;
    const isAboutAll = (message) => conditions.every(({ messages }) => messages.some((each) => isSame(each, message)));
    return {
      method: `Righting levers and IMO 2008 IS Code, ${names.length} condition${names.length === 1 ? "" : "s"}`,
      mainResults: conditions[shown].mainResults.map((value) => ({ ...value, name: `${value.name}, ${names[shown]}` })),
      results: conditions.flatMap(({ mainResults, results }, i) => [
        ...(mainResults.length > 0 ? [{ title: names[i], values: mainResults, notes: [] }] : []),
        ...results.map((group) => ({ ...group, title: `${names[i]}: ${group.title}` }))]),
      messages: conditions.flatMap(({ messages }, i) => messages.filter((message) => i === 0 || !isAboutAll(message))
        .map((message) => (isAboutAll(message) ? message : { ...message, name: [names[i], message.name].filter(Boolean).join(": ") }))),
      inputTables,
    };
  }

  // ------------------------------------------------------ the values of "Edit here" that are not those of Common

  function waterText({ choice, densityKgPerM3, kinematicViscosityM2PerS }) {
    const { text } = shipFields.waterChoices.find(({ id }) => id === choice);
    if (choice !== "own_values") return text;
    const number = (value, factor = 1) => (value === null ? "-" : inputText(value * factor));
    return `${text}: ${number(densityKgPerM3)} kg/m³, ${number(kinematicViscosityM2PerS, 1e6)} × 10⁻⁶ m²/s`;
  }

  function changedValues(pageId) {
    const ship = store.current();
    const own = ship.pageValues[pageId];
    if (!own?.isOn) return null;
    const common = store.commonInUse(ship);
    const used = store.valuesUsedBy(pageId, ship);
    const isLinked = (key) => used.propellerSource === PROPULSION_PAGE && shipFields.propeller.some((field) => field.key === key);
    const numberOrNone = (value) => (value === null || value === undefined ? "not entered" : inputText(value));
    const names = { lowest_speed_knots: "Lowest speed", highest_speed_knots: "Highest speed" };
    const values = shipFields.all
      .filter(({ key }) => key in own.values && !isLinked(key) && used.values[key] !== common.values[key])
      .map(({ key, label, unit }) => {
        const hasNumber = used.values[key] !== null;
        return { name: names[key] ?? label, value: numberOrNone(used.values[key]), unit: hasNumber ? unit : "", isNumber: hasNumber,
          note: `Common: ${numberOrNone(common.values[key])}` };
      });
    if (own.water) values.push({ name: "Water", value: waterText(used.water), note: `Common: ${waterText(common.water)}` });
    if (own.propellerSource) {
      const sourceText = (source) => shipFields.propellerSources.find(({ id }) => id === source).text;
      values.push({ name: "Propeller", value: sourceText(used.propellerSource), note: `Common: ${sourceText(common.propellerSource)}` });
    }
    return values.length === 0 ? null : { title: "Changed on this page, not as in Common", values, notes: [] };
  }

  // ------------------------------------------------------------------------ reader

  const readSlowPart = new Set();  // the pages that were started with it

  return {
    showsAllHeadings: (id, view) => showsAllHeadings(pageOf(id), view),

    openCopy: (ship) => store.openCopy(ship),
    // Starts the calculation of one page. The headings of Seakeeping take some seconds, so they are only
    // calculated for a graph or a table that needs them.
    start(id, needsAllHeadings) {
      const page = pageOf(id);
      const hasAllHeadings = id === "seakeeping" && needsAllHeadings;
      if (hasAllHeadings) readSlowPart.add(id);
      else readSlowPart.delete(id);
      if (id === "seakeeping") page.forFiles.frame.showTable(hasAllHeadings ? "headings" : partsOf(page)[0].id);
      page.main.hidden = false;  // a hidden page does not calculate
      page.show();
    },
    isReady: (id) => pageOf(id).forFiles.isReady(),
    // Everything about the ship on this page, see output_content.js
    read(id, view) {
      const page = pageOf(id);
      const { frame, methodIds } = page.forFiles;
      const hasAllHeadings = readSlowPart.has(id);
      const inputs = readInputGroups(frame.inputs).map((group) =>
        ({ ...group, values: group.values.filter(({ name }) => !ONLY_FOR_THE_VIEW[id]?.includes(name)) }));
      const isLoading = id === "loading_conditions";
      page.forFiles.showOwnView(view.own);
      const results = isLoading ? readConditions(page, view.own) : resultsOf(page);
      const output = {
        id, inputTables: [], ...results, changedValues: changedValues(id), hasAllHeadings,
        // The last group of Loading conditions is for all of them. The others show one condition and its sums, which
        // are in the tables and the results.
        inputs: isLoading ? inputs.slice(-1) : inputs,
        methods: methodIds().map((methodId) => validations.get(methodId)),
        ...readGraphsAndTables(page, view, hasAllHeadings),
      };
      page.main.hidden = true;
      return output;
    },

    startCommon() {
      if (store.current().propellerSource === PROPULSION_PAGE) propulsionLink.calculate(store.current());
    },
    isCommonReady: () => store.current().propellerSource !== PROPULSION_PAGE || propulsionLink.resultOf(store.current()) !== null,
    readCommon() {
      const page = pageOf("common");
      page.show();
      return page.valueSections().map((section) => ({ title: textOf(section.querySelector("h2")), values: readFields(section), notes: [] }));
    },

    // The calculations that are still running are not needed any more.
    stop() {
      for (const { main } of hidden.pages) main.hidden = true;
    },
  };
};
