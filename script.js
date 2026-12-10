
/* ===================================
   IMPORT LIBRARIES
=================================== */

import { Editor } from "https://esm.sh/@tiptap/core@2.11.5";
import StarterKit from "https://esm.sh/@tiptap/starter-kit@2.11.5";
import Underline from "https://esm.sh/@tiptap/extension-underline@2.11.5";
import Placeholder from "https://esm.sh/@tiptap/extension-placeholder@2.11.5";
import { jsPDF } from "https://esm.sh/jspdf@2.5.2";

console.log("NoteZ is running!");


// ===================================
// 1. BACKEND CONFIGURATION
// ===================================

const API_URL = "https://notez-y9fn.onrender.com";


// ===================================
// 2. SELECT HTML ELEMENTS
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

// Empty state elements
const editorContainer = document.querySelector(".editor");
const emptyNewNoteButton = document.querySelector(".empty-new-note");


// ===================================
// 3. STORE NOTES
// ===================================

let notes = [];

let selectedNoteId = null;

let saveTimer = null;

let isLoadingNote = false;

let isCreatingNote = false;

// Prevent simultaneous database updates
let saveQueue = Promise.resolve();

// Store the last successfully saved version of each note
const savedNoteStates = new Map();

// Search variables
let searchResults = null;

let searchTimer = null;

let searchRequestId = 0;


// ===================================
// 4. API FUNCTIONS
// ===================================

// GET ALL NOTES

async function getNotesFromAPI() {

    const response = await fetch(`${API_URL}/notes`);

    if (!response.ok) {
        throw new Error("Could not load notes.");
    }

    return await response.json();

}


// SEARCH NOTES

async function searchNotesInAPI(searchText) {

    const response = await fetch(
        `${API_URL}/notes/search?q=${encodeURIComponent(searchText)}`
    );

    if (!response.ok) {
        throw new Error("Could not search notes.");
    }

    return await response.json();

}


// CREATE NOTE

async function createNoteInAPI(note) {

    const response = await fetch(`${API_URL}/notes`, {

        method: "POST",

        headers: {
            "Content-Type": "application/json"
        },

        body: JSON.stringify({
            title: note.title,
            content: note.content,
            pinned: Boolean(note.pinned)
        })

    });

    if (!response.ok) {
        throw new Error("Could not create note.");
    }

    return await response.json();

}


// UPDATE NOTE

async function updateNoteInAPI(note) {

    const response = await fetch(
        `${API_URL}/notes/${note.id}`,
        {

            method: "PUT",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                title: note.title,
                content: note.content,
                pinned: Boolean(note.pinned)
            })

        }
    );

    if (!response.ok) {
        throw new Error("Could not update note.");
    }

    return await response.json();

}


// DELETE NOTE

async function deleteNoteFromAPI(id) {

    const response = await fetch(
        `${API_URL}/notes/${id}`,
        {
            method: "DELETE"
        }
    );

    if (!response.ok) {
        throw new Error("Could not delete note.");
    }

    return await response.json();

}


// ===================================
// 5. CONTENT CONVERSION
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
// 6. SAVE STATUS
// ===================================

function setSaveStatus(message, className) {

    saveStatus.textContent = message;

    saveStatus.className = "save-status " + className;

}


// ===================================
// 7. DISPLAY LAST NOTE ACTIVITY DATE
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


// Get the saved version of a note

function getNoteState(note) {

    return JSON.stringify({

        title: note.title,
        content: note.content,
        pinned: Boolean(note.pinned)

    });

}


