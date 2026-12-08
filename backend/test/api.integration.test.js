import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { URL } from "node:url";
import test, { after, before } from "node:test";
import "dotenv/config";
import mongoose from "mongoose";

process.env.GROQ_API_KEY ||= "test-key";
process.env.GROQ_MODEL ||= "test-model";
// Keep integration tests hermetic: only the mocked Groq endpoint is used.
process.env.LLM_PROVIDER_ORDER ||= "groq";

const MONGO_URI = process.env.MONGO_URI_TEST || process.env.MONGO_URI;
const TEST_DATABASE = "text2visual_test";

function testDatabaseUri(uri) {
    const parsed = new URL(uri);
    parsed.pathname = `/${TEST_DATABASE}`;
    return parsed.toString();
}

const TEST_URI = process.env.MONGO_URI_TEST
    ? process.env.MONGO_URI_TEST
    : MONGO_URI
      ? testDatabaseUri(MONGO_URI)
      : null;

const originalFetch = globalThis.fetch;
const modelRequests = [];
let modelQueue = [];

function completion(content) {
    return new Response(
        JSON.stringify({
            id: "chatcmpl-integration",
            object: "chat.completion",
            created: 0,
            model: "test-model",
            choices: [
                {
                    index: 0,
                    message: { role: "assistant", content },
                    finish_reason: "stop",
                },
            ],
            usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
    );
}

function queueModel(...payloads) {
    modelQueue.push(
        ...payloads.map((payload) =>
            typeof payload === "string" ? payload : JSON.stringify(payload)
        )
    );
}

globalThis.fetch = async (url, options = {}) => {
    if (!String(url).startsWith("https://api.groq.com")) {
        return originalFetch(url, options);
    }

    modelRequests.push(JSON.parse(options.body));
    const next = modelQueue.shift();

    if (!next) {
        throw new Error("The integration test ran out of mocked model responses");
    }

    return completion(next);
};

const chart = {
    type: "chart",
    language: "en",
    title: "Quarterly Revenue",
    summary: "Revenue grew from Q1 to Q3 before dipping in Q4.",
    chart: {
        chartType: "bar",
        xLabel: "Quarter",
        yLabel: "Revenue (USD thousands)",
        series: [
            {
                name: "Revenue",
                data: [
                    { label: "Q1", value: 120 },
                    { label: "Q2", value: 150 },
                    { label: "Q3", value: 190 },
                    { label: "Q4", value: 170 },
                ],
            },
        ],
    },
};

const pie = {
    type: "chart",
    language: "en",
    title: "Revenue Mix",
    summary: "Q3 made up the largest share of revenue.",
    chart: {
        chartType: "pie",
        xLabel: "Quarter",
        yLabel: "Revenue",
        series: [
            {
                name: "Revenue",
                data: [
                    { label: "Q1", value: 120 },
                    { label: "Q2", value: 150 },
                    { label: "Q3", value: 190 },
                    { label: "Q4", value: 170 },
                ],
            },
        ],
    },
};

const hindiChart = {
    type: "chart",
    language: "hi",
    title: "त्रैमासिक बिक्री",
    summary: "पहली तिमाही से तीसरी तिमाही तक बिक्री बढ़ी।",
    chart: {
        chartType: "bar",
        xLabel: "तिमाही",
        yLabel: "बिक्री",
        series: [
            {
                name: "बिक्री",
                data: [
                    { label: "तिमाही 1", value: 120 },
                    { label: "तिमाही 2", value: 150 },
                ],
            },
        ],
    },
};

const textAnswer = {
    type: "text",
    language: "en",
    title: "No numeric data",
    summary: "The message does not contain numbers that can support a faithful table.",
};

const transactionDiagram = {
    type: "diagram",
    language: "en",
    title: "Transaction States",
    summary:
        "A transaction is active until it either commits or aborts. A rollback ends in the aborted state.",
    diagram: {
        diagramType: "state",
        mermaid:
            "stateDiagram-v2\n  [*] --> Active\n  Active --> Aborted: rollback completed\n  Active --> Committed: commit succeeds\n  Aborted --> [*]\n  Committed --> [*]",
    },
    practice: {
        title: "Rebuild the transaction state diagram",
        instructions:
            'The destination of the arrow labelled "rollback completed" is hidden. Choose the state a transaction reaches when that rollback completes.',
        connections: [
            {
                id: "rollback-completed",
                from: "Active",
                to: "Aborted",
                label: "rollback completed",
                evidence:
                    "A transaction that is rolled back moves to the aborted state, because its changes are undone rather than made permanent.",
                hint: "Rollback undoes the transaction's work. It does not make the changes permanent.",
                explanation:
                    "Rollback undoes the transaction's changes, so the transaction ends in the aborted state.",
            },
        ],
    },
};

const quizPayload = {
    language: "en",
    title: "Sorting Quiz",
    topic: "Sorting",
    questions: [
        {
            prompt: "What does bubble sort compare on each step?",
            options: ["Random pairs", "Adjacent pairs", "First and last", "Only the pivot"],
            correctIndex: 1,
            explanation: "Bubble sort compares adjacent pairs.",
            concept: "comparison",
        },
        {
            prompt: "What is the worst-case time complexity?",
            options: ["O(n)", "O(log n)", "O(n²)", "O(1)"],
            correctIndex: 2,
            explanation: "Repeated passes make bubble sort quadratic.",
            concept: "complexity",
        },
        {
            prompt: "When can bubble sort stop early?",
            options: ["After one comparison", "When a pass makes no swaps", "After sorting half", "Never"],
            correctIndex: 1,
            explanation: "A swap-free pass means the array is already ordered.",
            concept: "early exit",
        },
    ],
};

let server;
let baseUrl;
let Thread;
let Quiz;
let QuizAttempt;
let PracticeExercise;
let PracticeAttempt;
let mongoReady = false;
let skipReason = "";

async function request(path, { method = "GET", body } = {}) {
    const response = await originalFetch(`${baseUrl}${path}`, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json();

    return { status: response.status, data };
}

// Connect before the tests are declared so a missing database can be reported
// as a skip instead of a failed hook.
if (!TEST_URI) {
    skipReason = "MONGO_URI is not configured";
} else {
    try {
        await mongoose.connect(TEST_URI, {
            serverSelectionTimeoutMS: 8000,
        });
        mongoReady = true;
    } catch (error) {
        skipReason = `MongoDB is unavailable: ${error.message}`;
    }
}

if (mongoReady) {
    ({ default: Thread } = await import("../src/models/Thread.js"));
    ({ default: Quiz } = await import("../src/models/Quiz.js"));
    ({ default: QuizAttempt } = await import("../src/models/QuizAttempt.js"));
    ({ default: PracticeExercise } = await import(
        "../src/models/PracticeExercise.js"
    ));
    ({ default: PracticeAttempt } = await import(
        "../src/models/PracticeAttempt.js"
    ));
    const { default: app } = await import("../src/app.js");

    await Promise.all([
        Thread.deleteMany({}),
        Quiz.deleteMany({}),
        QuizAttempt.deleteMany({}),
        PracticeExercise.deleteMany({}),
        PracticeAttempt.deleteMany({}),
    ]);

    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
}

after(async () => {
    globalThis.fetch = originalFetch;

    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }

    if (mongoReady) {
        await Promise.all([
            Thread.deleteMany({}),
            Quiz.deleteMany({}),
            QuizAttempt.deleteMany({}),
            PracticeExercise.deleteMany({}),
            PracticeAttempt.deleteMany({}),
        ]);
        await mongoose.disconnect();
    }
});

function integrationTest(name, fn) {
    test(name, async (t) => {
        if (!mongoReady) {
            t.skip(skipReason);
            return;
        }

        modelQueue = [];
        modelRequests.length = 0;

        try {
            await fn(t);
        } finally {
            modelQueue = [];
        }
    });
}

integrationTest("rejects invalid chat requests before calling the model", async () => {
    const invalidBodies = [
        [{ message: "hello" }, /threadId is required/],
        [{ threadId: "x", message: "   " }, /message is required/],
        [{ threadId: "x", message: "hello", language: "ta" }, /language must be one of/],
        [{ threadId: "x", message: "hello", visualType: "map" }, /visualType must be one of/],
        [{ threadId: "x", message: "hello", diagramType: "sankey" }, /diagramType must be one of/],
        [
            { threadId: "x", message: "hello", diagramType: "flowchart" },
            /diagramType can only be used when visualType is diagram/,
        ],
        [{ threadId: "x", message: "a".repeat(40001) }, /at most 40000 characters/],
        [{ threadId: "x", message: "hello", context: 42 }, /context must be a string/],
        [
            { threadId: "x", message: "hello", context: "a".repeat(12001) },
            /context must be at most 12000 characters/,
        ],
    ];

    for (const [body, pattern] of invalidBodies) {
        const { status, data } = await request("/chat", { method: "POST", body });
        assert.equal(status, 400, JSON.stringify(body).slice(0, 80));
        assert.match(data.error, pattern);
    }

    assert.equal(modelRequests.length, 0);
});

integrationTest("stores a chart message and returns it from the thread endpoints", async () => {
    const threadId = `itest-chart-${randomUUID()}`;
    queueModel(chart);

    const created = await request("/chat", {
        method: "POST",
        body: { threadId, message: "Show quarterly revenue as a bar chart." },
    });

    assert.equal(created.status, 200);
    assert.equal(created.data.reply, chart.summary);
    assert.equal(created.data.model, "test-model");
    assert.deepEqual(created.data.visualization, chart);

    const list = await request("/threads");
    const summary = list.data.find((thread) => thread.threadId === threadId);

    assert.ok(summary, "thread should appear in the sidebar list");
    assert.equal(summary.messages.length, 2);
    assert.equal(summary.messages[1].visualization.type, "chart");

    const thread = await request(`/threads/${threadId}`);

    assert.equal(thread.status, 200);
    assert.equal(thread.data.messages.length, 2);
    assert.equal(thread.data.messages[0].role, "user");
    assert.equal(thread.data.messages[1].role, "assistant");
    assert.equal(thread.data.messages[1].content, chart.summary);
});

integrationTest("stores page sources for answers grounded in a document", async () => {
    const threadId = `itest-doc-${randomUUID()}`;
    const sources = [
        {
            documentId: "doc-1",
            fileName: "algorithms.pdf",
            page: 3,
            snippet: "Binary search halves the search space on each step.",
        },
    ];

    queueModel(textAnswer);

    const created = await request("/chat", {
        method: "POST",
        body: {
            threadId,
            message: "How does binary search work?",
            context:
                "[p. 3] Binary search halves the search space on each step.",
            sources,
        },
    });

    assert.equal(created.status, 200);
    assert.deepEqual(created.data.sources, sources);

    const modelRequest = modelRequests.at(-1);
    const userMessage = modelRequest.messages.at(-1);

    assert.match(userMessage.content, /\[p\. 3\]/);
    assert.match(userMessage.content, /How does binary search work\?/);

    const thread = await request(`/threads/${threadId}`);

    // The stored user message stays clean; the retrieved context is not saved.
    assert.equal(thread.data.messages[0].content, "How does binary search work?");
    assert.deepEqual(thread.data.messages[1].sources, sources);
});

integrationTest("sends prior visualization JSON back to the model for follow-ups", async () => {
    const threadId = `itest-followup-${randomUUID()}`;

    queueModel(chart);
    await request("/chat", {
        method: "POST",
        body: { threadId, message: "Chart quarterly revenue." },
    });

    queueModel(pie);
    const followUp = await request("/chat", {
        method: "POST",
        body: { threadId, message: "Make it a pie chart." },
    });

    assert.equal(followUp.status, 200);
    assert.equal(followUp.data.visualization.chart.chartType, "pie");

    const secondRequest = modelRequests.at(-1);
    const history = secondRequest.messages.slice(1);

    assert.deepEqual(
        history.map((message) => message.role),
        ["user", "assistant", "user"]
    );
    assert.deepEqual(JSON.parse(history[1].content), chart);
    assert.equal(history[2].content, "Make it a pie chart.");

    const thread = await request(`/threads/${threadId}`);
    assert.equal(thread.data.messages.length, 4);
});

integrationTest("honors a requested language", async () => {
    const threadId = `itest-hindi-${randomUUID()}`;
    queueModel(hindiChart);

    const { status, data } = await request("/chat", {
        method: "POST",
        body: { threadId, message: "दिखाओ", language: "hi" },
    });

    assert.equal(status, 200);
    assert.equal(data.visualization.language, "hi");
    assert.match(modelRequests[0].messages[0].content, /Hindi/);
});

integrationTest("retries a forced visual, then falls back to text", async () => {
    const threadId = `itest-table-${randomUUID()}`;
    queueModel(chart, chart, textAnswer);

    const { status, data } = await request("/chat", {
        method: "POST",
        body: { threadId, message: "Turn this sentence into a table.", visualType: "table" },
    });

    assert.equal(status, 200);
    assert.equal(data.visualization.type, "text");
    assert.equal(modelRequests.length, 3);
    assert.match(modelRequests[2].messages[0].content, /Explain only/);
});

integrationTest("returns 502 and keeps the user message when the model keeps failing", async () => {
    const threadId = `itest-failure-${randomUUID()}`;
    queueModel("not json", "still not json");

    const { status, data } = await request("/chat", {
        method: "POST",
        body: { threadId, message: "Explain entropy." },
    });

    assert.equal(status, 502);
    assert.match(data.error, /valid visualization/i);

    const thread = await request(`/threads/${threadId}`);
    assert.equal(thread.data.messages.length, 1);
    assert.equal(thread.data.messages[0].role, "user");

    const conflict = await request("/chat", {
        method: "POST",
        body: { threadId, message: "Different prompt.", retry: true },
    });

    assert.equal(conflict.status, 409);

    queueModel(textAnswer);
    const retried = await request("/chat", {
        method: "POST",
        body: { threadId, message: "Explain entropy.", retry: true },
    });

    assert.equal(retried.status, 200);

    const updated = await request(`/threads/${threadId}`);
    assert.deepEqual(
        updated.data.messages.map((message) => message.role),
        ["user", "assistant"]
    );
});

integrationTest("generates, grades, and aggregates a quiz without leaking answers", async () => {
    const threadId = `itest-quiz-${randomUUID()}`;
    const sessionId = "test-session-123";

    queueModel(textAnswer);
    await request("/chat", {
        method: "POST",
        body: { threadId, message: "Explain bubble sort." },
    });

    queueModel(quizPayload);
    const quizResponse = await request("/quiz", {
        method: "POST",
        body: { threadId, messageIndex: 1, sessionId, count: 3 },
    });

    assert.equal(quizResponse.status, 200);
    const { quiz } = quizResponse.data;

    assert.equal(quiz.questions.length, 3);
    assert.equal(quiz.questions[0].index, 0);
    assert.equal(quiz.questions[0].correctIndex, undefined);
    assert.equal(quiz.questions[0].explanation, undefined);
    assert.equal(quiz.language, "en");

    const reopened = await request(
        `/quiz/${quiz.quizId}?sessionId=${sessionId}`
    );

    assert.equal(reopened.status, 200);
    assert.equal(reopened.data.quiz.quizId, quiz.quizId);
    assert.equal(reopened.data.quiz.questions.length, 3);
    assert.equal(reopened.data.quiz.questions[0].correctIndex, undefined);
    assert.equal(reopened.data.quiz.questions[0].explanation, undefined);

    const wrongSession = await request(
        `/quiz/${quiz.quizId}?sessionId=someone-else`
    );

    assert.equal(wrongSession.status, 404);
    assert.equal(wrongSession.data.error, "quiz not found");

    const missingSession = await request(`/quiz/${quiz.quizId}`);

    assert.equal(missingSession.status, 400);

    const attempt = await request(`/quiz/${quiz.quizId}/attempt`, {
        method: "POST",
        body: { sessionId, answers: [1, 0, 1] },
    });

    assert.equal(attempt.status, 200);
    assert.equal(attempt.data.score, 2);
    assert.equal(attempt.data.total, 3);
    assert.equal(attempt.data.results[0].correct, true);
    assert.equal(attempt.data.results[1].correct, false);
    assert.equal(attempt.data.results[1].correctIndex, 2);
    assert.ok(attempt.data.results[0].explanation);

    const progress = await request(`/progress?sessionId=${sessionId}`);

    assert.equal(progress.status, 200);
    assert.equal(progress.data.totalAttempts, 1);
    assert.equal(progress.data.averagePercent, 67);
    assert.equal(progress.data.bestPercent, 67);
    assert.equal(progress.data.topics[0].topic, "Sorting");
    assert.equal(progress.data.recent[0].score, 2);
    assert.equal(progress.data.recent[0].quizId, quiz.quizId);
    assert.equal(progress.data.recent[0].threadId, threadId);
    assert.equal(progress.data.recent[0].messageIndex, 1);
    assert.deepEqual(
        progress.data.weakConcepts.map((concept) => concept.concept),
        ["complexity"]
    );
});

integrationTest("creates, grades, and reopens a diagram practice without leaking answers", async () => {
    const threadId = `itest-practice-${randomUUID()}`;
    const sessionId = `test-practice-${randomUUID()}`;
    const notes =
        "In a DBMS, a transaction moves through several states. A transaction that is rolled back moves to the aborted state, because its changes are undone rather than made permanent. Committed is the terminal state for a successful commit.";

    queueModel(transactionDiagram);
    const chat = await request("/chat", {
        method: "POST",
        body: { threadId, message: notes },
    });

    assert.equal(chat.status, 200);

    const created = await request("/practice", {
        method: "POST",
        body: { threadId, messageIndex: 1, sessionId },
    });

    assert.equal(created.status, 200);

    const practice = created.data.practice;

    assert.ok(practice.exerciseId);
    assert.equal(practice.connections.length, 1);
    assert.equal(practice.connections[0].id, "rollback-completed");
    assert.equal(practice.connections[0].fromLabel, "Active");
    assert.equal(practice.connections[0].label, "rollback completed");
    assert.equal(practice.connections[0].toId, undefined);
    assert.equal(practice.connections[0].evidence, undefined);
    assert.deepEqual(practice.maskedNodeIds, ["Aborted"]);

    const optionIds = practice.connections[0].options.map(
        (option) => option.id
    );

    assert.ok(optionIds.includes("Aborted"));
    assert.ok(optionIds.includes("Committed"));

    // Asking again must reuse the same exercise so a student can reopen it.
    const reopened = await request("/practice", {
        method: "POST",
        body: { threadId, messageIndex: 1, sessionId },
    });

    assert.equal(reopened.status, 200);
    assert.equal(
        reopened.data.practice.exerciseId,
        practice.exerciseId
    );

    const loaded = await request(`/practice/${practice.exerciseId}`);

    assert.equal(loaded.status, 200);
    assert.equal(loaded.data.practice.exerciseId, practice.exerciseId);
    assert.equal(loaded.data.practice.connections[0].toId, undefined);

    // The demo's wrong answer: choosing Committed after a rollback.
    const wrong = await request(
        `/practice/${practice.exerciseId}/attempt`,
        {
            method: "POST",
            body: {
                sessionId,
                connectionId: "rollback-completed",
                selectedOptionId: "Committed",
                usedHint: false,
            },
        }
    );

    assert.equal(wrong.status, 200);
    assert.equal(wrong.data.correct, false);
    assert.equal(wrong.data.correctOptionId, "Aborted");
    assert.equal(wrong.data.firstTry, false);
    assert.match(wrong.data.evidence, /aborted state/);
    assert.match(wrong.data.notesExcerpt, /aborted state/);
    assert.ok(wrong.data.notesExcerpt.length > wrong.data.evidence.length);

    const afterMiss = await request(`/progress?sessionId=${sessionId}`);

    assert.equal(afterMiss.status, 200);
    assert.equal(afterMiss.data.practice.totalAttempts, 1);
    assert.equal(afterMiss.data.practice.missedConnections.length, 1);
    assert.equal(
        afterMiss.data.practice.missedConnections[0].exerciseId,
        practice.exerciseId
    );
    assert.equal(
        afterMiss.data.practice.missedConnections[0].connectionId,
        "rollback-completed"
    );
    assert.equal(
        afterMiss.data.practice.missedConnections[0].lastCorrect,
        false
    );

    const correct = await request(
        `/practice/${practice.exerciseId}/attempt`,
        {
            method: "POST",
            body: {
                sessionId,
                connectionId: "rollback-completed",
                selectedOptionId: "Aborted",
                usedHint: false,
            },
        }
    );

    assert.equal(correct.status, 200);
    assert.equal(correct.data.correct, true);
    // A right answer after a wrong attempt is not a first try.
    assert.equal(correct.data.firstTry, false);
    assert.equal(correct.data.attemptNumber, 2);

    const afterFix = await request(`/progress?sessionId=${sessionId}`);

    assert.equal(afterFix.data.practice.correctConnections, 1);
    assert.equal(afterFix.data.practice.firstTryConnections, 0);
    assert.equal(afterFix.data.practice.accuracyPercent, 50);
    assert.equal(afterFix.data.practice.missedConnections.length, 0);
});

integrationTest("validates practice inputs", async () => {
    const noSession = await request("/practice", {
        method: "POST",
        body: { threadId: "missing" },
    });
    assert.equal(noSession.status, 400);

    const badIndex = await request("/practice", {
        method: "POST",
        body: {
            threadId: "missing",
            messageIndex: -1,
            sessionId: "practice-session",
        },
    });
    assert.equal(badIndex.status, 400);

    const missingExercise = await request(
        `/practice/${randomUUID()}`
    );
    assert.equal(missingExercise.status, 404);

    const missingAttempt = await request(
        `/practice/${randomUUID()}/attempt`,
        {
            method: "POST",
            body: {
                sessionId: "practice-session",
                selectedOptionId: "Aborted",
                usedHint: false,
            },
        }
    );
    assert.equal(missingAttempt.status, 404);
});

integrationTest("validates quiz and attempt inputs", async () => {
    const sessionId = "test-session-456";

    const tooFew = await request("/quiz", {
        method: "POST",
        body: { threadId: "missing", sessionId, count: 2 },
    });
    assert.equal(tooFew.status, 400);
    assert.match(tooFew.data.error, /between 3 and 5/);

    const noSession = await request("/quiz", {
        method: "POST",
        body: { threadId: "missing", count: 3 },
    });
    assert.equal(noSession.status, 400);

    const missingThread = await request("/quiz", {
        method: "POST",
        body: { threadId: `missing-${randomUUID()}`, sessionId, count: 3 },
    });
    assert.equal(missingThread.status, 404);

    const missingQuiz = await request(`/quiz/${randomUUID()}/attempt`, {
        method: "POST",
        body: { sessionId, answers: [0, 0, 0] },
    });
    assert.equal(missingQuiz.status, 404);

    const badProgress = await request("/progress");
    assert.equal(badProgress.status, 400);
});

integrationTest("deletes a thread", async () => {
    const threadId = `itest-delete-${randomUUID()}`;
    queueModel(chart);
    await request("/chat", {
        method: "POST",
        body: { threadId, message: "Show a chart." },
    });

    const deleted = await request(`/threads/${threadId}`, { method: "DELETE" });

    assert.equal(deleted.status, 200);
    assert.equal(deleted.data.success, true);

    const missing = await request(`/threads/${threadId}`);
    assert.equal(missing.status, 404);

    const again = await request(`/threads/${threadId}`, { method: "DELETE" });
    assert.equal(again.status, 404);
});

integrationTest("seeds example threads idempotently and exposes them over the API", async () => {
    const { buildThreadDocuments, seedHistory } = await import(
        "../scripts/seedHistory.js"
    );
    const expected = buildThreadDocuments().length;

    await Thread.deleteMany({});

    const first = await seedHistory({ reset: true, log: () => {} });
    assert.equal(first.documents.length, expected);
    assert.equal(await Thread.countDocuments({}), expected);

    // Running the seeder again must update in place instead of duplicating.
    await seedHistory({ log: () => {} });
    assert.equal(await Thread.countDocuments({}), expected);

    const list = await request("/threads");
    const demoThreads = list.data.filter((thread) => thread.threadId.startsWith("demo-"));

    assert.equal(demoThreads.length, expected);
    assert.ok(
        demoThreads.every(
            (thread) => Array.isArray(thread.messages) && thread.messages.length >= 2
        )
    );
    assert.equal(new Set(demoThreads.map((thread) => thread.threadId)).size, expected);

    const times = demoThreads.map((thread) => new Date(thread.updatedAt).getTime());
    assert.deepEqual(times, [...times].sort((a, b) => b - a));

    const stored = await Thread.findOne({ threadId: "demo-sales-line-to-pie" }).lean();
    assert.equal(stored.messages.length, 4);
    assert.equal(stored.messages[3].visualization.chart.chartType, "pie");
    assert.equal(stored.messages[3].content, stored.messages[3].visualization.summary);

    // The teacher demo must work from the seeded fixtures alone: study the
    // DBMS diagram, choose the wrong terminal state, and read the evidence.
    const dbms = await request("/practice", {
        method: "POST",
        body: {
            threadId: "demo-dbms-transaction-states",
            messageIndex: 1,
            sessionId: "demo-teacher-session",
        },
    });

    assert.equal(dbms.status, 200);
    assert.equal(
        dbms.data.practice.connections[0].id,
        "rollback-completed"
    );
    assert.deepEqual(dbms.data.practice.maskedNodeIds, ["Aborted"]);

    const wrong = await request(
        `/practice/${dbms.data.practice.exerciseId}/attempt`,
        {
            method: "POST",
            body: {
                sessionId: "demo-teacher-session",
                connectionId: "rollback-completed",
                selectedOptionId: "Committed",
                usedHint: false,
            },
        }
    );

    assert.equal(wrong.status, 200);
    assert.equal(wrong.data.correct, false);
    assert.equal(wrong.data.correctLabel, "Aborted");
    assert.match(wrong.data.notesExcerpt, /aborted state/);

    // The second subject needs only different notes and diagram data.
    const water = await request("/practice", {
        method: "POST",
        body: {
            threadId: "demo-water-cycle-diagram",
            messageIndex: 1,
            sessionId: "demo-teacher-session",
        },
    });

    assert.equal(water.status, 200);
    assert.equal(
        water.data.practice.connections[0].label,
        "droplets grow heavy"
    );
    assert.deepEqual(water.data.practice.maskedNodeIds, ["C"]);
});

if (!mongoReady) {
    test("API integration tests", { skip: skipReason || "MongoDB unavailable" }, () => {});
}
