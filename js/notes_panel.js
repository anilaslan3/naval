"use strict";
// The tab "Notes": what a module does, how to read its code, and how it was checked. These are the .md files of
// the modules (see web/tools/make_notes.mjs).
globalThis.NavalWeb ??= {};

// A site can be made without the notes. Then the pages have no such tab.
NavalWeb.hasNotes = () => NavalWeb.notesTexts !== undefined;

NavalWeb.createNotesPanel = (container) => {
  const { element, choiceBox } = NavalWeb.html;
  let notes = [];         // the notes that belong to the page: [{ id, text, module }]
  let chosenId = null;
  let shownModule = null;
  let onChosen = () => {};
  const content = element("div", { class: "notes-text" });

  function choose(id) {
    chosenId = id;
    showChosen();
    onChosen(id);
  }

  // Only when the user looks at it, because some notes are long.
  function showChosen() {
    if (container.hidden || notes.length === 0) return;
    const { module } = notes.find(({ id }) => id === chosenId);
    if (module === shownModule) return;
    shownModule = module;
    const text = NavalWeb.notesTexts[module];
    content.replaceChildren(...(text === undefined ? [element("p", {}, "The notes file is missing.")] : NavalWeb.notesText.elementsOf(text)));
  }

  return {
    showChosen,
    // module: the folder of the module below src/, for example "resistance/savitsky". id: when two notes have the
    // same module. The user chooses from a list when there is more than one.
    setNotes(newNotes, newChosenId = chosenId) {
      notes = newNotes.map(({ module, text, id = module }) => ({ module, text, id }));
      chosenId = notes.some(({ id }) => id === newChosenId) ? newChosenId : notes[0].id;
      container.replaceChildren(...(notes.length === 1 ? []
        : [element("label", { class: "titled" }, "Calculation", choiceBox(notes, chosenId, choose))]), content);
      showChosen();
    },
    onChosen(listener) { onChosen = listener; },
  };
};
