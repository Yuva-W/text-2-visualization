import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import Quiz from "../src/models/Quiz.js";
import QuizAttempt from "../src/models/QuizAttempt.js";
import PracticeAttempt from "../src/models/PracticeAttempt.js";

test("clearing progress deletes only the requested session's history", async (t) => {
    process.env.GROQ_API_KEY ||= "test-key";

    const calls = [];
    const deletedCounts = {
        quiz: 3,
        practice: 2,
        review: 1,
    };

    t.mock.method(QuizAttempt, "deleteMany", async (query) => {
        calls.push({ model: "quizAttempt", query });
        return { deletedCount: deletedCounts.quiz };
    });
    t.mock.method(PracticeAttempt, "deleteMany", async (query) => {
        calls.push({ model: "practiceAttempt", query });
        return { deletedCount: deletedCounts.practice };
    });
    t.mock.method(Quiz, "deleteMany", async (query) => {
        calls.push({ model: "quiz", query });
        return { deletedCount: deletedCounts.review };
    });

    const { default: app } = await import("../src/app.js");
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise((resolve) => server.close(resolve)));

    const base = `http://127.0.0.1:${server.address().port}`;
    const response = await fetch(base + "/progress?sessionId=%20student%20", {
        method: "DELETE",
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.deepEqual(body.deleted, {
        quizAttempts: 3,
        practiceAttempts: 2,
        reviewQuizzes: 1,
    });

    assert.deepEqual(
        calls.map((call) => call.model).sort(),
        ["practiceAttempt", "quiz", "quizAttempt"]
    );

    for (const call of calls) {
        assert.equal(
            call.query.sessionId,
            "student",
            `${call.model} must use the trimmed session id`
        );
    }

    const reviewCall = calls.find((call) => call.model === "quiz");
    assert.deepEqual(reviewCall.query.reviewOfAttemptId, { $ne: null });
});

test("clearing progress rejects a missing session id", async (t) => {
    process.env.GROQ_API_KEY ||= "test-key";

    const { default: app } = await import("../src/app.js");
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise((resolve) => server.close(resolve)));

    const base = `http://127.0.0.1:${server.address().port}`;
    const response = await fetch(base + "/progress", { method: "DELETE" });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.match(body.error, /sessionId is required/);
});
