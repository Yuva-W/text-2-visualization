import assert from "node:assert/strict";
import test from "node:test";

import {
    buildQuizSeedData,
    summarizeAttempts,
} from "../scripts/seedQuizProgress.js";

const DAY = 24 * 60 * 60 * 1000;

test("the default seed creates several quizzes with varied attempts", () => {
    const data = buildQuizSeedData({ now: Date.UTC(2026, 0, 15, 12) });

    assert.equal(data.quizzes.length, 12);
    assert.equal(data.attempts.length, 24);
    assert.equal(data.options.sessionId, "demo-session");

    const quizIds = new Set(data.quizzes.map((quiz) => quiz.quizId));
    assert.equal(quizIds.size, 12);
    assert.ok(data.attempts.every((attempt) => quizIds.has(attempt.quizId)));
});

test("the default seed lands near the requested 80 percent accuracy", () => {
    const data = buildQuizSeedData({ now: Date.UTC(2026, 0, 15, 12) });

    assert.ok(data.summary.averagePercent >= 70);
    assert.ok(data.summary.averagePercent <= 90);
    assert.ok(data.summary.scores.length > 1, "scores should not be uniform");
    assert.ok(
        data.attempts.some((attempt) => attempt.score < attempt.total),
        "some answers should be wrong"
    );
    assert.ok(
        data.attempts.some((attempt) => attempt.score === attempt.total),
        "some answers should be fully correct"
    );
});

test("every attempt only marks as many results correct as its score", () => {
    const data = buildQuizSeedData({ now: Date.UTC(2026, 0, 15, 12) });

    for (const attempt of data.attempts) {
        const quiz = data.quizzes.find(
            (item) => item.quizId === attempt.quizId
        );

        assert.equal(attempt.total, quiz.questions.length);
        assert.equal(attempt.results.length, attempt.total);
        assert.equal(
            attempt.results.filter((result) => result.correct).length,
            attempt.score
        );
        assert.deepEqual(
            attempt.results.map((result) => result.concept),
            quiz.questions.map((question) => question.concept)
        );
    }
});

test("the same seed and clock produce the same data", () => {
    const now = Date.UTC(2026, 0, 15, 12);
    const first = buildQuizSeedData({ seed: 7, now });
    const second = buildQuizSeedData({ seed: 7, now });

    assert.deepEqual(first, second);
    assert.notDeepEqual(
        buildQuizSeedData({ seed: 8, now }).attempts,
        first.attempts
    );
});

test("attempts are spread across the requested window and quizzes precede them", () => {
    const now = Date.UTC(2026, 0, 15, 12);
    const data = buildQuizSeedData({ days: 7, now });
    const timestamps = data.attempts.map((attempt) =>
        attempt.createdAt.getTime()
    );

    assert.ok(timestamps.every((time) => time <= now));
    assert.ok(timestamps.every((time) => time >= now - 7 * DAY));
    assert.deepEqual(timestamps, [...timestamps].sort((a, b) => a - b));

    for (const quiz of data.quizzes) {
        const firstAttempt = data.attempts.find(
            (attempt) => attempt.quizId === quiz.quizId
        );

        assert.ok(quiz.createdAt.getTime() < firstAttempt.createdAt.getTime());
    }
});

test("count, attempts per quiz, and accuracy are clamped", () => {
    const data = buildQuizSeedData({
        count: 3,
        attemptsPerQuiz: 4,
        accuracy: 1,
        sessionId: "  class-demo  ",
        now: Date.UTC(2026, 0, 15, 12),
    });

    assert.equal(data.quizzes.length, 3);
    assert.equal(data.attempts.length, 12);
    assert.equal(data.options.sessionId, "class-demo");
    assert.ok(data.attempts.every((attempt) => attempt.score === attempt.total));

    const empty = buildQuizSeedData({ accuracy: 0, now: Date.UTC(2026, 0, 15, 12) });
    assert.ok(empty.attempts.every((attempt) => attempt.score === 0));

    const clamped = buildQuizSeedData({
        count: 999,
        attemptsPerQuiz: 999,
        days: 999,
        now: Date.UTC(2026, 0, 15, 12),
    });
    assert.equal(clamped.quizzes.length, 12);
    assert.equal(clamped.attempts.length, 120);
    assert.equal(clamped.options.days, 90);
});

test("a blank session id falls back to the demo session", () => {
    const data = buildQuizSeedData({ sessionId: "   " });

    assert.equal(data.options.sessionId, "demo-session");
});

test("summarizeAttempts reports totals, best score, and topics", () => {
    const summary = summarizeAttempts([
        {
            score: 3,
            total: 5,
            topic: "Databases",
        },
        {
            score: 5,
            total: 5,
            topic: "Databases",
        },
        {
            score: 4,
            total: 5,
            topic: "Networks",
        },
    ]);

    assert.equal(summary.attempts, 3);
    assert.equal(summary.averagePercent, 80);
    assert.equal(summary.bestPercent, 100);
    assert.deepEqual(summary.topics, ["Databases", "Networks"]);
    assert.deepEqual(summary.scores, [
        { score: "5/5", count: 1 },
        { score: "4/5", count: 1 },
        { score: "3/5", count: 1 },
    ]);
});
