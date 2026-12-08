import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import {
    clearHistory,
    createPractice,
    deleteThread,
    generateQuiz,
    getQuiz,
    getPractice,
    getProgress,
    getThread,
    getThreads,
    prepareStudyReview,
    sendMessage,
    submitPracticeAttempt,
    submitQuiz,
} from "./api.js";

const originalFetch = globalThis.fetch;
const calls = [];

function jsonResponse(data, { ok = true, status = 200 } = {}) {
    return {
        ok,
        status,
        json: async () => data,
    };
}

function mockFetch(data, options) {
    globalThis.fetch = async (url, init = {}) => {
        calls.push({
            url: String(url),
            method: init.method || "GET",
            headers: init.headers,
            body: init.body ? JSON.parse(init.body) : undefined,
        });

        return jsonResponse(data, options);
    };
}

afterEach(() => {
    globalThis.fetch = originalFetch;
    calls.length = 0;
});

test("getThreads fetches the thread list", async () => {
    mockFetch([{ threadId: "a" }, { threadId: "b" }]);

    const data = await getThreads();

    assert.equal(data.length, 2);
    assert.equal(calls[0].url, "/threads");
    assert.equal(calls[0].method, "GET");
});

test("getThreads surfaces the backend error message", async () => {
    mockFetch({ error: "database offline" }, { ok: false, status: 500 });

    await assert.rejects(() => getThreads(), /database offline/);
});

test("getThread requests one thread", async () => {
    mockFetch({ threadId: "abc", messages: [] });

    const data = await getThread("abc");

    assert.equal(data.threadId, "abc");
    assert.equal(calls[0].url, "/threads/abc");
});

test("deleteThread sends DELETE", async () => {
    mockFetch({ success: true });

    await deleteThread("abc");

    assert.equal(calls[0].url, "/threads/abc");
    assert.equal(calls[0].method, "DELETE");
});

test("sendMessage posts defaults and options", async () => {
    mockFetch({ reply: "ok", visualization: { type: "text" } });

    await sendMessage("thread-1", "hello");
    await sendMessage("thread-1", "hello", "hi", {
        visualType: "diagram",
        diagramType: "timeline",
        context: "[p. 2] Example excerpt",
        sources: [
            {
                documentId: "doc-1",
                fileName: "notes.pdf",
                page: 2,
                snippet: "Example excerpt",
            },
        ],
    });

    assert.equal(calls[0].url, "/chat");
    assert.equal(calls[0].method, "POST");
    assert.equal(calls[0].headers["Content-Type"], "application/json");
    assert.deepEqual(calls[0].body, {
        threadId: "thread-1",
        message: "hello",
        language: "auto",
        visualType: "auto",
        diagramType: "auto",
        context: "",
        sources: [],
    });
    assert.deepEqual(calls[1].body, {
        threadId: "thread-1",
        message: "hello",
        language: "hi",
        visualType: "diagram",
        diagramType: "timeline",
        context: "[p. 2] Example excerpt",
        sources: [
            {
                documentId: "doc-1",
                fileName: "notes.pdf",
                page: 2,
                snippet: "Example excerpt",
            },
        ],
    });
});

test("sendMessage rejects an unsuccessful response", async () => {
    mockFetch({ error: "model unavailable" }, { ok: false, status: 502 });

    await assert.rejects(
        () => sendMessage("t", "hi"),
        (error) => /model unavailable/.test(error.message) && error.status === 502
    );
});

test("sendMessage exposes retryAfter from a rate-limit response", async () => {
    mockFetch(
        { error: "all models are rate-limited", retryAfter: 30 },
        { ok: false, status: 429 }
    );

    await assert.rejects(
        () => sendMessage("t", "hi"),
        (error) =>
            /rate-limited/.test(error.message) &&
            error.retryAfter === 30 &&
            error.status === 429
    );
});

test("sendMessage marks a retry so the saved prompt is reused", async () => {
    mockFetch({ reply: "ok", visualization: { type: "text" } });

    await sendMessage("t", "hi", "auto", { retry: true });

    assert.equal(calls[0].body.retry, true);
    assert.equal(calls[0].body.message, "hi");
});

test("generateQuiz sends the quiz context", async () => {
    mockFetch({ quiz: { quizId: "q1" } });

    const data = await generateQuiz({
        threadId: "t1",
        messageIndex: 3,
        sessionId: "s1",
        language: "kn",
        count: 5,
    });

    assert.equal(data.quiz.quizId, "q1");
    assert.equal(calls[0].url, "/quiz");
    assert.deepEqual(calls[0].body, {
        threadId: "t1",
        messageIndex: 3,
        sessionId: "s1",
        language: "kn",
        count: 5,
    });
});

test("generateQuiz applies defaults", async () => {
    mockFetch({ quiz: { quizId: "q2" } });

    await generateQuiz({ threadId: "t1", messageIndex: 1, sessionId: "s1" });

    assert.equal(calls[0].body.language, "auto");
    assert.equal(calls[0].body.count, 3);
});

