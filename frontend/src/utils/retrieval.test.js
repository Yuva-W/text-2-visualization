import test from "node:test";
import assert from "node:assert/strict";

import {
    buildContext,
    chunkPages,
    mergeDocumentChunks,
    rankChunks,
    selectDocumentContext,
    tokenize,
} from "./retrieval.js";

test("tokenize lowercases, keeps unicode terms, and drops stopwords", () => {
    assert.deepEqual(tokenize("How does the Binary Search work?"), [
        "binary",
        "search",
        "work",
    ]);
    assert.deepEqual(tokenize("क्विक सॉर्ट कैसे काम करता है"), [
        "क्विक",
        "सॉर्ट",
        "कैसे",
        "काम",
        "करता",
        "है",
    ]);
});

test("chunkPages keeps page numbers and covers the page text", () => {
    const text = `${"alpha beta gamma delta. ".repeat(40)}end`;
    const chunks = chunkPages([{ pageNumber: 4, text }], {
        maxChars: 240,
        overlapChars: 40,
    });

    assert.ok(chunks.length > 1);
    assert.ok(chunks.every((chunk) => chunk.page === 4));
    assert.ok(chunks.every((chunk) => chunk.text.length <= 240));
    assert.match(chunks[0].text, /^alpha/);
    assert.match(chunks.at(-1).text, /end$/);
});

test("chunkPages skips empty pages and tiny fragments", () => {
    const chunks = chunkPages([
        { pageNumber: 1, text: "   " },
        { pageNumber: 2, text: "short" },
        { pageNumber: 3, text: `${"meaningful sentence. ".repeat(20)}` },
    ]);

    assert.deepEqual(
        chunks.map((chunk) => chunk.page),
        [3]
    );
});

test("rankChunks puts the most relevant chunk first", () => {
    const chunks = [
        {
            id: "p1-c0",
            page: 1,
            text: "The water cycle describes evaporation and condensation.",
        },
        {
            id: "p2-c0",
            page: 2,
            text: "Quicksort partitions an array around a pivot element.",
        },
        {
            id: "p3-c0",
            page: 3,
            text: "Merge sort combines sorted halves using a merge step.",
        },
    ];

    const ranked = rankChunks(chunks, "How does quicksort choose its pivot?");

    assert.ok(ranked.length > 0);
    assert.equal(ranked[0].id, "p2-c0");
});

test("buildContext respects the character budget and lists page sources", () => {
    const chunks = Array.from({ length: 8 }, (_, index) => ({
        id: `p${index + 1}-c0`,
        page: index + 1,
        text: `Page ${index + 1} content. `.repeat(20),
    }));

    const result = buildContext(chunks, { maxChars: 400, maxChunks: 6 });

    assert.ok(result.context.length <= 400);
    assert.ok(result.chunks.length >= 1);
    assert.ok(result.sources.length >= 1);
    assert.equal(result.sources[0].page, 1);
    assert.ok(result.sources[0].snippet.length > 0);
});

test("selectDocumentContext samples pages for a summary request", () => {
    const chunks = Array.from({ length: 12 }, (_, index) => ({
        id: `p${index + 1}-c0`,
        page: index + 1,
        text: `Topic ${index + 1} appears here. `.repeat(8),
    }));

    const result = selectDocumentContext({
        chunks,
        query: "Summarize this document",
        maxChunks: 4,
    });

    const pages = result.chunks.map((chunk) => chunk.page);

    assert.equal(pages.length, 4);
    assert.deepEqual(pages, [1, 5, 8, 12]);
});

test("selectDocumentContext returns an empty result without chunks", () => {
    assert.deepEqual(selectDocumentContext({ chunks: [], query: "hi" }), {
        context: "",
        sources: [],
        chunks: [],
    });
});

test("mergeDocumentChunks adds document metadata to every chunk", () => {
    const merged = mergeDocumentChunks([
        {
            documentId: "doc-1",
            fileName: "notes.pdf",
            chunks: [{ id: "p1-c0", page: 1, text: "hello world" }],
        },
        {
            documentId: "doc-2",
            fileName: "more.pdf",
            chunks: [{ id: "p2-c0", page: 2, text: "again" }],
        },
    ]);

    assert.deepEqual(
        merged.map((chunk) => ({
            id: chunk.id,
            documentId: chunk.documentId,
            fileName: chunk.fileName,
        })),
        [
            { id: "p1-c0", documentId: "doc-1", fileName: "notes.pdf" },
            { id: "p2-c0", documentId: "doc-2", fileName: "more.pdf" },
        ]
    );
});
