import test from "node:test";
import assert from "node:assert/strict";

import {
    deleteDocument,
    deleteDocumentsByThread,
    getDocument,
    getDocumentsByThread,
    saveDocument,
} from "./documentStore.js";

// Node has no IndexedDB, so these tests exercise the in-memory fallback the
// module uses when the browser cannot open a database.
delete globalThis.indexedDB;

function record(documentId, threadId, createdAt) {
    return {
        documentId,
        threadId,
        fileName: `${documentId}.pdf`,
        createdAt,
        pages: [{ pageNumber: 1, text: "hello" }],
        chunks: [{ id: "p1-c0", page: 1, text: "hello" }],
    };
}

test("documents are saved, listed by thread, and ordered by creation", async () => {
    await saveDocument(record("doc-2", "thread-a", 2));
    await saveDocument(record("doc-1", "thread-a", 1));
    await saveDocument(record("doc-3", "thread-b", 3));

    const threadA = await getDocumentsByThread("thread-a");

    assert.deepEqual(
        threadA.map((item) => item.documentId),
        ["doc-1", "doc-2"]
    );
    assert.deepEqual(
        (await getDocumentsByThread("thread-b")).map(
            (item) => item.documentId
        ),
        ["doc-3"]
    );
    assert.deepEqual(await getDocumentsByThread("missing"), []);
});

test("getDocument returns null for an unknown id", async () => {
    await saveDocument(record("doc-4", "thread-c", 4));

    assert.equal((await getDocument("doc-4")).fileName, "doc-4.pdf");
    assert.equal(await getDocument("unknown"), null);
});

test("deleteDocument removes only the requested document", async () => {
    await saveDocument(record("doc-5", "thread-d", 5));
    await saveDocument(record("doc-6", "thread-d", 6));

    await deleteDocument("doc-5");

    assert.deepEqual(
        (await getDocumentsByThread("thread-d")).map(
            (item) => item.documentId
        ),
        ["doc-6"]
    );
});

test("deleteDocumentsByThread removes every document in that thread", async () => {
    await saveDocument(record("doc-7", "thread-e", 7));
    await saveDocument(record("doc-8", "thread-e", 8));
    await saveDocument(record("doc-9", "thread-f", 9));

    await deleteDocumentsByThread("thread-e");

    assert.deepEqual(await getDocumentsByThread("thread-e"), []);
    assert.deepEqual(
        (await getDocumentsByThread("thread-f")).map(
            (item) => item.documentId
        ),
        ["doc-9"]
    );
});
