// ===================================
// SETUP EVENTS
// ===================================

export function setupEvents(context) {


    // ===================================
    // DARK MODE
    // ===================================

    const savedTheme = localStorage.getItem("notez-theme");

    if (savedTheme === "dark") {

        document.body.classList.add("dark-mode");

        context.themeToggle.textContent = "☀";

    } else {

        context.themeToggle.textContent = "☾";

    }


    context.themeToggle.addEventListener("click", function () {

        document.body.classList.toggle("dark-mode");

        const isDarkMode =
            document.body.classList.contains("dark-mode");

        if (isDarkMode) {

            context.themeToggle.textContent = "☀";

            localStorage.setItem("notez-theme", "dark");

        } else {

            context.themeToggle.textContent = "☾";

            localStorage.setItem("notez-theme", "light");

        }

    });


    // ===================================
    // NEW NOTE BUTTON EVENTS
    // ===================================

    context.newNoteButton.addEventListener(
        "click",
        context.createNewNote
    );

    if (context.emptyNewNoteButton) {

        context.emptyNewNoteButton.addEventListener(
            "click",
            context.createNewNote
        );

    }


    // ===================================
    // SIDEBAR CLICK EVENTS
    // ===================================

    context.notesList.addEventListener("click", async function (event) {

        const clickedNote = event.target.closest(".note-item");

        if (!clickedNote) return;

        const noteId = Number(clickedNote.dataset.id);


        // PIN OR UNPIN

        if (event.target.closest(".pin-note")) {

            const noteToPin = context.notes.find(function (note) {
                return note.id === noteId;
            });

            if (!noteToPin) return;

            await context.flushPendingSave();

            const previousValue = noteToPin.pinned;

            noteToPin.pinned = !noteToPin.pinned;

            context.displayNotes(
                context.searchInput.value.trim(),
                context.searchResults || context.notes
            );

            try {

                const updatedNote =
                    await context.updateNoteInAPI(noteToPin);

                context.savedNoteStates.set(
                    noteToPin.id,
                    context.getNoteState(noteToPin)
                );

                if (updatedNote.updated_at) {
                    context.updateDate(updatedNote.updated_at);
                }

            } catch (error) {

                noteToPin.pinned = previousValue;

                context.displayNotes(
                    context.searchInput.value.trim(),
                    context.searchResults || context.notes
                );

                console.error(error);

                alert("Could not update pin status.");

            }

            return;

        }


        // DELETE NOTE

        if (event.target.closest(".delete-note")) {

            const confirmed = confirm(
                "Are you sure you want to delete this note?"
            );

            if (!confirmed) return;

            await context.flushPendingSave();

            try {

                await context.deleteNoteFromAPI(noteId);

                context.notes = context.notes.filter(function (note) {
                    return note.id !== noteId;
                });

                context.savedNoteStates.delete(noteId);

                if (context.searchResults !== null) {

                    context.searchResults =
                        context.searchResults.filter(function (note) {
                            return note.id !== noteId;
                        });

                }

                if (context.selectedNoteId === noteId) {

                    context.selectedNoteId = null;

                    if (context.notes.length > 0) {

                        const remainingNotes =
                            context.searchResults || context.notes;

                        if (remainingNotes.length > 0) {

                            await context.openNote(remainingNotes[0].id);

                        } else {

                            await context.openNote(context.notes[0].id);

                        }

                    } else {

                        context.titleInput.value = "";

                        context.isLoadingNote = true;

                        context.editor.commands.setContent("<p></p>", false);

                        context.isLoadingNote = false;

                        context.setNoteEditorEnabled(false);

                        context.setEmptyStateMode(true);

                        context.setSaveStatus(
                            "● No note selected",
                            ""
                        );

                        context.displayNotes(
                            context.searchInput.value.trim(),
                            context.searchResults || context.notes
                        );

                        context.updateToolbar();

                    }

                } else {

                    context.displayNotes(
                        context.searchInput.value.trim(),
                        context.searchResults || context.notes
                    );

                }

            } catch (error) {

                console.error(error);

                alert("Could not delete note.");

            }

            return;

        }


        // OPEN ANOTHER NOTE

        if (
            noteId === context.selectedNoteId ||
            context.isSwitchingNote
        ) {
            return;
        }

        context.isSwitchingNote = true;

        try {

            await context.openNote(noteId);

        } catch (error) {

            console.error("Could not switch notes:", error);

        } finally {

            context.isSwitchingNote = false;

        }

    });


    // ===================================
    // TITLE INPUT EVENT
    // ===================================

    context.titleInput.addEventListener("input", function () {

        context.saveCurrentNote();

    });


    // ===================================
    // FORMATTING TOOLBAR EVENTS
    // ===================================

    context.formatToolbar.addEventListener("mousedown", function (event) {

        if (event.target.closest("button")) {
            event.preventDefault();
        }

    });


    context.formatToolbar.addEventListener("click", function (event) {

        const button = event.target.closest("button");

        if (!button) return;

        if (
            context.selectedNoteId === null ||
            button.disabled
        ) {
            return;
        }

        const command = button.dataset.command;

        if (command === "bold") {

            context.editor.chain().focus().toggleBold().run();

        }

        else if (command === "italic") {

            context.editor.chain().focus().toggleItalic().run();

        }

        else if (command === "underline") {

            context.editor.chain().focus().toggleUnderline().run();

        }

        else if (command === "h1") {

            context.editor.chain().focus().toggleHeading({ level: 1 }).run();

        }

        else if (command === "h2") {

            context.editor.chain().focus().toggleHeading({ level: 2 }).run();

        }

        else if (command === "bulletList") {

            context.editor.chain().focus().toggleBulletList().run();

        }

        context.updateToolbar();

    });


    // ===================================
    // EXPORT MENU EVENTS
    // ===================================

    context.exportToggle.addEventListener("click", function (event) {

        event.stopPropagation();

        context.exportMenu.classList.toggle("show");

    });


    context.exportMenu.addEventListener("click", async function (event) {

        const button = event.target.closest("[data-export]");

        if (!button) return;

        const action = button.dataset.export;

        try {

            if (action === "current-txt") {

                await context.exportCurrentTXT();

            }

            else if (action === "current-pdf") {

                await context.exportCurrentPDF();

            }

            else if (action === "all-txt") {

                await context.exportAllTXT();

            }

            else if (action === "all-pdf") {

                await context.exportAllPDF();

            }

        } catch (error) {

            console.error(error);

            alert("Could not prepare your export.");

        }

        context.exportMenu.classList.remove("show");

    });


    document.addEventListener("click", function (event) {

        if (!event.target.closest(".export-container")) {

            context.exportMenu.classList.remove("show");

        }

    });


    // ===================================
    // SAVE BEFORE LEAVING
    // ===================================

    window.addEventListener("beforeunload", function () {

        clearTimeout(context.saveTimer);

        const selectedNote = context.notes.find(function (note) {
            return note.id === context.selectedNoteId;
        });

        if (!selectedNote) return;

        selectedNote.title = context.titleInput.value;

        selectedNote.content = context.editor.getHTML();

        const currentState = context.getNoteState(selectedNote);

        const hasChanges =
            context.savedNoteStates.get(selectedNote.id) !== currentState;

        if (!hasChanges) return;

        fetch(`${context.API_URL}/notes/${selectedNote.id}`, {

            method: "PUT",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({

                title: selectedNote.title,
                content: selectedNote.content,
                pinned: Boolean(selectedNote.pinned)

            }),

            keepalive: true

        })

        .then(function (response) {

            if (!response.ok) {
                throw new Error("Final save failed.");
            }

            return response.json();

        })

        .then(function (updatedNote) {

            if (hasChanges && updatedNote.updated_at) {
                context.updateDate(updatedNote.updated_at);
            }

        })

        .catch(function (error) {

            console.error("Final save failed:", error);

        });

    });

}