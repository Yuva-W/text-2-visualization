import assert from "node:assert/strict";
import test, { after } from "node:test";

process.env.GROQ_API_KEY ||= "test-key";
process.env.GROQ_MODEL ||= "test-model";

// The OpenAI client captures fetch when aiService is imported, so install the
// mock before that import runs.
const originalFetch = globalThis.fetch;
const requests = [];
let responder = () => {
    throw new Error("No responder configured");
};

globalThis.fetch = async (url, options = {}) => {
    requests.push({
        url: String(url),
        body: options.body ? JSON.parse(options.body) : null,
    });

    return responder();
};

const { default: getResponse, generateQuiz, getModelName } = await import(
    "../src/services/aiService.js"
);

function completion(content) {
    return new Response(
        JSON.stringify({
            id: "chatcmpl-test",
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
            usage: {
                prompt_tokens: 1,
                completion_tokens: 1,
                total_tokens: 2,
            },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
    );
}

function queueResponses(...contents) {
    const queue = [...contents];

    responder = () => {
        if (!queue.length) {
            throw new Error("Mock model ran out of responses");
        }

        return completion(queue.shift());
    };
}

after(() => {
    globalThis.fetch = originalFetch;
});

function reset() {
    requests.length = 0;
}

const chart = {
    type: "chart",
    language: "en",
    title: "Quarterly Revenue",
    summary: "Revenue grew from Q1 to Q3 before dipping in Q4.",
    chart: {
        chartType: "bar",
        xLabel: "Quarter",
        yLabel: "Revenue",
        series: [
            {
                name: "Revenue",
                data: [
                    { label: "Q1", value: 120 },
                    { label: "Q2", value: 150 },
                ],
            },
        ],
    },
};

const hindiChart = {
    ...chart,
    language: "hi",
    title: "त्रैमासिक बिक्री",
    summary: "पहली तिमाही से दूसरी तिमाही तक बिक्री बढ़ी।",
    chart: {
        ...chart.chart,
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

const table = {
    type: "table",
    language: "en",
    title: "Plan Comparison",
    summary: "The plans differ in price and storage.",
    table: {
        columns: ["Plan", "Price"],
        rows: [
            ["Free", "$0"],
            ["Pro", "$12"],
        ],
    },
};

const textAnswer = {
    type: "text",
    language: "en",
    title: "Missing data",
    summary: "There is no numeric data in the message to chart.",
};

function quiz(count = 3) {
    return {
        language: "en",
        title: "Bubble Sort Quiz",
        topic: "Sorting",
        questions: Array.from({ length: count }, (_, index) => ({
            prompt: `Question ${index + 1} about bubble sort?`,
            options: ["A", "B", "C", "D"],
            correctIndex: 1,
            explanation: `Explanation number ${index + 1}.`,
            concept: `concept ${index + 1}`,
        })),
    };
}

test("getModelName reflects the configured model", () => {
    assert.equal(getModelName(), "test-model");
});

test("asks for complete, structured answers instead of a single paragraph", async () => {
    reset();
    queueResponses(JSON.stringify(textAnswer));

    await getResponse([{ role: "user", content: "Explain photosynthesis." }]);

    const systemPrompt = requests[0].body.messages[0].content;
    assert.match(systemPrompt, /Answer depth/);
    assert.match(systemPrompt, /never a single short paragraph/i);
    assert.match(systemPrompt, /explanatory questions must be answered in depth/i);
});

test("accepts a valid chart response", async () => {
    reset();
    queueResponses(JSON.stringify(chart));

    const result = await getResponse([{ role: "user", content: "Chart revenue." }]);

    assert.equal(result.type, "chart");
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, "https://api.groq.com/openai/v1/chat/completions");
    assert.equal(requests[0].body.messages.at(-1).content, "Chart revenue.");
    assert.equal(requests[0].body.response_format.type, "json_object");
});

test("strips Markdown fences around JSON", async () => {
    reset();
    queueResponses("```json\n" + JSON.stringify(chart) + "\n```");

    const result = await getResponse([{ role: "user", content: "Chart it." }]);

    assert.equal(result.title, "Quarterly Revenue");
});

test("retries with the validation error when JSON is malformed", async () => {
    reset();
    queueResponses("not json at all", JSON.stringify(chart));

    const result = await getResponse([{ role: "user", content: "Chart it." }]);

    assert.equal(result.type, "chart");
    assert.equal(requests.length, 2);

    const retryMessages = requests[1].body.messages;
    assert.equal(retryMessages.at(-2).content, "not json at all");
    assert.match(retryMessages.at(-1).content, /invalid:/);
    assert.match(retryMessages.at(-1).content, /JSON/i);
});

test("enforces an explicitly selected language", async () => {
    reset();
    queueResponses(JSON.stringify(chart), JSON.stringify(hindiChart));

    const result = await getResponse(
        [{ role: "user", content: "दिखाओ" }],
        { language: "hi" }
    );

    assert.equal(result.language, "hi");
    assert.equal(requests.length, 2);
    assert.match(requests[0].body.messages[0].content, /LANGUAGE OVERRIDE/);
    assert.match(requests[0].body.messages[0].content, /Hindi/);
    assert.match(requests[1].body.messages.at(-1).content, /requested language is "hi"/);
});

test("enforces a forced visual type and diagram subtype", async () => {
    reset();
    queueResponses(
        JSON.stringify(chart),
        JSON.stringify({
            type: "diagram",
            language: "en",
            title: "Study Plan",
            summary: "A two-week study schedule.",
            diagram: {
                diagramType: "gantt",
                mermaid:
                    "gantt\n  title Study Plan\n  dateFormat YYYY-MM-DD\n  section Week 1\n  Revision :a1, 2024-01-01, 6d",
            },
        })
    );

    const result = await getResponse(
        [{ role: "user", content: "Plan my study schedule." }],
        { visualType: "diagram", diagramType: "gantt" }
    );

    assert.equal(result.diagram.diagramType, "gantt");
    assert.equal(requests.length, 2);
    assert.match(requests[0].body.messages[0].content, /"diagramType": "gantt"/);
    assert.match(requests[1].body.messages.at(-1).content, /student selected "diagram"/);
});

test("accepts a text fallback for a forced visual instead of failing", async () => {
    reset();
    queueResponses(JSON.stringify(textAnswer));

    const result = await getResponse(
        [{ role: "user", content: "Chart this sentence." }],
        { visualType: "chart" }
    );

    assert.equal(result.type, "text");
    assert.equal(requests.length, 1);
});

test("falls back to a plain explanation after two forced-visual failures", async () => {
    reset();
    queueResponses(JSON.stringify(chart), JSON.stringify(chart), JSON.stringify(textAnswer));

    const result = await getResponse(
        [{ role: "user", content: "Turn this sentence into a table." }],
        { visualType: "table" }
    );

    assert.equal(result.type, "text");
    assert.equal(requests.length, 3);
    assert.match(requests[2].body.messages[0].content, /Explain only/);
});

test("throws after two invalid visualizations when no visual was forced", async () => {
    reset();
    queueResponses("{}", "still not json");

    await assert.rejects(
        () => getResponse([{ role: "user", content: "Hello" }]),
        /did not return a valid visualization/
    );
    assert.equal(requests.length, 2);
});

test("generates a quiz with the requested number of questions", async () => {
    reset();
    queueResponses(JSON.stringify(quiz(3)));

    const result = await generateQuiz({
        explanation: "Bubble sort compares adjacent values.",
        sourceQuestion: "Explain bubble sort.",
        count: 3,
    });

    assert.equal(result.questions.length, 3);
    assert.match(requests[0].body.messages[0].content, /multiple-choice quizzes/);
    assert.match(requests[0].body.messages.at(-1).content, /Create exactly 3/);
});

test("retries a quiz with the wrong question count and enforces language", async () => {
    reset();
    queueResponses(
        JSON.stringify(quiz(2)),
        JSON.stringify({
            ...quiz(3),
            language: "hi",
            title: "बबल सॉर्ट प्रश्नोत्तरी",
            questions: quiz(3).questions.map((question, index) => ({
                ...question,
                prompt: `बबल सॉर्ट के बारे में प्रश्न ${index + 1}?`,
                explanation: `स्पष्टीकरण संख्या ${index + 1}।`,
            })),
        })
    );

    const result = await generateQuiz({
        explanation: "Bubble sort compares adjacent values.",
        language: "hi",
        count: 3,
    });

    assert.equal(result.language, "hi");
    assert.equal(result.questions.length, 3);
    assert.equal(requests.length, 2);
    assert.match(requests[0].body.messages[0].content, /Hindi/);
    assert.match(requests[1].body.messages.at(-1).content, /quiz/i);
});
