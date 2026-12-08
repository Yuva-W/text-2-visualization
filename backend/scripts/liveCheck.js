import "dotenv/config";
import getResponse, { getModelName } from "../src/services/aiService.js";

const cases = [
    {
        name: "chart / English / bar",
        prompt: "Show quarterly revenue as a bar chart: Q1 120, Q2 150, Q3 190, Q4 170.",
        options: { language: "en", visualType: "chart" },
        check: (visual) => visual.type === "chart" && visual.chart.chartType === "bar",
        expected: "chart (bar)",
    },
    {
        name: "diagram / English / timeline",
        prompt: "Give me a timeline of the main events of the French Revolution.",
        options: { language: "en", visualType: "diagram", diagramType: "timeline" },
        check: (visual) => visual.diagram?.diagramType === "timeline",
        expected: "diagram (timeline)",
    },
    {
        name: "diagram / English / gantt",
        prompt:
            "Create a Gantt chart for a two-week study plan: revision Jan 1-6, algebra Jan 3-8, biology Jan 7-12.",
        options: { language: "en", visualType: "diagram", diagramType: "gantt" },
        check: (visual) => visual.diagram?.diagramType === "gantt",
        expected: "diagram (gantt)",
    },
    {
        name: "table / English",
        prompt:
            "Compare Free (₹0, 2 GB), Pro (₹12, 100 GB), and Team (₹30, 1 TB) in a table.",
        options: { language: "en", visualType: "table" },
        check: (visual) => visual.type === "table" && visual.table.rows.length >= 3,
        expected: "table",
    },
    {
        name: "animation / English / algorithm",
        prompt: "Animate bubble sort on [5, 3, 8, 1] step by step.",
        options: { language: "en", visualType: "animation" },
        check: (visual) =>
            visual.animation?.animationType === "algorithm" &&
            visual.animation.frames.length >= 3,
        expected: "animation (algorithm)",
    },
    {
        name: "chart / Hindi",
        prompt: "त्रैमासिक बिक्री को बार चार्ट में दिखाएँ: Q1 120, Q2 150, Q3 190, Q4 170",
        options: { language: "hi", visualType: "chart" },
        check: (visual) =>
            visual.language === "hi" && /[\u0900-\u097F]/.test(visual.title),
        expected: "chart in Hindi",
    },
    {
        name: "table / Kannada",
        prompt: "ಯೋಜನೆಗಳನ್ನು ಹೋಲಿಸಿ: ಉಚಿತ ₹0 ಮತ್ತು 2 GB, ಪ್ರೊ ₹12 ಮತ್ತು 100 GB.",
        options: { language: "kn", visualType: "table" },
        check: (visual) =>
            visual.language === "kn" && /[\u0C80-\u0CFF]/.test(visual.title),
        expected: "table in Kannada",
    },
];

console.log(`Live check with model "${getModelName()}"`);
let failures = 0;

const sleep = (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds));

function rateLimitDelay(error) {
    if (error?.status !== 429) {
        return null;
    }

    const match = /try again in ([\d.]+)s/i.exec(error.message || "");

    return match ? Math.ceil(Number.parseFloat(match[1])) + 2 : 30;
}

async function generateWithBackoff(testCase) {
    const maxAttempts = 5;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
            return await getResponse(
                [{ role: "user", content: testCase.prompt }],
                testCase.options
            );
        } catch (error) {
            const delay = rateLimitDelay(error);

            if (!delay || attempt === maxAttempts) {
                throw error;
            }

            console.log(
                `  rate limited (attempt ${attempt}/${maxAttempts}); waiting ${delay}s`
            );
            await sleep(delay * 1000);
        }
    }

    throw new Error("unreachable");
}

for (const testCase of cases) {
    const started = Date.now();

    try {
        const visual = await generateWithBackoff(testCase);
        const ok = testCase.check(visual);
        const elapsed = ((Date.now() - started) / 1000).toFixed(1);

        if (!ok) {
            failures += 1;
            console.log(
                `FAIL ${testCase.name} (${elapsed}s) - expected ${testCase.expected}, got ${visual.type}${
                    visual.diagram ? `:${visual.diagram.diagramType}` : ""
                }`
            );
        } else {
            console.log(
                `PASS ${testCase.name} (${elapsed}s) - ${visual.title}`
            );
        }
    } catch (error) {
        failures += 1;
        console.log(
            `FAIL ${testCase.name} - ${error.message.split("\n")[0]}`
        );
    }

    // Stay under the free-tier tokens-per-minute limit.
    await sleep(3000);
}

console.log(
    `\n${cases.length - failures}/${cases.length} live cases passed.`
);

if (failures > 0) {
    process.exitCode = 1;
}
