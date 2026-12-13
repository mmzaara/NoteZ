
export const API_URL = "https://notez-y9fn.onrender.com";

// GET ALL NOTES
export async function getNotesFromAPI() {
    const response = await fetch(`${API_URL}/notes`);

    if (!response.ok) {
        throw new Error("Could not load notes.");
    }

    return await response.json();
}

// SEARCH NOTES
export async function searchNotesInAPI(searchText) {
    const response = await fetch(
        `${API_URL}/notes/search?q=${encodeURIComponent(searchText)}`
    );

    if (!response.ok) {
        throw new Error("Could not search notes.");
    }

    return await response.json();
}

// CREATE NOTE
export async function createNoteInAPI(note) {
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
export async function updateNoteInAPI(note) {
    const title = note.title.trim() || "Untitled Note";

    const response = await fetch(`${API_URL}/notes/${note.id}`, {
        method: "PUT",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            title: title,
            content: note.content,
            pinned: Boolean(note.pinned)
        })
    });

    if (!response.ok) {
        const errorDetails = await response.json();

        console.error(
            "Backend update error:",
            JSON.stringify(errorDetails, null, 2)
        );

        throw new Error("Could not update note.");
    }

    return await response.json();
}

// DELETE NOTE
export async function deleteNoteFromAPI(id) {
    const response = await fetch(`${API_URL}/notes/${id}`, {
        method: "DELETE"
    });

    if (!response.ok) {
        throw new Error("Could not delete note.");
    }

    return await response.json();
}