test("getQuiz loads a stored quiz with the encoded ids", async () => {
    mockFetch({ quiz: { quizId: "seed-quiz-mitosis" } });

    const data = await getQuiz("quiz/with space", "session with spaces");

    assert.equal(data.quiz.quizId, "seed-quiz-mitosis");
    assert.equal(
        calls[0].url,
        "/quiz/quiz%2Fwith%20space?sessionId=session%20with%20spaces"
    );
    assert.equal(calls[0].method, "GET");
});

test("getQuiz reports a backend error", async () => {
    mockFetch({ error: "quiz not found" }, { ok: false, status: 404 });

    await assert.rejects(() => getQuiz("missing", "session-1"), /quiz not found/);
});

test("submitQuiz encodes the quiz id and sends answers", async () => {
    mockFetch({ score: 3 });

    await submitQuiz("quiz/with space", "session-1", [0, 1, 2]);

    assert.equal(calls[0].url, "/quiz/quiz%2Fwith%20space/attempt");
    assert.deepEqual(calls[0].body, {
        sessionId: "session-1",
        answers: [0, 1, 2],
    });
});

test("prepareStudyReview posts the session id to the attempt review route", async () => {
    mockFetch({ visual: { type: "diagram" }, quiz: { quizId: "review-1" } });

    const data = await prepareStudyReview("attempt/1", "session-1");

    assert.equal(data.quiz.quizId, "review-1");
    assert.equal(calls[0].url, "/quiz/attempts/attempt%2F1/review");
    assert.equal(calls[0].method, "POST");
    assert.deepEqual(calls[0].body, { sessionId: "session-1" });
});

test("prepareStudyReview reports a backend error", async () => {
    mockFetch({ error: "attempt not found" }, { ok: false, status: 404 });

    await assert.rejects(
        () => prepareStudyReview("missing", "session-1"),
        /attempt not found/
    );
});

test("getProgress encodes the session id", async () => {
    mockFetch({ totalAttempts: 2 });

    const data = await getProgress("session with spaces");

    assert.equal(data.totalAttempts, 2);
    assert.equal(calls[0].url, "/progress?sessionId=session%20with%20spaces");
});

test("getProgress reports a backend error", async () => {
    mockFetch({ error: "sessionId is required" }, { ok: false, status: 400 });

    await assert.rejects(() => getProgress(""), /sessionId is required/);
});

test("clearHistory sends DELETE with the encoded session id", async () => {
    mockFetch({ ok: true, deleted: { quizAttempts: 2 } });

    const data = await clearHistory("session with spaces");

    assert.equal(data.ok, true);
    assert.equal(calls[0].url, "/progress?sessionId=session%20with%20spaces");
    assert.equal(calls[0].method, "DELETE");
});

test("clearHistory reports a backend error", async () => {
    mockFetch({ error: "failed to clear progress" }, { ok: false, status: 500 });

    await assert.rejects(
        () => clearHistory("session-1"),
        /failed to clear progress/
    );
});

test("createPractice posts the diagram context", async () => {
    mockFetch({ practice: { exerciseId: "e1" } });

    const data = await createPractice({
        threadId: "t1",
        messageIndex: 1,
        sessionId: "s1",
    });

    assert.equal(data.practice.exerciseId, "e1");
    assert.equal(calls[0].url, "/practice");
    assert.equal(calls[0].method, "POST");
    assert.deepEqual(calls[0].body, {
        threadId: "t1",
        messageIndex: 1,
        sessionId: "s1",
    });
});

test("getPractice encodes the exercise id", async () => {
    mockFetch({ practice: { exerciseId: "exercise/1" } });

    const data = await getPractice("exercise/1");

    assert.equal(data.practice.exerciseId, "exercise/1");
    assert.equal(calls[0].url, "/practice/exercise%2F1");
});

test("submitPracticeAttempt grades one connection", async () => {
    mockFetch({ correct: true });

    const data = await submitPracticeAttempt("exercise with space", {
        sessionId: "s1",
        selectedOptionId: "Aborted",
        connectionId: "rollback-completed",
        usedHint: true,
    });

    assert.equal(data.correct, true);
    assert.equal(
        calls[0].url,
        "/practice/exercise%20with%20space/attempt"
    );
    assert.deepEqual(calls[0].body, {
        sessionId: "s1",
        selectedOptionId: "Aborted",
        connectionId: "rollback-completed",
        usedHint: true,
    });
});

test("submitPracticeAttempt reports a backend error", async () => {
    mockFetch(
        { error: "selectedOptionId is not an option for this connection" },
        { ok: false, status: 400 }
    );

    await assert.rejects(
        () =>
            submitPracticeAttempt("e1", {
                sessionId: "s1",
                selectedOptionId: "wrong",
                connectionId: "connection-1",
            }),
        /not an option/
    );
});
