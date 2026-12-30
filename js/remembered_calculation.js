"use strict";
// A long calculation of the core that is not repeated for a request whose result is still known, for
// example when the user comes back to a page, takes a ship out of a comparison or makes a file.
globalThis.NavalWeb ??= {};

NavalWeb.createRememberedCalculation = (() => {
  const LARGEST_COUNT = 24;
  const known = {};  // name -> Map: request as text -> result, the last used one at the end

  // name: of a core function with one argument, the request. All calculations of one name share their results.
  return (core, name) => {
    const background = NavalWeb.createBackgroundCore(core);
    const results = (known[name] ??= new Map());

    return {
      // The result, or null when stop() came first. One at a time.
      async calculate(request) {
        const key = JSON.stringify(request);
        const result = results.get(key) ?? await background.calculate(name, request);
        if (result === null) return null;
        results.delete(key);
        results.set(key, result);
        if (results.size > LARGEST_COUNT) results.delete(results.keys().next().value);
        return result;
      },
      stop: () => background.stop(),
    };
  };
})();
