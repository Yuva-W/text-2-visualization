import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import Thread from "../src/models/Thread.js";
import Quiz from "../src/models/Quiz.js";
import QuizAttempt from "../src/models/QuizAttempt.js";
import PracticeAttempt from "../src/models/PracticeAttempt.js";

// Exercise the HTTP routes and real model-output validation without an API key or database.
test("a missed answer leads to a private visual review and one paired follow-up score", async (t) => {
    process.env.GROQ_API_KEY ||= "test-key";
    const clientFetch = globalThis.fetch;
    const queue = [];
    const modelRequests = [];
    t.mock.method(globalThis, "fetch", async (_url, init) => {
        modelRequests.push(JSON.parse(init.body));
        assert.ok(queue.length, "unexpected model request");
        return Response.json({ choices: [{ message: { content: JSON.stringify(queue.shift()) } }] });
    });
    const { default: app } = await import("../src/app.js");
    const lesson = { threadId: "lesson", messages: [
        { role: "user", content: "Explain the water cycle" },
        { role: "assistant", content: "Evaporation forms vapor, condensation forms droplets, and precipitation returns water to the ground." },
    ] };
    const quizzes = [];
    const attempts = [];
    const matches = (doc, query) => Object.entries(query).every(([key, value]) => doc[key] === value);
    for (const [model, store] of [[Thread, [lesson]], [Quiz, quizzes], [QuizAttempt, attempts]]) {
        t.mock.method(model, "findOne", async (query) => store.find((doc) => matches(doc, query)));
        t.mock.method(model, "create", async (fields) => {
            const doc = new model(fields).toObject();
            store.push(doc);
            return doc;
        });
        t.mock.method(model, "findOneAndUpdate", async (query, update) =>
            store.find((doc) => matches(doc, query)) || model.create(update.$setOnInsert));
    }
    t.mock.method(QuizAttempt, "find", (query) => ({
        sort: () => ({ limit: () => ({ lean: async () => attempts.filter((doc) => matches(doc, query)).toReversed() }) }),
    }));
    t.mock.method(Quiz, "find", (query) => ({
        select: () => ({
            lean: async () =>
                quizzes.filter((doc) =>
                    (query.quizId?.$in || []).includes(doc.quizId)
                ),
        }),
    }));
    t.mock.method(PracticeAttempt, "find", () => ({
        sort: () => ({ limit: () => ({ lean: async () => [] }) }),
    }));
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise((resolve) => server.close(resolve)));
    const base = `http://127.0.0.1:${server.address().port}`;
    async function post(path, body) {
        const response = await clientFetch(base + path, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: "student", ...body }),
        });
        return { status: response.status, ...await response.json() };
    }
    const concepts = ["Evaporation", "Condensation", "Precipitation"];
    function questions(prompts) {
        return { title: "Water cycle", topic: "Water cycle", language: "en",
            questions: prompts.map((prompt, index) => ({
                prompt, concept: concepts[index], options: [...concepts, "Collection"],
                correctIndex: index, explanation: `This process is ${concepts[index]}.`,
            })) };
    }
    queue.push(questions(["Which process forms vapor?", "Which process forms droplets?", "Which process returns rain?"]));
    const first = await post("/quiz", { threadId: "lesson", messageIndex: 1, count: 3 });
    assert.equal(first.status, 200);
    const grade = await post(`/quiz/${first.quiz.quizId}/attempt`, { answers: [0, 3, 2] });
    assert.equal(grade.score, 2);
    const path = `/quiz/attempts/${grade.attemptId}/review`;
    assert.equal((await post(path, { sessionId: "another" })).status, 404);
    queue.push({ type: "diagram", title: "Cloud formation", summary: "Cooling vapor forms droplets.",
        language: "en", diagram: { diagramType: "flowchart", mermaid: "flowchart TD\nA[Vapor] --> B[Droplets]" } });
    const fresh = questions(["A puddle dries. Which process occurred?", "Dew forms. Which process occurred?",
        "Snow falls. Which process occurred?"]);
    queue.push({ ...fresh, questions: fresh.questions.toReversed() }, fresh);
    const review = await post(path, {});
    assert.equal(review.status, 200);
    assert.equal(review.visual.type, "diagram");
    assert.match(modelRequests[1].messages.at(-1).content, /"selected":"Collection"/);
    assert.deepEqual(review.quiz.questions.map((q) => q.concept), concepts);
    assert.ok(review.quiz.questions.every((q) => !("correctIndex" in q) && !("explanation" in q)));
    assert.equal((await post(path, {})).quiz.quizId, review.quiz.quizId);
    const submit = `/quiz/${review.quiz.quizId}/attempt`;
    assert.equal((await post(submit, { answers: [0, 1, 2], sessionId: "another" })).status, 404);
    const followUp = await post(submit, { answers: [0, 1, 2] });
    assert.deepEqual([followUp.baselineScore, followUp.score, followUp.total], [2, 3, 3]);
    assert.equal((await post(submit, { answers: [3, 3, 3] })).score, 3);
    const progress = await (await clientFetch(base + "/progress?sessionId=student")).json();
    assert.equal(progress.totalAttempts, 2);
    assert.equal(progress.recent[0].baselineScore, 2);
    assert.equal(queue.length, 0);
});
