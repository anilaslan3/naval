"use strict";
// The Output page: a PDF or an Excel file of the calculations, with a preview.
globalThis.NavalWeb ??= {};

NavalWeb.createOutputPage = (core, store, app) => {
  const { element, button } = NavalWeb.html;
  const { shownTitle } = NavalWeb.outputContent;
  const { shownName } = NavalWeb.shipFields;
  const REFRESH_DELAY_MS = 200;        // the user may still be typing
  const FORGET_FILE_AFTER_MS = 60000;  // the browser has saved it by then

  const summary = element("p", { class: "muted output-summary" });
  const saveButton = button("", save, { class: "is-main" });
  const optionsColumn = element("section", { class: "column inputs-column", "aria-label": "Options" });
  const options = NavalWeb.createOutputOptions(optionsColumn, store, refreshSoon);
  const message = element("p", { class: "output-message", role: "status" });
  const printPreview = NavalWeb.createPrintPreview();
  const sheetPreview = NavalWeb.createSheetPreview();
  const previews = [message, printPreview.main, sheetPreview.main];
  const main = element("main", { class: "page output-page", id: "output-page", hidden: true },
    element("div", { class: "output-bar" }, element("h2", { class: "page-title" }, "Output"), summary, saveButton),
    optionsColumn, element("section", { class: "column graph-column", "aria-label": "Preview" }, ...previews));

  let reader = null;     // see calculation_reader.js. Made when the page is first shown
  let collector = null;  // see output_collector.js
  let timer = 0;
  let isSaving = false;

  // ----------------------------------------------------------------------- collect

  function refreshSoon() {
    showHeader();
    clearTimeout(timer);
    timer = setTimeout(() => refresh().catch(showProblem), REFRESH_DELAY_MS);
  }

  // Calculates what is still missing for the file. True when nothing is missing, false when something else was
  // chosen before the end.
  function refresh() {
    clearTimeout(timer);
    const { format, graphs, tables, calculations } = options.settings();
    const views = Object.fromEntries(app.pages.filter(({ forFiles }) => forFiles).map((page) => [page.id, NavalWeb.viewOfPage(page)]));
    const hasAll = tables === "all" || (format === "pdf" && graphs === "all");
    return collector.collect({ ships: options.ships(), openShipId: store.current().id, calculations, views,
      needsAllHeadings: hasAll || reader.showsAllHeadings("seakeeping", views.seakeeping) });
  }

  // For output_content.js
  const content = () => ({ settings: options.settings(), ships: collector.ships() });

  // -------------------------------------------------------------------------- show

  function showOnly(preview) {
    for (const each of previews) each.hidden = each !== preview;
  }
  function showMessage(text, isError = false) {
    message.textContent = text;
    message.classList.toggle("is-error", isError);
    showOnly(message);
  }

  function showContent() {
    showHeader();
    const { format, calculations } = options.settings();
    if (calculations.length === 0) {
      showMessage("No calculation is chosen. Choose at least one in the options.");
    } else if (collector.isCalculating()) {
      showMessage(`Calculating ${collector.runningText()} …`);
    } else if (format === "pdf") {
      showOnly(printPreview.main);
      printPreview.show(NavalWeb.printDocument.makePages(content()));
    } else {
      showOnly(sheetPreview.main);
      sheetPreview.show(NavalWeb.outputSheets.make(content()));
    }
  }

  function showProblem(error) {
    console.error(error);
    collector.stop();
    showMessage(`The file could not be made. ${error.message}`, true);
  }

  function showHeader() {
    const { format, calculations } = options.settings();
    const ships = options.ships();
    const isPdf = format === "pdf";
    const count = calculations.length;
    summary.textContent = [isPdf ? "PDF, A4" : "Excel", `${count} calculation${count === 1 ? "" : "s"}`,
      ships.length === 1 ? shownName(ships[0]) : `${ships.length} ships`].join(", ");
    saveButton.textContent = isSaving ? "Saving …" : isPdf ? "Save PDF" : "Save Excel";
    saveButton.disabled = count === 0 || isSaving;
    options.setLocked(isSaving);  // the file gets what was chosen at the click
    if (!main.hidden) app.showPhoneSummary([collector.isCalculating() ? "Calculating…" : summary.textContent]);
  }

  // -------------------------------------------------------------------------- save

  function download(file, name) {
    const address = URL.createObjectURL(file);
    const link = element("a", { href: address, download: name });
    document.body.append(link);  // some browsers need it in the page
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(address), FORGET_FILE_AFTER_MS);
  }

  async function save() {
    const settings = options.settings();
    const title = shownTitle(settings);
    const name = `${shownName(store.current())}, ${title}`.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").replace(/\s+/g, " ").trim();
    isSaving = true;
    showHeader();
    try {
      if (!await refresh()) return;
      const whole = { settings, ships: collector.ships() };
      if (settings.format === "pdf") {
        download(await NavalWeb.pdfFile.make(NavalWeb.printDocument.makePages(whole), title), `${name}.pdf`);
      } else {
        download(NavalWeb.excelFile.make(NavalWeb.outputSheets.make(whole), title), `${name}.xlsx`);
      }
    } catch (error) {
      showProblem(error);
    } finally {
      isSaving = false;
      showHeader();
    }
  }

  return {
    id: "output", title: "Output", main,
    phoneViews: { inputs: "Options", graph: "Preview" },
    show() {
      if (!collector) {
        reader = NavalWeb.createCalculationReader(core, app.createHiddenPages());
        collector = NavalWeb.createOutputCollector(reader, showContent);
        NavalWeb.printFont.loadForPreview().catch(console.error);  // the preview then has letters of the browser
      }
      options.show();
      showHeader();
      if (!isSaving) refresh().catch(showProblem);
    },
    // A file that is being saved is finished, also when the user goes to another page.
    hide() {
      clearTimeout(timer);
      if (!isSaving) collector.stop();
    },
  };
};