// Restore the previous activity date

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
// 8. MIGRATE OLD LOCAL STORAGE NOTES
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

        // Avoid importing exact duplicates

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
// 9. DISPLAY NOTES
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

        const dateA = new Date(a.created_at || 0).getTime();
        const dateB = new Date(b.created_at || 0).getTime();

        const updatedA = new Date(
            a.updated_at || a.created_at || 0
        ).getTime();

        const updatedB = new Date(
            b.updated_at || b.created_at || 0
        ).getTime();


        // NEWEST FIRST

        if (sortType === "newest") {

            return dateB - dateA;

        }


        // OLDEST FIRST

        else if (sortType === "oldest") {

            return dateA - dateB;

        }


        // RECENTLY UPDATED

        else if (sortType === "updated") {

            return updatedB - updatedA;

        }


        // PINNED FIRST

        else if (sortType === "pinned") {

            const pinDifference =
                Number(Boolean(b.pinned)) -
                Number(Boolean(a.pinned));

            if (pinDifference !== 0) {

                return pinDifference;

            }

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
// 10. UPDATE SIDEBAR PREVIEW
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
// 11. TIPTAP EDITOR
// ===================================

const editor = new Editor({

    element: noteContent,

    // Start with editing disabled
    editable: false,

    extensions: [

        StarterKit,

        Underline,

        Placeholder.configure({

            placeholder: "Start writing your thoughts here..."

        })

    ],

    content: "<p></p>",

    onUpdate: function () {

        if (!isLoadingNote) {
            saveCurrentNote();
        }

        updateToolbar();

    },

    onSelectionUpdate: function () {
        updateToolbar();
    },

    onTransaction: function () {
        updateToolbar();
    }

});


// ===================================
// 12. ENABLE / DISABLE NOTE EDITOR
// ===================================

function setNoteEditorEnabled(enabled) {

    // Enable or disable the editor

    editor.setEditable(enabled);

    // Enable or disable title input

    titleInput.disabled = !enabled;

    // Enable or disable formatting buttons

    const buttons = formatToolbar.querySelectorAll("button");

    buttons.forEach(function (button) {

        button.disabled = !enabled;

    });

}


// Initially disable everything

setNoteEditorEnabled(false);


// ===================================
// 12.5 EMPTY STATE VISIBILITY
// ===================================

function setEmptyStateMode(enabled) {

    editorContainer.classList.toggle(
        "empty-state-mode",
        enabled
    );

}


// Initially show the welcome screen

setEmptyStateMode(true);


// ===================================
// 13. OPEN A NOTE
// ===================================

function openNote(id) {

    const selectedNote = notes.find(function (note) {
        return note.id === id;
    });

    if (!selectedNote) return;

    clearTimeout(saveTimer);

    selectedNoteId = id;

    // Hide welcome screen

    setEmptyStateMode(false);

    // Enable editing when a note is opened

    setNoteEditorEnabled(true);

    isLoadingNote = true;

    titleInput.value = selectedNote.title || "";

    editor.commands.setContent(
        selectedNote.content || "<p></p>",
        false
    );

    isLoadingNote = false;

    setSaveStatus("● All changes saved", "saved");

    displayNotes(searchInput.value.trim(), searchResults || notes);

    updateToolbar();

}


// ===================================
// 14. SAVE CURRENT NOTE
// ===================================

function saveCurrentNote() {

    const selectedNote = notes.find(function (note) {
        return note.id === selectedNoteId;
    });

    if (!selectedNote || isLoadingNote) return;

    selectedNote.title = titleInput.value;

    selectedNote.content = editor.getHTML();

    setSaveStatus("● Unsaved changes", "unsaved");

    clearTimeout(saveTimer);

    updateNotePreview(selectedNote);

    saveTimer = setTimeout(function () {

        saveNoteToBackend(selectedNote);

    }, 800);

}


// ===================================
// 15. SAVE NOTE TO BACKEND
// ===================================

function saveNoteToBackend(note) {

    const noteId = note.id;

    saveQueue = saveQueue.then(async function () {

        const latestNote = notes.find(function (item) {
            return item.id === noteId;
        });

        if (!latestNote) return;

        const currentState = getNoteState(latestNote);

        const hasChanges =
            savedNoteStates.get(noteId) !== currentState;

        try {

            const updatedNote = await updateNoteInAPI(latestNote);

            savedNoteStates.set(
                noteId,
                getNoteState(latestNote)
            );

            if (hasChanges && updatedNote.updated_at) {

                updateDate(updatedNote.updated_at);

            }

            if (selectedNoteId === noteId) {

                setSaveStatus("● All changes saved", "saved");

            }

        } catch (error) {

            console.error("Save error:", error);

            if (selectedNoteId === noteId) {

                setSaveStatus("● Save failed", "unsaved");

            }

        }

    });

    return saveQueue;

}


// ===================================
// 16. FLUSH PENDING SAVE
// ===================================

async function flushPendingSave() {

    clearTimeout(saveTimer);

    const selectedNote = notes.find(function (note) {
        return note.id === selectedNoteId;
    });

    if (!selectedNote) return;

    selectedNote.title = titleInput.value;

    selectedNote.content = editor.getHTML();

    updateNotePreview(selectedNote);

    await saveNoteToBackend(selectedNote);

    await saveQueue;

}


// ===================================
// 17. CREATE A NEW NOTE
// ===================================

async function createNewNote() {

    // Prevent duplicate note creation

    if (isCreatingNote) return;

    isCreatingNote = true;

    newNoteButton.disabled = true;

    if (emptyNewNoteButton) {
        emptyNewNoteButton.disabled = true;
    }

    try {

        // Save the current note before creating another

        await flushPendingSave();

        const newNote = await createNoteInAPI({

            title: "Untitled Note",
            content: "<p></p>",
            pinned: false

        });

        notes.unshift(newNote);

        savedNoteStates.set(
            newNote.id,
            getNoteState(newNote)
        );

        updateDate(newNote.created_at || newNote.updated_at);

        // Clear search

        clearTimeout(searchTimer);

        searchRequestId++;

        searchInput.value = "";

        searchResults = null;

        // Open the newly created note

        openNote(newNote.id);

        titleInput.focus();

    } catch (error) {

        console.error(error);

        alert("Could not create note. Check your backend.");

    } finally {

        isCreatingNote = false;

        newNoteButton.disabled = false;

        if (emptyNewNoteButton) {
            emptyNewNoteButton.disabled = false;
        }

    }

}


// Sidebar New Note button

newNoteButton.addEventListener("click", createNewNote);


// Empty-state Create New Note button

if (emptyNewNoteButton) {

    emptyNewNoteButton.addEventListener(
        "click",
        createNewNote
    );

}


// ===================================
// 18. SIDEBAR CLICK EVENTS
// ===================================

notesList.addEventListener("click", async function (event) {

    const clickedNote = event.target.closest(".note-item");

    if (!clickedNote) return;

    const noteId = Number(clickedNote.dataset.id);


    // PIN OR UNPIN

    if (event.target.closest(".pin-note")) {

        const noteToPin = notes.find(function (note) {
            return note.id === noteId;
        });

        if (!noteToPin) return;

        await flushPendingSave();

        const previousValue = noteToPin.pinned;

        noteToPin.pinned = !noteToPin.pinned;

        displayNotes(searchInput.value.trim(), searchResults || notes);

        try {

            const updatedNote = await updateNoteInAPI(noteToPin);

            savedNoteStates.set(
                noteToPin.id,
                getNoteState(noteToPin)
            );

            if (updatedNote.updated_at) {

                updateDate(updatedNote.updated_at);

            }

        } catch (error) {

            noteToPin.pinned = previousValue;

            displayNotes(searchInput.value.trim(), searchResults || notes);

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

        await flushPendingSave();

        try {

            await deleteNoteFromAPI(noteId);

            notes = notes.filter(function (note) {
                return note.id !== noteId;
            });

            savedNoteStates.delete(noteId);

            if (searchResults !== null) {

                searchResults = searchResults.filter(function (note) {
                    return note.id !== noteId;
                });

            }

            if (selectedNoteId === noteId) {

                selectedNoteId = null;

                if (notes.length > 0) {

                    const remainingNotes = searchResults || notes;

                    if (remainingNotes.length > 0) {

                        openNote(remainingNotes[0].id);

                    } else {

                        openNote(notes[0].id);

                    }

                } else {

                    titleInput.value = "";

                    isLoadingNote = true;

                    editor.commands.setContent("<p></p>", false);

                    isLoadingNote = false;

                    // Disable editor because no notes remain

                    setNoteEditorEnabled(false);

                    // Show welcome screen again

                    setEmptyStateMode(true);

                    setSaveStatus("● No note selected", "");

                    displayNotes(searchInput.value.trim(), searchResults || notes);

                    updateToolbar();

                }

            } else {

                displayNotes(searchInput.value.trim(), searchResults || notes);

            }

            // Deleting a note does NOT update the date

        } catch (error) {

            console.error(error);

            alert("Could not delete note.");

        }

        return;

    }


    // OPEN ANOTHER NOTE

    if (noteId === selectedNoteId) return;

    await flushPendingSave();

    openNote(noteId);

});


// ===================================
// 19. SAVE TITLE CHANGES
// ===================================

titleInput.addEventListener("input", function () {

    saveCurrentNote();

});


// ===================================
// 20. BACKEND SEARCH
// ===================================

searchInput.addEventListener("input", function () {

    const searchText = searchInput.value.trim();

    clearTimeout(searchTimer);

    const requestId = ++searchRequestId;


    // Empty search: show all notes

    if (!searchText) {

        searchResults = null;

        displayNotes();

        return;

    }


    // Wait until the user stops typing

    searchTimer = setTimeout(async function () {

        try {

            const results = await searchNotesInAPI(searchText);

            // Ignore outdated search responses

            if (requestId !== searchRequestId) {
                return;
            }

            // Use fresh backend results

            searchResults = results;

            displayNotes("", searchResults);

        } catch (error) {

            console.error("Search error:", error);

            if (requestId !== searchRequestId) {
                return;
            }

            // Fallback to local search

            searchResults = null;

            displayNotes(searchText, notes);

        }

    }, 300);

});


// ===================================
// 21. SORT NOTES
// ===================================

sortSelect.addEventListener("change", function () {

    displayNotes(
        searchInput.value.trim(),
        searchResults || notes
    );

});


// ===================================
// 22. UPDATE TOOLBAR APPEARANCE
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
// 23. FORMATTING TOOLBAR
// ===================================

formatToolbar.addEventListener("mousedown", function (event) {

    if (event.target.closest("button")) {
        event.preventDefault();
    }

});


formatToolbar.addEventListener("click", function (event) {

    const button = event.target.closest("button");

    if (!button) return;

    // Do nothing if no note is selected

    if (selectedNoteId === null || button.disabled) {
        return;
    }

    const command = button.dataset.command;

    if (command === "bold") {
        editor.chain().focus().toggleBold().run();
    }

    else if (command === "italic") {
        editor.chain().focus().toggleItalic().run();
    }

    else if (command === "underline") {
        editor.chain().focus().toggleUnderline().run();
    }

    else if (command === "h1") {
        editor.chain().focus().toggleHeading({ level: 1 }).run();
    }

    else if (command === "h2") {
        editor.chain().focus().toggleHeading({ level: 2 }).run();
    }

    else if (command === "bulletList") {
        editor.chain().focus().toggleBulletList().run();
    }

    updateToolbar();

});


// ===================================
// 24. DARK MODE
// ===================================

const savedTheme = localStorage.getItem("notez-theme");

if (savedTheme === "dark") {

    document.body.classList.add("dark-mode");

    themeToggle.textContent = "☀";

} else {

    themeToggle.textContent = "☾";

}


themeToggle.addEventListener("click", function () {

    document.body.classList.toggle("dark-mode");

    const isDarkMode = document.body.classList.contains("dark-mode");

    if (isDarkMode) {

        themeToggle.textContent = "☀";

        localStorage.setItem("notez-theme", "dark");

    } else {

        themeToggle.textContent = "☾";

        localStorage.setItem("notez-theme", "light");

    }

});


// ===================================
// 25. EXPORT: PREPARE NOTES
// ===================================

async function prepareExport() {

    await flushPendingSave();

}


// ===================================
// 26. EXPORT: CONVERT HTML TO TEXT
// ===================================

function getExportText(html) {

    const temporaryElement = document.createElement("div");

    temporaryElement.innerHTML = html || "";

    function extractText(element) {

        let result = "";

        element.childNodes.forEach(function (node) {

            if (node.nodeType === Node.TEXT_NODE) {

                result += node.textContent;

                return;

            }

            if (node.nodeType !== Node.ELEMENT_NODE) return;

            const tag = node.tagName.toLowerCase();

            if (tag === "br") {

                result += "\n";

                return;

            }

            if (tag === "li") {

                result += "- " + extractText(node).trim() + "\n";

                return;

            }

            const childText = extractText(node);

            if (["p", "h1", "h2", "h3", "div"].includes(tag)) {

                result += childText.trim() + "\n\n";

            } else {

                result += childText;

            }

        });

        return result;

    }

    return extractText(temporaryElement).trim();

}


// ===================================
// 27. EXPORT: DOWNLOAD TEXT FILE
// ===================================

function downloadTextFile(content, filename) {

    const blob = new Blob(
        [content],
        { type: "text/plain;charset=utf-8" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download = filename;

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);

    setTimeout(function () {

        URL.revokeObjectURL(url);

    }, 1000);

}


// ===================================
// 28. EXPORT: CURRENT NOTE AS TXT
// ===================================

async function exportCurrentTXT() {

    await prepareExport();

    const note = notes.find(function (note) {
        return note.id === selectedNoteId;
    });

    if (!note) {

        alert("Please select a note first!");

        return;

    }

    const title = note.title || "Untitled Note";

    const content = getExportText(note.content);

    const fileContent =
        title + "\n" +
        "================================\n\n" +
        content;

    downloadTextFile(
        fileContent,
        title.replace(/[\\/:\"*?<>|]/g, "_") + ".txt"
    );

}


// ===================================
// 29. EXPORT: ALL NOTES AS TXT
// ===================================

async function exportAllTXT() {

    await prepareExport();

    if (notes.length === 0) {

        alert("There are no notes to export!");

        return;

    }

    let fileContent = "NOTEZ - MY NOTES\n\n";

    notes.forEach(function (note, index) {

        fileContent +=
            "NOTE " + (index + 1) + "\n" +
            "================================\n" +
            (note.title || "Untitled Note") + "\n\n" +
            getExportText(note.content) +
            "\n\n\n";

    });

    downloadTextFile(fileContent, "NoteZ_All_Notes.txt");

}


// ===================================
// 30. EXPORT: ADD TEXT TO PDF
// ===================================

function addPDFText(doc, text, x, y, maxWidth, fontSize) {

    doc.setFontSize(fontSize);

    const lines = doc.splitTextToSize(
        text || " ",
        maxWidth
    );

    const lineHeight = fontSize * 0.55;

    lines.forEach(function (line) {

        if (y > 275) {

            doc.addPage();

            y = 20;

        }

        doc.text(line, x, y);

        y += lineHeight;

    });

    return y;

}


// ===================================
// 31. EXPORT: CREATE PDF
// ===================================

function exportPDF(notesToExport, filename) {

    const doc = new jsPDF();

    const pageWidth = doc.internal.pageSize.getWidth();

    const margin = 20;

    const maxWidth = pageWidth - margin * 2;

    let y = 25;

    notesToExport.forEach(function (note, index) {

        if (index > 0) {

            doc.addPage();

            y = 25;

        }

        const title = note.title || "Untitled Note";

        const content = getExportText(note.content);


        // NOTE TITLE

        doc.setTextColor(95, 76, 160);

        doc.setFont("helvetica", "bold");

        y = addPDFText(
            doc,
            title,
            margin,
            y,
            maxWidth,
            20
        );

        y += 4;


        // EXPORT DATE

        doc.setTextColor(145, 135, 165);

        doc.setFont("helvetica", "normal");

        y = addPDFText(
            doc,
            "Exported from NoteZ | " +
            new Date().toLocaleDateString("en-US", {
                timeZone: "Asia/Dhaka"
            }),
            margin,
            y,
            maxWidth,
            9
        );

        y += 5;


        // SEPARATOR

        doc.setDrawColor(190, 175, 230);

        doc.line(
            margin,
            y,
            pageWidth - margin,
            y
        );

        y += 12;


        // NOTE CONTENT

        doc.setTextColor(65, 60, 85);

        doc.setFont("helvetica", "normal");

        y = addPDFText(
            doc,
            content || "This note is empty.",
            margin,
            y,
            maxWidth,
            11
        );

    });

    doc.save(filename);

}


// ===================================
// 32. EXPORT: CURRENT NOTE AS PDF
// ===================================

async function exportCurrentPDF() {

    await prepareExport();

    const note = notes.find(function (note) {
        return note.id === selectedNoteId;
    });

    if (!note) {

        alert("Please select a note first!");

        return;

    }

    const filename =
        (note.title || "Untitled Note")
            .replace(/[\\/:\"*?<>|]/g, "_") + ".pdf";

    exportPDF([note], filename);

}


// ===================================
// 33. EXPORT: ALL NOTES AS PDF
// ===================================

async function exportAllPDF() {

    await prepareExport();

    if (notes.length === 0) {

        alert("There are no notes to export!");

        return;

    }

    exportPDF(notes, "NoteZ_All_Notes.pdf");

}


// ===================================
// 34. EXPORT MENU EVENTS
// ===================================

exportToggle.addEventListener("click", function (event) {

    event.stopPropagation();

    exportMenu.classList.toggle("show");

});


exportMenu.addEventListener("click", async function (event) {

    const button = event.target.closest("[data-export]");

    if (!button) return;

    const action = button.dataset.export;

    try {

        if (action === "current-txt") {

            await exportCurrentTXT();

        }

        else if (action === "current-pdf") {

            await exportCurrentPDF();

        }

        else if (action === "all-txt") {

            await exportAllTXT();

        }

        else if (action === "all-pdf") {

            await exportAllPDF();

        }

    } catch (error) {

        console.error(error);

        alert("Could not prepare your export.");

    }

    exportMenu.classList.remove("show");

});


document.addEventListener("click", function (event) {

    if (!event.target.closest(".export-container")) {

        exportMenu.classList.remove("show");

    }

});


// ===================================
// 35. INITIALIZE APPLICATION
// ===================================

async function initializeApp() {

    setSaveStatus("● Connecting...", "saving");

    try {

        // Load notes from the hosted database

        notes = await getNotesFromAPI();


        // Migrate old browser notes

        await migrateOldNotes();


        // Restore the last note activity date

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

            openNote(notes[0].id);

        } else {

            selectedNoteId = null;

            // Disable editor when there are no notes

            setNoteEditorEnabled(false);

            titleInput.value = "";

            isLoadingNote = true;

            editor.commands.setContent("<p></p>", false);

            isLoadingNote = false;

            // Show welcome screen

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
// 36. START APPLICATION
// ===================================

if (document.readyState === "loading") {

    document.addEventListener("DOMContentLoaded", initializeApp);

} else {

    initializeApp();

}


// ===================================
// 37. SAVE BEFORE LEAVING
// ===================================

window.addEventListener("beforeunload", function () {

    clearTimeout(saveTimer);

    const selectedNote = notes.find(function (note) {
        return note.id === selectedNoteId;
    });

    if (!selectedNote) return;

    selectedNote.title = titleInput.value;

    selectedNote.content = editor.getHTML();

    const currentState = getNoteState(selectedNote);

    const hasChanges =
        savedNoteStates.get(selectedNote.id) !== currentState;


    // Best-effort final save

    fetch(`${API_URL}/notes/${selectedNote.id}`, {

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

            updateDate(updatedNote.updated_at);

        }

    })

    .catch(function (error) {

        console.error("Final save failed:", error);

    });

});
