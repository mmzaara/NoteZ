
import { Editor } from "https://esm.sh/@tiptap/core@2.11.5";
import StarterKit from "https://esm.sh/@tiptap/starter-kit@2.11.5";
import Underline from "https://esm.sh/@tiptap/extension-underline@2.11.5";
import Placeholder from "https://esm.sh/@tiptap/extension-placeholder@2.11.5";

export function createNoteEditor(noteContent, updateToolbar, saveCurrentNote) {

    const editor = new Editor({

        element: noteContent,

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
            saveCurrentNote();
            updateToolbar();
        },

        onSelectionUpdate: function () {
            updateToolbar();
        },

        onTransaction: function () {
            updateToolbar();
        }

    });

    return editor;

}
