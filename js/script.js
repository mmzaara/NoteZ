// ===================================
// IMPORT MODULES
// ===================================

import { setupEvents } from "./events.js";
import { setupSearchEvents } from "./search.js";
import { createNotesManager } from "./notes.js";

import {
    API_URL,
    getNotesFromAPI,
    searchNotesInAPI,
    createNoteInAPI,
    updateNoteInAPI,
    deleteNoteFromAPI
} from "./api.js";

import { createNoteEditor } from "./editor.js";
import { createPDFManager } from "./pdf.js";

console.log("NoteZ is running!");


// ===================================
// SELECT HTML ELEMENTS
// ===================================

const newNoteButton = document.querySelector(".new-note");
const notesList = document.querySelector(".notes-list");
const titleInput = document.querySelector(".title-input");
const noteContent = document.querySelector(".note-content");
const searchInput = document.querySelector(".search-input");
const sortSelect = document.querySelector(".sort-select");
const saveStatus = document.querySelector(".save-status");
const formatToolbar = document.querySelector(".format-toolbar");

const themeToggle = document.querySelector("#themeToggle");
const exportToggle = document.querySelector("#exportToggle");
const exportMenu = document.querySelector("#exportMenu");

const dateElement = document.querySelector(".date");

const editorContainer = document.querySelector(".editor");
const emptyNewNoteButton = document.querySelector(".empty-new-note");


// ===================================
// STORE NOTES AND APP STATE
// ===================================

let notes = [];

let selectedNoteId = null;

let saveTimer = null;

let isLoadingNote = false;
let isCreatingNote = false;
let isSwitchingNote = false;

let saveQueue = Promise.resolve();

const savedNoteStates = new Map();

// Search state
let searchResults = null;
let searchTimer = null;
let searchRequestId = 0;


// ===================================
// CONTENT CONVERSION
// ===================================

function getPlainText(html) {

    const temporaryElement = document.createElement("div");

    temporaryElement.innerHTML = html || "";

    return temporaryElement.textContent || "";

}


function convertOldContent(content) {

    const temporaryElement = document.createElement("div");

    temporaryElement.textContent = content || "";

    return "<p>" +
        temporaryElement.innerHTML.replace(/\n/g, "<br>") +
        "</p>";

}


// ===================================
// SAVE STATUS
// ===================================

function setSaveStatus(message, className) {

    saveStatus.textContent = message;

    saveStatus.className = "save-status " + className;

}


// ===================================
// ACTIVITY DATE
// ===================================

function updateDate(timestamp) {

    if (!timestamp) return;

    const date = new Date(timestamp);

    const formattedDate = new Intl.DateTimeFormat("en-US", {

        weekday: "long",
        month: "long",
        day: "2-digit",
        year: "numeric",
        timeZone: "Asia/Dhaka"

    }).format(date);

    dateElement.textContent = formattedDate.toUpperCase();

    localStorage.setItem("notez-last-activity-date", timestamp);

}


// ===================================
// GET SAVED NOTE STATE
// ===================================

function getNoteState(note) {

    return JSON.stringify({

        title: note.title,
        content: note.content,
        pinned: Boolean(note.pinned)

    });

}


// ===================================
// RESTORE ACTIVITY DATE
// ===================================

function restoreLastActivityDate() {

    const savedDate = localStorage.getItem(
        "notez-last-activity-date"
    );

    if (savedDate) {

        updateDate(savedDate);

        return;

    }

    let latestDate = null;

    notes.forEach(function (note) {

        const noteDate = note.updated_at || note.created_at;

        if (
            noteDate &&
            (!latestDate || new Date(noteDate) > new Date(latestDate))
        ) {

            latestDate = noteDate;

        }

    });

    if (latestDate) {

        updateDate(latestDate);

    }

}


// ===================================
// MIGRATE OLD LOCAL STORAGE NOTES
// ===================================

async function migrateOldNotes() {

    const migrationKey = "notez-migrated-to-api";

    if (localStorage.getItem(migrationKey) === "true") {
        return;
    }

    let oldNotes = [];

    try {

        oldNotes = JSON.parse(
            localStorage.getItem("notes")
        ) || [];

    } catch (error) {

        console.error("Could not read old notes:", error);

    }

    if (!Array.isArray(oldNotes)) {
        oldNotes = [];
    }

    for (const oldNote of oldNotes) {

        const content = oldNote.contentIsHtml
            ? (oldNote.content || "<p></p>")
            : convertOldContent(oldNote.content);

        const title = oldNote.title || "Untitled Note";

        const alreadyExists = notes.some(function (serverNote) {

            return (
                serverNote.title === title &&
                serverNote.content === content &&
                Boolean(serverNote.pinned) === Boolean(oldNote.pinned)
            );

        });

        if (alreadyExists) {
            continue;
        }

        const migratedNote = await createNoteInAPI({

            title: title,
            content: content,
            pinned: Boolean(oldNote.pinned)

        });

        notes.push(migratedNote);

    }

    localStorage.setItem(migrationKey, "true");

}


// ===================================
// DISPLAY NOTES
// ===================================

