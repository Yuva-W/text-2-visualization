import assert from "node:assert/strict";
import test from "node:test";
import {
    visualizationSchema,
    formatValidationError,
} from "../src/schemas/visualization.js";
import {
    exampleThreadIds,
    exampleThreads,
} from "../scripts/exampleThreads.js";
import { buildThreadDocuments } from "../scripts/seedHistory.js";

const documents = buildThreadDocuments(Date.UTC(2026, 0, 1));

function assistants(document) {
    return document.messages.filter((message) => message.role === "assistant");
}

test("seeds a broad set of example conversations", () => {
    assert.ok(
        exampleThreads.length >= 18,
        `expected at least 18 examples, found ${exampleThreads.length}`
    );
    assert.equal(new Set(exampleThreadIds).size, exampleThreadIds.length);
    assert.ok(exampleThreadIds.every((id) => id.startsWith("demo-")));
});

test("every example visualization passes the runtime schema", () => {
    for (const document of documents) {
        for (const message of assistants(document)) {
            const result = visualizationSchema.safeParse(message.visualization);

            assert.equal(
                result.success,
                true,
                `${document.threadId}: ${formatValidationError(result.error)}`
            );
        }
    }
});

test("covers every visual type and every diagram subtype", () => {
    const types = new Set();
    const diagramTypes = new Set();

    for (const document of documents) {
        for (const message of assistants(document)) {
            types.add(message.visualization.type);

            if (message.visualization.type === "diagram") {
                diagramTypes.add(message.visualization.diagram.diagramType);
            }
        }
    }

    assert.deepEqual(
        [...types].sort(),
        ["animation", "chart", "diagram", "table", "text"]
    );
    assert.deepEqual(
        [...diagramTypes].sort(),
        [
            "class",
            "er",
            "flowchart",
            "gantt",
            "journey",
            "mindmap",
            "sequence",
            "state",
            "timeline",
        ]
    );
});

test("covers English, Hindi, and Kannada with matching scripts", () => {
    const byLanguage = new Map();

    for (const document of documents) {
        for (const message of assistants(document)) {
            byLanguage.set(message.visualization.language, message.visualization);
        }
    }

    assert.deepEqual([...byLanguage.keys()].sort(), ["en", "hi", "kn"]);
    assert.match(byLanguage.get("hi").title, /[\u0900-\u097F]/);
    assert.match(byLanguage.get("kn").title, /[\u0C80-\u0CFF]/);
    assert.match(byLanguage.get("kn").table.rows[0][0], /[\u0C80-\u0CFF]/);
});

test("assistant content mirrors the stored visualization summary", () => {
    for (const document of documents) {
        for (const message of assistants(document)) {
            assert.equal(message.content, message.visualization.summary);
            assert.ok(message.content.length > 0);
        }
    }
});

test("conversations alternate user and assistant turns and include a follow-up", () => {
    for (const document of documents) {
        assert.equal(document.messages[0].role, "user");
        assert.ok(document.messages.length >= 2);

        document.messages.forEach((message, index) => {
            assert.equal(message.role, index % 2 === 0 ? "user" : "assistant");
        });
    }

    assert.ok(
        documents.some((document) => document.messages.length >= 4),
        "at least one thread should show a follow-up edit"
    );
});

test("timestamps are ordered so the sidebar shows newest first", () => {
    for (const document of documents) {
        assert.ok(document.createdAt <= document.updatedAt);
    }

    const newest = Math.max(...documents.map((document) => document.updatedAt));
    const oldest = Math.min(...documents.map((document) => document.updatedAt));

    assert.ok(newest > oldest);
});

test("seeding is deterministic for a fixed clock", () => {
    const first = buildThreadDocuments(Date.UTC(2026, 0, 1));
    const second = buildThreadDocuments(Date.UTC(2026, 0, 1));

    assert.deepEqual(first, second);
});
