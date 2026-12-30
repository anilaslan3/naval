"use strict";
// Collects the content of a file: one ship after the other and at most a few pages at the same time, so that the
// page stays usable. What is known stays known until an input of the ship changes.
globalThis.NavalWeb ??= {};

// reader: calculation_reader.js. onChanged(): there is more content, or the work has ended.
NavalWeb.createOutputCollector = (reader, onChanged) => {
  const { calculationName } = NavalWeb.outputContent;
  const { shownName } = NavalWeb.shipFields;
  const MOST_AT_ONCE = 2;  // each long calculation has its own copy of the core, and a phone has little memory
  const LOOK_AGAIN_MS = 20;

  let request = { ships: [], calculations: [] };
  let requestText = "";
  let work = null;            // the promise of the running or last work
  let known = new Map();      // ship id -> { inputs (as text), common, calculations: { <id>: { view (as text), output } } }
  let workNumber = 0;
  let isWorking = false;
  let runningText = "";

  const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

  // Which condition or station is shown belongs to the open ship.
  function viewOf(ship, id) {
    const view = request.views[id];
    if (ship.id === request.openShipId) return view;
    const { station, condition, ...own } = view.own;
    return { ...view, own };
  }

  // The output of this page if it is still right, otherwise null
  function knownOutput(ship, id) {
    const calculation = known.get(ship.id)?.calculations[id];
    if (!calculation || calculation.view !== JSON.stringify(viewOf(ship, id))) return null;
    const needsMore = id === "seakeeping" && request.needsAllHeadings && !calculation.output.hasAllHeadings;
    return needsMore ? null : calculation.output;
  }

  function dropOldResults() {
    known = new Map(request.ships.map((ship) => {
      const inputs = JSON.stringify(ship);
      const old = known.get(ship.id);
      return [ship.id, old?.inputs === inputs ? old : { inputs, common: null, calculations: {} }];
    }));
  }

  async function calculateShip(ship, isCancelled) {
    const ofShip = known.get(ship.id);
    const waiting = request.calculations.filter((id) => !knownOutput(ship, id));
    let needsCommon = ofShip.common === null;
    if (waiting.length === 0 && !needsCommon) return;
    const running = [];
    const showRunning = () => {
      const names = [...running, ...waiting].map(calculationName);
      runningText = `${shownName(ship)}: ${[...names, ...(needsCommon ? ["Common"] : [])].join(", ")}`;
      onChanged();
    };
    reader.openCopy(ship);
    if (needsCommon) reader.startCommon();
    showRunning();
    while (needsCommon || waiting.length > 0 || running.length > 0) {
      await wait(LOOK_AGAIN_MS);
      if (isCancelled()) return;
      const ready = running.find((id) => reader.isReady(id));
      if (ready) {
        const view = viewOf(ship, ready);
        ofShip.calculations[ready] = { view: JSON.stringify(view), output: reader.read(ready, view) };
        running.splice(running.indexOf(ready), 1);
        showRunning();
      } else if (needsCommon && reader.isCommonReady()) {
        ofShip.common = reader.readCommon();
        needsCommon = false;
        showRunning();
      } else if (waiting.length > 0 && running.length < MOST_AT_ONCE) {
        const id = waiting.shift();
        running.push(id);
        reader.start(id, request.needsAllHeadings);
      }
    }
  }

  async function calculateShips() {
    const thisWork = workNumber;
    const isCancelled = () => thisWork !== workNumber;
    isWorking = true;
    for (const ship of request.ships) {
      await calculateShip(ship, isCancelled);
      if (isCancelled()) return false;
    }
    isWorking = false;
    onChanged();
    return true;
  }

  function stop() {
    workNumber += 1;  // cancels the running work
    isWorking = false;
    reader.stop();
  }

  return {
    // { ships, openShipId, calculations: [id], views: { <id>: see viewOfPage() }, needsAllHeadings }
    // Gives true when everything is known, and false when it was stopped. Work that still fits goes on, for
    // example when only the name of the project was typed.
    collect(newRequest) {
      const newText = JSON.stringify(newRequest);
      if (!isWorking || newText !== requestText) {
        stop();
        request = structuredClone(newRequest);
        requestText = newText;
        dropOldResults();
        work = calculateShips();
      }
      return work;
    },
    stop,
    isCalculating: () => isWorking,
    runningText: () => runningText,
    // The ships of the document, see output_content.js. Without the calculations that are not ready yet
    ships: () => request.ships.map((ship) => ({
      name: shownName(ship), common: known.get(ship.id).common ?? [],
      calculations: Object.fromEntries(request.calculations.map((id) => [id, knownOutput(ship, id)]).filter(([, output]) => output)),
    })),
  };
};
