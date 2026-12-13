// ===================================
// SEARCH AND SORT EVENTS
// ===================================

export function setupSearchEvents(context) {


    // ===================================
    // BACKEND SEARCH
    // ===================================

    context.searchInput.addEventListener("input", function () {

        const searchText = context.searchInput.value.trim();

        clearTimeout(context.searchTimer);

        const requestId = context.searchRequestId + 1;

        context.searchRequestId = requestId;

        if (!searchText) {

            context.searchResults = null;

            context.displayNotes();

            return;

        }

        context.searchTimer = setTimeout(async function () {

            try {

                const results = await context.searchNotesInAPI(searchText);

                if (requestId !== context.searchRequestId) {
                    return;
                }

                context.searchResults = results;

                context.displayNotes("", context.searchResults);

            } catch (error) {

                console.error("Search error:", error);

                if (requestId !== context.searchRequestId) {
                    return;
                }

                context.searchResults = null;

                context.displayNotes(searchText, context.notes);

            }

        }, 300);

    });


    // ===================================
    // SORT NOTES
    // ===================================

    context.sortSelect.addEventListener("change", function () {

        context.displayNotes(
            context.searchInput.value.trim(),
            context.searchResults || context.notes
        );

    });

}