
import {
    createNoteInAPI,
    updateNoteInAPI
} from "./api.js";


export function createNotesManager(context) {

    // Prevent overlapping note-opening operations
    let isOpeningNote = false;


    // ===================================
    // OPEN AN EXISTING NOTE
    // ===================================

    async function openNote(id) {

        if (isOpeningNote) return;

        if (context.selectedNoteId === id) return;

        let selectedNote = context.notes.find(function (note) {
            return note.id === id;
        });

        if (!selectedNote) return;

        isOpeningNote = true;

        // Lock the editor while switching notes
        context.isLoadingNote = true;
        context.setNoteEditorEnabled(false);

        try {

            // Save the previous note before switching
            await flushPendingSave();

            // Find the note again after waiting
            selectedNote = context.notes.find(function (note) {
                return note.id === id;
            });

            if (!selectedNote) return;

            clearTimeout(context.saveTimer);

            // Change the selected note
            context.selectedNoteId = id;

            context.setEmptyStateMode(false);

            // Load the new note's content
            context.titleInput.value = selectedNote.title || "";

            context.editor.commands.setContent(
                selectedNote.content || "<p></p>",
                false
            );

            context.setSaveStatus(
                "● All changes saved",
                "saved"
            );

            context.displayNotes(
                context.searchInput.value.trim(),
                context.searchResults || context.notes
            );

            context.updateToolbar();

        } finally {

            // Unlock the editor after switching
            context.isLoadingNote = false;

            context.setNoteEditorEnabled(true);

            isOpeningNote = false;

        }

    }


    // ===================================
    // SAVE CURRENT NOTE
    // ===================================

    function saveCurrentNote() {

        if (context.isLoadingNote || context.isCreatingNote) {
            return;
        }

        const noteId = context.selectedNoteId;

        const selectedNote = context.notes.find(function (note) {
            return note.id === noteId;
        });

        if (!selectedNote) return;

        selectedNote.title = context.titleInput.value;
        selectedNote.content = context.editor.getHTML();

        context.setSaveStatus("● Unsaved changes", "unsaved");

        clearTimeout(context.saveTimer);

        context.updateNotePreview(selectedNote);

        context.saveTimer = setTimeout(function () {

            if (
                context.selectedNoteId !== noteId ||
                context.isCreatingNote ||
                context.isLoadingNote
            ) {
                return;
            }

            const latestNote = context.notes.find(function (note) {
                return note.id === noteId;
            });

            if (!latestNote) return;

            saveNoteToBackend(latestNote);

        }, 800);

    }


    // ===================================
    // SAVE NOTE TO BACKEND
    // ===================================

    function saveNoteToBackend(note) {

        const noteId = note.id;

        context.saveQueue = context.saveQueue.then(async function () {

            const latestNote = context.notes.find(function (item) {
                return item.id === noteId;
            });

            if (!latestNote) return;

            const noteSnapshot = {
                id: latestNote.id,
                title: latestNote.title,
                content: latestNote.content,
                pinned: Boolean(latestNote.pinned)
            };

            const currentState = context.getNoteState(noteSnapshot);

            if (
                context.savedNoteStates.get(noteId) === currentState
            ) {
                return;
            }

            try {

                const updatedNote = await updateNoteInAPI(noteSnapshot);

                context.savedNoteStates.set(noteId, currentState);

                latestNote.updated_at = updatedNote.updated_at;

                if (updatedNote.updated_at) {
                    context.updateDate(updatedNote.updated_at);
                }

                if (context.selectedNoteId === noteId) {
                    context.setSaveStatus(
                        "● All changes saved",
                        "saved"
                    );
                }

            } catch (error) {

                console.error("Save error:", error);

                if (context.selectedNoteId === noteId) {
                    context.setSaveStatus("● Save failed", "unsaved");
                }

            }

        });

        return context.saveQueue;

    }


    // ===================================
    // FLUSH PENDING SAVE
    // ===================================

    async function flushPendingSave() {

        clearTimeout(context.saveTimer);

        const noteId = context.selectedNoteId;

        const selectedNote = context.notes.find(function (note) {
            return note.id === noteId;
        });

        if (!selectedNote) {
            await context.saveQueue;
            return;
        }

        selectedNote.title = context.titleInput.value;
        selectedNote.content = context.editor.getHTML();

        context.updateNotePreview(selectedNote);

        await saveNoteToBackend(selectedNote);

        await context.saveQueue;

    }


    // ===================================
    // CREATE A NEW NOTE
    // ===================================

    async function createNewNote() {

        if (context.isCreatingNote) return;

        context.isCreatingNote = true;

        context.newNoteButton.disabled = true;

        if (context.emptyNewNoteButton) {
            context.emptyNewNoteButton.disabled = true;
        }

        clearTimeout(context.saveTimer);

        try {

            await flushPendingSave();

            const newNote = await createNoteInAPI({
                title: "Untitled Note",
                content: "<p></p>",
                pinned: false
            });

            context.notes.unshift(newNote);

            context.savedNoteStates.set(
                newNote.id,
                context.getNoteState(newNote)
            );

            context.updateDate(
                newNote.created_at || newNote.updated_at
            );

            clearTimeout(context.searchTimer);

            context.searchRequestId++;

            context.searchInput.value = "";

            context.searchResults = null;

           await openNote(newNote.id);

// Clear the title so the placeholder appears
context.titleInput.value = "";

// Clear the editor
context.editor.commands.setContent("<p></p>", false);

// Focus the title field
context.titleInput.focus();

        } catch (error) {

            console.error(error);

            alert("Could not create note. Check your backend.");

        } finally {

            context.isCreatingNote = false;

            context.newNoteButton.disabled = false;

            if (context.emptyNewNoteButton) {
                context.emptyNewNoteButton.disabled = false;
            }

        }

    }


    // ===================================
    // MAKE FUNCTIONS AVAILABLE TO SCRIPT.JS
    // ===================================

    return {
        openNote,
        saveCurrentNote,
        saveNoteToBackend,
        flushPendingSave,
        createNewNote
    };

}
