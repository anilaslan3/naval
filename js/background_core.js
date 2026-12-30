"use strict";
// Runs a long calculation of the core beside the page, so the page stays usable meanwhile. The
// browser gives that calculation its own copy of the core, a "worker".
globalThis.NavalWeb ??= {};

NavalWeb.createBackgroundCore = (core) => {
  const IDLE_TIME_MS = 30000;    // after it the browser gets the memory of the worker back
  let idleTimer = 0;
  let workerUrl = null;
  let worker = null;
  let finish = null;             // of the running calculation: takes its result
  let isWorkerUsable = true;     // false: this browser gives the page no worker

  // Runs in the worker, not here: answers { name, values } with the result of that core function.
  function answerRequests() {
    const ownCore = createNavalCore();
    globalThis.onmessage = async ({ data }) => {
      const loadedCore = await ownCore;
      postMessage(loadedCore[data.name](...data.values));
    };
  }

  // The code of the worker comes from the loaded page and not from a file, because a page that was
  // opened by double click may not read other files. _scriptName is a name that the core expects.
  function startWorker() {
    workerUrl ??= URL.createObjectURL(new Blob(
      [`let _scriptName; const createNavalCore = ${createNavalCore}; (${answerRequests})();`],
      { type: "text/javascript" }));
    worker = new Worker(workerUrl);
  }

  function endWorker() {
    worker?.terminate();
    worker = null;
    finish = null;
  }

  function calculateInWorker(name, values) {
    clearTimeout(idleTimer);
    return new Promise((resolve, reject) => {
      if (!worker) startWorker();
      finish = resolve;
      worker.onmessage = ({ data }) => {
        finish = null;
        idleTimer = setTimeout(endWorker, IDLE_TIME_MS);
        resolve(data);
      };
      worker.onerror = (event) => {
        endWorker();
        reject(new Error(event.message));
      };
      worker.postMessage({ name, values });
    });
  }

  // On the page itself, after a pause in which the page can show that it calculates
  async function calculateHere(name, values) {
    let isStopped = false;
    finish = () => { isStopped = true; };
    await new Promise((resolve) => setTimeout(resolve, 30));
    if (isStopped) return null;
    finish = null;
    return core[name](...values);
  }

  return {
    // The result of core[name](...values), or null when stop() came first. One at a time.
    async calculate(name, ...values) {
      if (isWorkerUsable) {
        try {
          return await calculateInWorker(name, values);
        } catch (error) {
          console.warn("Calculating on the page itself:", error);
          isWorkerUsable = false;
        }
      }
      return calculateHere(name, values);
    },
    // Ends the running calculation, for example because its inputs are out of date.
    stop() {
      if (!finish) return;
      const finishNow = finish;
      endWorker();
      finishNow(null);
    },
  };
};
