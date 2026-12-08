export const PDF_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const PDF_MAX_PAGES = 200;
export const PDF_DOCUMENT_MAX_CHARS = 2_000_000;
export const PDF_MIN_IMPORT_CHARS = 100;

let pdfjsPromise = null;

export class PdfImportError extends Error {
    constructor(message) {
        super(message);
        this.name = "PdfImportError";
    }
}

export function formatFileSize(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function validatePdfFile(file) {
    if (!file) {
        throw new PdfImportError("Choose a PDF file first.");
    }

    const name = String(file.name || "");
    const type = String(file.type || "");

    if (!/\.pdf$/i.test(name) && type !== "application/pdf") {
        throw new PdfImportError("Only PDF files are supported.");
    }

    if (!Number.isFinite(file.size) || file.size <= 0) {
        throw new PdfImportError("The selected PDF is empty.");
    }

    if (file.size > PDF_MAX_FILE_BYTES) {
        throw new PdfImportError(
            `That PDF is too large. Choose a file under ${formatFileSize(
                PDF_MAX_FILE_BYTES
            )}.`
        );
    }
}

export function normalizePdfText(value) {
    return String(value || "")
        .replace(/\r\n?/g, "\n")
        .replace(/\t/g, " ")
        .replace(/[ \t]+\n/g, "\n")
        .replace(/[ \t]{2,}/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

function pageTextFromItems(items) {
    let text = "";

    for (const item of items || []) {
        const value = typeof item?.str === "string" ? item.str : "";

        text += value;

        if (item?.hasEOL) {
            text += "\n";
        } else if (value && !/\s$/.test(value)) {
            text += " ";
        }
    }

    return normalizePdfText(text);
}

function getPdfjs() {
    if (!pdfjsPromise) {
        pdfjsPromise = Promise.all([
            import("pdfjs-dist"),
            import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
        ])
            .then(([pdfjs, worker]) => {
                pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
                return pdfjs;
            })
            .catch((error) => {
                pdfjsPromise = null;
                throw error;
            });
    }

    return pdfjsPromise;
}

function toPdfImportError(error) {
    if (error instanceof PdfImportError) return error;

    const name = String(error?.name || "");
    const message = String(error?.message || "");

    if (name === "PasswordException" || /password/i.test(message)) {
        return new PdfImportError(
            "This PDF is password-protected. Remove the password and try again."
        );
    }

    if (
        name === "InvalidPDFException" ||
        /invalid pdf|structure/i.test(message)
    ) {
        return new PdfImportError(
            "This PDF could not be read. It may be corrupted or malformed."
        );
    }

    return new PdfImportError(
        "The PDF could not be read. Check that it is a valid, text-based PDF."
    );
}

// Extract every readable page for browser-side retrieval. The document is
// stored in IndexedDB and only relevant excerpts are sent to the model, so
// this does not clip to the chat message limit.
export async function extractPdfPages(
    file,
    {
        maxPages = PDF_MAX_PAGES,
        maxChars = PDF_DOCUMENT_MAX_CHARS,
        onProgress,
    } = {}
) {
    validatePdfFile(file);

    const pageLimit = Math.max(1, Math.floor(maxPages) || PDF_MAX_PAGES);
    const charLimit = Math.max(
        PDF_MIN_IMPORT_CHARS,
        Math.floor(maxChars) || PDF_DOCUMENT_MAX_CHARS
    );

    let pdfjs;
    let loadingTask = null;

    try {
        onProgress?.({ stage: "loading", page: 0, totalPages: 0 });

        try {
            pdfjs = await getPdfjs();
        } catch {
            throw new PdfImportError(
                "The PDF reader could not start. Reload the page and try again."
            );
        }

        const bytes = new Uint8Array(await file.arrayBuffer());
        loadingTask = pdfjs.getDocument({
            data: bytes,
            isEvalSupported: false,
        });
        const pdf = await loadingTask.promise;
        const pageCount = pdf.numPages;

        if (!pageCount) {
            throw new PdfImportError("This PDF does not contain any pages.");
        }

        const pagesToRead = Math.min(pageCount, pageLimit);
        const pages = [];
        let used = 0;
        let pagesRead = 0;
        let charLimitHit = false;

        for (let pageNumber = 1; pageNumber <= pagesToRead; pageNumber += 1) {
            onProgress?.({
                stage: "reading",
                page: pageNumber,
                totalPages: pagesToRead,
            });

            const page = await pdf.getPage(pageNumber);
            const content = await page.getTextContent();
            pagesRead = pageNumber;

            const pageText = pageTextFromItems(content.items);
            page.cleanup?.();

            if (!pageText) continue;

            const remaining = charLimit - used;

            if (remaining <= 0) {
                charLimitHit = true;
                break;
            }

            const text =
                pageText.length > remaining
                    ? pageText.slice(0, remaining)
                    : pageText;

            pages.push({ pageNumber, text });
            used += text.length;

            if (text.length < pageText.length) {
                charLimitHit = true;
                break;
            }
        }

        if (!pages.length) {
            throw new PdfImportError(
                "No selectable text was found. This looks like a scanned PDF; run OCR first or paste the text manually."
            );
        }

        const pageLimitHit = pagesToRead < pageCount;

        return {
            pages,
            pageCount,
            pagesRead,
            chars: used,
            truncated: charLimitHit || pageLimitHit,
            charLimitHit,
            pageLimitHit,
        };
    } catch (error) {
        throw toPdfImportError(error);
    } finally {
        if (loadingTask) {
            await loadingTask.destroy().catch(() => {});
        }
    }
}
