const DB_NAME = "text2visual-documents";
const DB_VERSION = 1;
const STORE_NAME = "documents";
const THREAD_INDEX = "threadId";

// IndexedDB is available in every browser this app targets, but tests and
// private-mode edge cases should not crash. A small in-memory fallback keeps
// the feature usable for the current tab.
const memoryStore = new Map();

let dbPromise = null;

function hasIndexedDb() {
    return typeof indexedDB !== "undefined";
}

function openDb() {
    if (!hasIndexedDb()) {
        return Promise.reject(new Error("IndexedDB is not available"));
    }

    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = () => {
            const db = request.result;

            if (!db.objectStoreNames.contains(STORE_NAME)) {
                const store = db.createObjectStore(STORE_NAME, {
                    keyPath: "documentId",
                });
                store.createIndex(THREAD_INDEX, THREAD_INDEX, {
                    unique: false,
                });
            }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () =>
            reject(request.error || new Error("Could not open document store"));
    });

    return dbPromise;
}

function requestResult(request) {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () =>
            reject(request.error || new Error("Document store request failed"));
    });
}

function transactionDone(transaction) {
    return new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () =>
            reject(
                transaction.error ||
                    new Error("Document store transaction failed")
            );
        transaction.onabort = () =>
            reject(
                transaction.error ||
                    new Error("Document store transaction was aborted")
            );
    });
}

export async function saveDocument(record) {
    if (!record?.documentId) {
        throw new Error("A document id is required");
    }

    if (!hasIndexedDb()) {
        memoryStore.set(record.documentId, record);
        return record;
    }

    const db = await openDb();
    const transaction = db.transaction(STORE_NAME, "readwrite");

    transaction.objectStore(STORE_NAME).put(record);
    await transactionDone(transaction);

    return record;
}

export async function getDocumentsByThread(threadId) {
    if (!threadId) return [];

    if (!hasIndexedDb()) {
        return [...memoryStore.values()]
            .filter((record) => record.threadId === threadId)
            .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    }

    const db = await openDb();
    const transaction = db.transaction(STORE_NAME, "readonly");
    const store = transaction.objectStore(STORE_NAME);

    let request;

    try {
        request = store.index(THREAD_INDEX).getAll(threadId);
    } catch {
        request = store.getAll();
    }

    const records = await requestResult(request);
    await transactionDone(transaction);

    return (records || [])
        .filter((record) => record.threadId === threadId)
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}

export async function getDocument(documentId) {
    if (!documentId) return null;

    if (!hasIndexedDb()) {
        return memoryStore.get(documentId) || null;
    }

    const db = await openDb();
    const transaction = db.transaction(STORE_NAME, "readonly");
    const record = await requestResult(
        transaction.objectStore(STORE_NAME).get(documentId)
    );

    await transactionDone(transaction);

    return record || null;
}

export async function deleteDocument(documentId) {
    if (!documentId) return;

    if (!hasIndexedDb()) {
        memoryStore.delete(documentId);
        return;
    }

    const db = await openDb();
    const transaction = db.transaction(STORE_NAME, "readwrite");

    transaction.objectStore(STORE_NAME).delete(documentId);
    await transactionDone(transaction);
}

export async function deleteDocumentsByThread(threadId) {
    if (!threadId) return;

    if (!hasIndexedDb()) {
        for (const [id, record] of memoryStore.entries()) {
            if (record.threadId === threadId) memoryStore.delete(id);
        }
        return;
    }

    const records = await getDocumentsByThread(threadId);
    await Promise.all(records.map((record) => deleteDocument(record.documentId)));
}
