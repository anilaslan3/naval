"use strict";
// The pages of the PDF from the content of a file, see output_content.js. The preview shows the same pages.
globalThis.NavalWeb ??= {};

NavalWeb.printDocument = (() => {
  const content = NavalWeb.outputContent;
  const isError = ({ mark }) => mark === "error";

  function addTableOrText(flow, table, textWithoutRows) {
    if (table.rows.length > 0) {
      flow.addTable(table);
    } else {
      flow.addSubheading(table.title);
      flow.addParagraph(textWithoutRows);
    }
  }

  function addFirstPages(flow, document) {
    flow.addTitle(content.shownTitle(document.settings));
    flow.addValues({ title: "", values: content.titleBlock(document.settings), notes: [] });
    flow.addTable(content.mainResultsTable(document), 2);
    addTableOrText(flow, content.warningsTable(document), "None.");
    addTableOrText(flow, content.validationTable(document), "No method gave a result.");
  }

  function addGroups(flow, title, groups) {
    if (groups.length === 0) return;
    flow.addSubheading(title);
    groups.forEach(flow.addValues);
  }

  function addCalculation(flow, ship, calculation, settings) {
    const parts = settings.parts[calculation.id];
    const { method, messages, mainResults, changedValues, inputs, inputTables, results } = calculation;
    flow.startPage();
    flow.addHeading(`${content.calculationName(calculation.id)}, ${ship.name}`);
    if (method) flow.addParagraph(method);
    messages.filter(isError).forEach(flow.addMessage);  // why there is no result, also without the checks
    flow.addMainResults(mainResults);
    const validation = content.validationTableOf(calculation);
    if (validation.rows.length > 0) flow.addTable(validation);
    if (parts.inputs) {
      addGroups(flow, "Inputs", [...(changedValues ? [changedValues] : []), ...inputs]);
      inputTables.forEach((table) => flow.addTable(table));
    }
    if (parts.results) addGroups(flow, "Results", results);
    content.chosenGraphs(calculation, settings).forEach(flow.addGraph);
    content.chosenTables(calculation, settings).forEach((table) => flow.addTable(table));
    if (parts.checks) {
      flow.addSubheading("Checks and warnings");
      const others = messages.filter((message) => !isError(message));
      others.forEach(flow.addMessage);
      if (others.length === 0) flow.addParagraph("None.");
    }
  }

  // The pages, each as a list of shapes. See print_chart.js for the shapes and page_flow.js for the lengths.
  function makePages(document) {
    const { settings, ships } = document;
    const flow = NavalWeb.createPageFlow();
    addFirstPages(flow, document);
    for (const ship of ships) {
      flow.startPage();
      flow.addHeading(`Common, ${ship.name}`);
      flow.addParagraph("The values that every page uses.", true);
      ship.common.forEach(flow.addValues);
      for (const id of settings.calculations) {
        if (ship.calculations[id]) addCalculation(flow, ship, ship.calculations[id], settings);
      }
    }
    return flow.finish(content.shownTitle(settings), settings.revision);
  }

  return { makePages };
})();
