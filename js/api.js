
const STORAGE_KEY = "notez-notes";

// GET ALL NOTES
export async function getNotesFromAPI() {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
}

// SEARCH NOTES
export async function searchNotesInAPI(searchText) {
    const notes = await getNotesFromAPI();

    return notes.filter(function (note) {
        const title = (note.title || "").toLowerCase();
        const content = (note.content || "").toLowerCase();

        return (
            title.includes(searchText.toLowerCase()) ||
            content.includes(searchText.toLowerCase())
        );
    });
}

// CREATE NOTE
export async function createNoteInAPI(note) {
    const notes = await getNotesFromAPI();

    const now = new Date().toISOString();

    const newNote = {
        id: Date.now(),
        title: note.title || "Untitled Note",
        content: note.content || "<p></p>",
        pinned: Boolean(note.pinned),
        created_at: now,
        updated_at: now
    };

    notes.unshift(newNote);

    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));

    return newNote;
}

// UPDATE NOTE
export async function updateNoteInAPI(note) {
    const notes = await getNotesFromAPI();

    const index = notes.findIndex(function (item) {
        return item.id === note.id;
    });

    if (index === -1) {
        throw new Error("Could not find note.");
    }

    const updatedNote = {
        ...notes[index],
        title: note.title.trim() || "Untitled Note",
        content: note.content,
        pinned: Boolean(note.pinned),
        updated_at: new Date().toISOString()
    };

    notes[index] = updatedNote;

    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));

    return updatedNote;
}

// DELETE NOTE
export async function deleteNoteFromAPI(id) {
    const notes = await getNotesFromAPI();

    const updatedNotes = notes.filter(function (note) {
        return note.id !== id;
    });

    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedNotes));

    return { message: "Note deleted successfully." };
}
