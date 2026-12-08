import assert from "node:assert/strict";
import test from "node:test";

import { getSessionId } from "./session.js";

function installWindow({ search = "", stored = null } = {}) {
    const values = new Map();

    if (stored !== null) {
        values.set("t2v.sessionId", stored);
    }

    const previous = globalThis.window;

    globalThis.window = {
        location: { search },
        localStorage: {
            getItem(key) {
                return values.has(key) ? values.get(key) : null;
            },
            setItem(key, value) {
                values.set(key, value);
            },
        },
    };

    return {
        values,
        restore() {
            globalThis.window = previous;
        },
    };
}

test("a session link overrides the stored session for that visit", () => {
    const browser = installWindow({
        search: "?session=demo-session",
        stored: "own-session",
    });

    try {
        assert.equal(getSessionId(), "demo-session");
        assert.equal(
            browser.values.get("t2v.sessionId"),
            "own-session",
            "the override must not replace the stored session"
        );
    } finally {
        browser.restore();
    }
});

test("a missing or invalid session link falls back to localStorage", () => {
    for (const search of ["", "?session=", "?session=%20", `?session=${"x".repeat(101)}`]) {
        const browser = installWindow({ search, stored: "stored-session" });

        try {
            assert.equal(getSessionId(), "stored-session", search);
        } finally {
            browser.restore();
        }
    }
});

test("the first visit creates and stores a session id", () => {
    const browser = installWindow();

    try {
        const sessionId = getSessionId();

        assert.ok(sessionId.length > 0);
        assert.ok(sessionId.length <= 100);
        assert.equal(browser.values.get("t2v.sessionId"), sessionId);
        assert.equal(getSessionId(), sessionId);
    } finally {
        browser.restore();
    }
});

test("storage failures fall back to an in-memory session id", () => {
    const previous = globalThis.window;

    globalThis.window = {
        location: { search: "" },
        localStorage: {
            getItem() {
                throw new Error("storage blocked");
            },
            setItem() {
                throw new Error("storage blocked");
            },
        },
    };

    try {
        const first = getSessionId();

        assert.ok(first.length > 0);
        assert.equal(getSessionId(), first);
    } finally {
        globalThis.window = previous;
    }
});
