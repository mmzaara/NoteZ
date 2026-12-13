// ===================================
// IMPORT PDF LIBRARY
// ===================================

import { jsPDF } from "https://esm.sh/jspdf@2.5.2";


// ===================================
// CREATE PDF MANAGER
// ===================================

export function createPDFManager(context) {


    // ===================================
    // PREPARE EXPORT
    // ===================================

    async function prepareExport() {

        await context.flushPendingSave();

    }


    // ===================================
    // CONVERT HTML TO TEXT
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
    // DOWNLOAD TEXT FILE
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
    // EXPORT CURRENT NOTE AS TXT
    // ===================================

    async function exportCurrentTXT() {

        await prepareExport();

        const note = context.notes.find(function (note) {
            return note.id === context.selectedNoteId;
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
    // EXPORT ALL NOTES AS TXT
    // ===================================

    async function exportAllTXT() {

        await prepareExport();

        if (context.notes.length === 0) {

            alert("There are no notes to export!");

            return;

        }

        let fileContent = "NOTEZ - MY NOTES\n\n";

        context.notes.forEach(function (note, index) {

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
    // ADD TEXT TO PDF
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
    // CREATE PDF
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
    // EXPORT CURRENT NOTE AS PDF
    // ===================================

    async function exportCurrentPDF() {

        await prepareExport();

        const note = context.notes.find(function (note) {
            return note.id === context.selectedNoteId;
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
    // EXPORT ALL NOTES AS PDF
    // ===================================

    async function exportAllPDF() {

        await prepareExport();

        if (context.notes.length === 0) {

            alert("There are no notes to export!");

            return;

        }

        exportPDF(context.notes, "NoteZ_All_Notes.pdf");

    }


    // ===================================
    // RETURN EXPORT FUNCTIONS
    // ===================================

    return {

        exportCurrentTXT,
        exportCurrentPDF,
        exportAllTXT,
        exportAllPDF

    };

}