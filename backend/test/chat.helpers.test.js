import assert from "node:assert/strict";
import test from "node:test";

// aiService needs provider config at request time, so provide a dummy key
// before loading the route module.
process.env.GROQ_API_KEY ||= "test-key";

const {
    applyDocumentContext,
    buildHistory,
    normalizeSources,
    truncateTitle,
} = await import("../src/routes/chat.js");

test("truncateTitle uses the first non-empty line and normalizes whitespace", () => {
    assert.equal(
        truncateTitle("\n   Explain   photosynthesis\nsecond line"),
        "Explain photosynthesis"
    );
});

test("truncateTitle shortens long prompts to 60 characters with an ellipsis", () => {
    const title = truncateTitle(
        "Create a detailed timeline of the main events of the French Revolution for a tenth grade class"
    );

    assert.ok(title.length <= 60);
    assert.ok(title.endsWith("…"));
});

test("truncateTitle labels a pasted code block", () => {
    assert.equal(
        truncateTitle("```python\nprint('hello')\n```"),
        "Code explanation"
    );
});

test("buildHistory keeps conversation order and sends assistant visualization JSON", () => {
    const history = buildHistory([
        { role: "user", content: "Show sales as a chart." },
        {
            role: "assistant",
            content: "Here is the chart.",
            visualization: {
                type: "chart",
                language: "en",
                title: "Sales",
                summary: "Here is the chart.",
            },
        },
    ]);

    assert.deepEqual(
        history.map((message) => message.role),
        ["user", "assistant"]
    );
    assert.equal(history[0].content, "Show sales as a chart.");
    assert.deepEqual(JSON.parse(history[1].content), {
        type: "chart",
        language: "en",
        title: "Sales",
        summary: "Here is the chart.",
    });
});

test("buildHistory caps the context at the newest 20 messages", () => {
    const messages = Array.from({ length: 30 }, (_, index) => ({
        role: index % 2 === 0 ? "user" : "assistant",
        content: `message ${index}`,
    }));

    const history = buildHistory(messages);

    assert.equal(history.length, 20);
    assert.equal(history[0].content, "message 10");
    assert.equal(history.at(-1).content, "message 29");
});

test("buildHistory respects the 80,000-character budget but keeps the newest message", () => {
    const messages = [
        { role: "user", content: "old" },
        { role: "assistant", content: "a".repeat(70000) },
        { role: "user", content: "b".repeat(15000) },
    ];

    const history = buildHistory(messages);

    // The newest message (15k) plus the previous one (70k) would exceed the
    // budget, so the loop stops before the assistant message.
    assert.equal(history.length, 1);
    assert.equal(history[0].role, "user");
    assert.equal(history[0].content.length, 15000);

    const oversizedNewest = buildHistory([
        { role: "user", content: "c".repeat(90000) },
    ]);

    assert.equal(oversizedNewest.length, 1);
    assert.equal(oversizedNewest[0].content.length, 90000);
});

test("buildHistory converts Mongoose-like visualization documents with toObject", () => {
    const history = buildHistory([
        {
            role: "assistant",
            content: "stored summary",
            visualization: {
                toObject: () => ({ type: "text", summary: "stored summary" }),
            },
        },
    ]);

    assert.deepEqual(JSON.parse(history[0].content), {
        type: "text",
        summary: "stored summary",
    });
});

test("applyDocumentContext enriches only the newest user turn", () => {
    const history = buildHistory([
        { role: "user", content: "What is binary search?" },
        {
            role: "assistant",
            content: "stored summary",
            visualization: { type: "text", summary: "stored summary" },
        },
        { role: "user", content: "How fast is it?" },
    ]);

    const enriched = applyDocumentContext(
        history,
        "[p. 3] Binary search halves the search space."
    );

    assert.equal(enriched.length, history.length);
    assert.deepEqual(enriched[0], history[0]);
    assert.match(enriched.at(-1).content, /\[p\. 3\]/);
    assert.match(enriched.at(-1).content, /How fast is it\?/);
    assert.equal(history.at(-1).content, "How fast is it?");
});

test("applyDocumentContext ignores empty context and assistant-only history", () => {
    const history = [{ role: "user", content: "hello" }];

    assert.equal(applyDocumentContext(history, ""), history);
    assert.equal(
        applyDocumentContext([{ role: "assistant", content: "hi" }], "x")[0]
            .content,
        "hi"
    );
});

test("normalizeSources keeps valid page citations and drops invalid ones", () => {
    const sources = normalizeSources([
        {
            documentId: "doc-1",
            fileName: "notes.pdf",
            page: "4",
            snippet: "  Binary   search is fast. ",
        },
        { page: 0, snippet: "bad page" },
        { page: 2, snippet: "   " },
        "not an object",
    ]);

    assert.deepEqual(sources, [
        {
            documentId: "doc-1",
            fileName: "notes.pdf",
            page: 4,
            snippet: "Binary search is fast.",
        },
    ]);
    assert.deepEqual(normalizeSources("nope"), []);
});