function displayNotes(searchText = "", sourceNotes = notes) {

    notesList.innerHTML = "";

    const filteredNotes = sourceNotes.filter(function (note) {

        const plainText = getPlainText(note.content);

        return (

            (note.title || "")
                .toLowerCase()
                .includes(searchText.toLowerCase())

            ||

            plainText
                .toLowerCase()
                .includes(searchText.toLowerCase())

        );

    });

    // SORT NOTES

const sortType = sortSelect.value;

filteredNotes.sort(function (a, b) {

    // ALWAYS PUT PINNED NOTES FIRST

    const pinDifference =
        Number(Boolean(b.pinned)) -
        Number(Boolean(a.pinned));

    if (pinDifference !== 0) {
        return pinDifference;
    }

    const dateA = new Date(a.created_at || 0).getTime();
    const dateB = new Date(b.created_at || 0).getTime();

    const updatedA = new Date(
        a.updated_at || a.created_at || 0
    ).getTime();

    const updatedB = new Date(
        b.updated_at || b.created_at || 0
    ).getTime();

    if (sortType === "newest") {
        return dateB - dateA;
    }

    else if (sortType === "oldest") {
        return dateA - dateB;
    }

    else if (sortType === "updated") {
        return updatedB - updatedA;
    }

    else if (sortType === "pinned") {
        return dateB - dateA;
    }

});


    // CREATE NOTE ELEMENTS

    filteredNotes.forEach(function (note) {

        const noteElement = document.createElement("div");

        noteElement.classList.add("note-item");

        if (note.id === selectedNoteId) {
            noteElement.classList.add("active");
        }

        if (note.pinned) {
            noteElement.classList.add("pinned");
        }

        noteElement.innerHTML = `
            <span>✎</span>

            <div class="note-info">
                <h4></h4>
                <p></p>
            </div>

            <button class="pin-note" title="Pin note">📌</button>

            <button class="delete-note" title="Delete note">🗑</button>
        `;

        noteElement.querySelector("h4").textContent =
            note.title || "Untitled Note";

        const plainText = getPlainText(note.content);

        noteElement.querySelector("p").textContent =
            plainText.substring(0, 25) || "Empty note";

        noteElement.dataset.id = note.id;

        const pinButton = noteElement.querySelector(".pin-note");

        if (note.pinned) {

            pinButton.style.opacity = "1";
            pinButton.style.color = "#b69af5";
            pinButton.title = "Unpin note";

        }

        notesList.appendChild(noteElement);

    });

}


// ===================================
// UPDATE SIDEBAR PREVIEW
// ===================================

function updateNotePreview(note) {

    const noteElement = notesList.querySelector(
        `[data-id="${note.id}"]`
    );

    if (!noteElement) return;

    noteElement.querySelector("h4").textContent =
        note.title || "Untitled Note";

    const plainText = getPlainText(note.content);

    noteElement.querySelector("p").textContent =
        plainText.substring(0, 25) || "Empty note";

}


// ===================================
// ENABLE / DISABLE NOTE EDITOR
// ===================================

function setNoteEditorEnabled(enabled) {

    editor.setEditable(enabled);

    titleInput.disabled = !enabled;

    const buttons = formatToolbar.querySelectorAll("button");

    buttons.forEach(function (button) {

        button.disabled = !enabled;

    });

}


// ===================================
// EMPTY STATE VISIBILITY
// ===================================

function setEmptyStateMode(enabled) {

    editorContainer.classList.toggle(
        "empty-state-mode",
        enabled
    );

}


// ===================================
// UPDATE TOOLBAR APPEARANCE
// ===================================

function updateToolbar() {

    if (!editor || !formatToolbar) return;

    const buttons = formatToolbar.querySelectorAll("button");

    buttons.forEach(function (button) {

        const command = button.dataset.command;

        let active = false;

        if (command === "bold") {
            active = editor.isActive("bold");
        }

        else if (command === "italic") {
            active = editor.isActive("italic");
        }

        else if (command === "underline") {
            active = editor.isActive("underline");
        }

        else if (command === "h1") {
            active = editor.isActive("heading", { level: 1 });
        }

        else if (command === "h2") {
            active = editor.isActive("heading", { level: 2 });
        }

        else if (command === "bulletList") {
            active = editor.isActive("bulletList");
        }

        button.classList.toggle("active", active);

    });

}


// ===================================
// INITIALIZE TIPTAP EDITOR
// ===================================

let notesManager;

let editor = createNoteEditor(
    noteContent,
    updateToolbar,
    function () {

        if (notesManager) {
            notesManager.saveCurrentNote();
        }

    }
);


// ===================================
// INITIALIZE NOTES MANAGER
// ===================================

notesManager = createNotesManager({

    get notes() { return notes; },

    get selectedNoteId() { return selectedNoteId; },
    set selectedNoteId(value) { selectedNoteId = value; },

    get saveTimer() { return saveTimer; },
    set saveTimer(value) { saveTimer = value; },

    get isLoadingNote() { return isLoadingNote; },
    set isLoadingNote(value) { isLoadingNote = value; },

    get isCreatingNote() { return isCreatingNote; },
    set isCreatingNote(value) { isCreatingNote = value; },

    get saveQueue() { return saveQueue; },
    set saveQueue(value) { saveQueue = value; },

    get savedNoteStates() { return savedNoteStates; },

    get searchResults() { return searchResults; },
    set searchResults(value) { searchResults = value; },

    get searchTimer() { return searchTimer; },
    set searchTimer(value) { searchTimer = value; },

    get searchRequestId() { return searchRequestId; },
    set searchRequestId(value) { searchRequestId = value; },

    get editor() { return editor; },

    titleInput,
    searchInput,
    newNoteButton,
    emptyNewNoteButton,

    setEmptyStateMode,
    setNoteEditorEnabled,
    setSaveStatus,
    displayNotes,
    updateToolbar,
    updateNotePreview,
    updateDate,
    getNoteState

});


const {
    openNote,
    saveCurrentNote,
    flushPendingSave,
    createNewNote
} = notesManager;


// ===================================
// INITIALIZE PDF MANAGER
// ===================================

const pdfManager = createPDFManager({

    get notes() {
        return notes;
    },

    get selectedNoteId() {
        return selectedNoteId;
    },

    flushPendingSave

});


// ===================================
// SETUP SEARCH EVENTS
// ===================================

setupSearchEvents({

    searchInput,
    sortSelect,

    get notes() {
        return notes;
    },

    get searchResults() {
        return searchResults;
    },

    set searchResults(value) {
        searchResults = value;
    },

    get searchTimer() {
        return searchTimer;
    },

    set searchTimer(value) {
        searchTimer = value;
    },

    get searchRequestId() {
        return searchRequestId;
    },

    set searchRequestId(value) {
        searchRequestId = value;
    },

    searchNotesInAPI,
    displayNotes

});


// ===================================
// SETUP ALL OTHER EVENTS
// ===================================

setupEvents({

    // NEW NOTE
    newNoteButton,
    emptyNewNoteButton,
    createNewNote,

    // SIDEBAR
    notesList,

    get notes() {
        return notes;
    },

    set notes(value) {
        notes = value;
    },

    get selectedNoteId() {
        return selectedNoteId;
    },

    set selectedNoteId(value) {
        selectedNoteId = value;
    },

    get isLoadingNote() {
        return isLoadingNote;
    },

    set isLoadingNote(value) {
        isLoadingNote = value;
    },

    get isSwitchingNote() {
        return isSwitchingNote;
    },

    set isSwitchingNote(value) {
        isSwitchingNote = value;
    },

    get saveTimer() {
        return saveTimer;
    },

    savedNoteStates,

    get searchResults() {
        return searchResults;
    },

    set searchResults(value) {
        searchResults = value;
    },

    // INPUTS AND EDITOR
    searchInput,
    titleInput,
    formatToolbar,
    themeToggle,
    editor,

    // EXPORT
    exportToggle,
    exportMenu,
    exportCurrentTXT: pdfManager.exportCurrentTXT,
    exportCurrentPDF: pdfManager.exportCurrentPDF,
    exportAllTXT: pdfManager.exportAllTXT,
    exportAllPDF: pdfManager.exportAllPDF,

    // NOTE FUNCTIONS
    flushPendingSave,
    saveCurrentNote,
    openNote,

    // API FUNCTIONS
    API_URL,
    updateNoteInAPI,
    deleteNoteFromAPI,

    // HELPER FUNCTIONS
    getNoteState,
    updateDate,
    displayNotes,
    updateToolbar,
    setNoteEditorEnabled,
    setEmptyStateMode,
    setSaveStatus

});


// ===================================
// INITIALIZE APPLICATION
// ===================================

async function initializeApp() {

    setSaveStatus("● Connecting...", "saving");

    try {

        // Load notes from hosted database
        notes = await getNotesFromAPI();

        // Migrate old browser notes
        await migrateOldNotes();

        // Restore activity date
        restoreLastActivityDate();

        // Remember saved versions
        notes.forEach(function (note) {

            savedNoteStates.set(
                note.id,
                getNoteState(note)
            );

        });

        // Sort newest notes first
        notes.sort(function (a, b) {
            return b.id - a.id;
        });

        displayNotes();

        if (notes.length > 0) {

            await openNote(notes[0].id);

        } else {

            selectedNoteId = null;

            setNoteEditorEnabled(false);

            titleInput.value = "";

            isLoadingNote = true;

            editor.commands.setContent("<p></p>", false);

            isLoadingNote = false;

            setEmptyStateMode(true);

            setSaveStatus("● No note selected", "");

        }

        updateToolbar();

    } catch (error) {

        console.error("Backend connection error:", error);

        setSaveStatus("● Backend connection failed", "unsaved");

        alert(
            "Could not connect to NoteZ backend!\n\n" +
            "Please check your internet connection and try again."
        );

    }

}


// ===================================
// START APPLICATION
// ===================================

if (document.readyState === "loading") {

    document.addEventListener("DOMContentLoaded", initializeApp);

} else {

    initializeApp();

}