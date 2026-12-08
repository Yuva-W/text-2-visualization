import assert from "node:assert/strict";
import test from "node:test";
import {
    animationSchema,
    chartSchema,
    diagramSchema,
    formatValidationError,
    tableSchema,
    visualizationSchema,
} from "../src/schemas/visualization.js";

function valid(payload) {
    return visualizationSchema.safeParse(payload);
}

test("accepts a text answer with an optional suggestion", () => {
    const result = valid({
        type: "text",
        language: "en",
        title: "Bubble Sort Explained",
        summary: "Bubble sort repeatedly swaps adjacent values that are out of order.",
        suggestion: {
            label: "Animate this code",
            prompt: "Animate this bubble sort step by step",
            reason: "An animation makes the swaps easier to follow.",
        },
    });

    assert.equal(result.success, true);
});

test("accepts bar, line, and pie charts", () => {
    const base = {
        type: "chart",
        language: "en",
        title: "Quarterly Revenue",
        summary: "Revenue grew from Q1 to Q3 before dipping in Q4.",
    };
    const series = [
        {
            name: "Revenue",
            data: [
                { label: "Q1", value: 120 },
                { label: "Q2", value: 150 },
                { label: "Q3", value: 190 },
                { label: "Q4", value: 170 },
            ],
        },
    ];

    for (const chartType of ["bar", "line", "pie"]) {
        const result = valid({
            ...base,
            chart: { chartType, series },
        });

        assert.equal(result.success, true, `${chartType} should be accepted`);
    }
});

test("rejects a pie chart with more than one series", () => {
    const result = valid({
        type: "chart",
        language: "en",
        title: "Mix",
        summary: "Two series cannot be a pie chart.",
        chart: {
            chartType: "pie",
            series: [
                { name: "A", data: [{ label: "x", value: 1 }] },
                { name: "B", data: [{ label: "y", value: 2 }] },
            ],
        },
    });

    assert.equal(result.success, false);
    assert.match(
        formatValidationError(result.error),
        /pie charts support exactly one series/
    );
});

test("accepts every supported diagram subtype", () => {
    const mermaidByType = {
        flowchart: "flowchart TD\n  A[Start] --> B[End]",
        sequence: "sequenceDiagram\n  A->>B: Hello",
        mindmap: "mindmap\n  root((Topic))\n    Branch",
        timeline: "timeline\n  1789 : Bastille",
        state: "stateDiagram-v2\n  [*] --> Idle",
        er: "erDiagram\n  USER ||--o{ ORDER : places",
        class: "classDiagram\n  class Animal",
        gantt: "gantt\n  title Plan\n  dateFormat YYYY-MM-DD\n  section Work\n  Task :a1, 2024-01-01, 2d",
        journey: "journey\n  title Day\n  section Morning\n    Wake: 5: Me",
    };

    for (const [diagramType, mermaid] of Object.entries(mermaidByType)) {
        const result = valid({
            type: "diagram",
            language: "en",
            title: `${diagramType} example`,
            summary: "A valid diagram.",
            diagram: { diagramType, mermaid },
        });

        assert.equal(result.success, true, `${diagramType} should be accepted`);
    }
});

test("rejects a diagram payload with mismatched or empty Mermaid source", () => {
    const empty = diagramSchema.safeParse({ diagramType: "flowchart", mermaid: "   " });
    const missingType = diagramSchema.safeParse({
        diagramType: "sankey",
        mermaid: "flowchart TD\n  A --> B",
    });

    assert.equal(empty.success, false);
    assert.equal(missingType.success, false);
});

test("coerces numeric table cells to strings and rejects empty tables", () => {
    const parsed = tableSchema.parse({
        columns: ["Plan", "Price"],
        rows: [["Free", 0], ["Pro", 12]],
    });
    const empty = tableSchema.safeParse({ columns: [], rows: [] });

    assert.deepEqual(parsed.rows, [
        ["Free", "0"],
        ["Pro", "12"],
    ]);
    assert.equal(empty.success, false);
});

test("accepts an algorithm animation with array frames and highlights", () => {
    const result = valid({
        type: "animation",
        language: "en",
        title: "Bubble Sort Walkthrough",
        summary: "Bubble sort compares adjacent values and swaps them until sorted.",
        animation: {
            animationType: "algorithm",
            code: [
                "for i = 0 to n-2",
                "  if a[i] > a[i+1]",
                "    swap a[i], a[i+1]",
            ],
            frames: [
                { caption: "Start with the unsorted array.", array: [5, 3, 8, 1], codeLine: 1 },
                {
                    caption: "Swap 5 and 3 because they are out of order.",
                    array: [3, 5, 8, 1],
                    highlights: { compare: [0, 1], swap: [0, 1] },
                    codeLine: 2,
                },
            ],
        },
    });

    assert.equal(result.success, true);
});

test("requires Mermaid and node highlights for process animations", () => {
    const missingMermaid = animationSchema.safeParse({
        animationType: "process",
        frames: [{ caption: "Start." }, { caption: "End.", nodeIds: ["A"] }],
    });
    const noHighlights = animationSchema.safeParse({
        animationType: "process",
        mermaid: "flowchart TD\n  A --> B",
        frames: [{ caption: "Start." }, { caption: "End." }],
    });
    const validProcess = animationSchema.safeParse({
        animationType: "process",
        mermaid: "flowchart TD\n  A --> B",
        frames: [
            { caption: "Water evaporates.", nodeIds: ["A"] },
            { caption: "Water condenses.", nodeIds: ["B"] },
        ],
    });

    assert.equal(missingMermaid.success, false);
    assert.equal(noHighlights.success, false);
    assert.equal(validProcess.success, true);
});

test("requires the payload that matches the selected type", () => {
    for (const type of ["chart", "diagram", "table", "animation"]) {
        const result = valid({
            type,
            language: "en",
            title: "Missing payload",
            summary: "The payload is required.",
        });

        assert.equal(result.success, false, `${type} without payload should fail`);
        assert.match(formatValidationError(result.error), new RegExp(`${type} is required`));
    }
});

test("accepts a regional-language visualization and defaults language to en", () => {
    const hindi = valid({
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
    });
    const defaulted = valid({
        type: "text",
        title: "No language",
        summary: "The schema should default the language to English.",
    });

    assert.equal(hindi.success, true);
    assert.equal(defaulted.success, true);
    assert.equal(defaulted.data.language, "en");
});

test("bounds animation arrays, highlights, variables, and frame counts", () => {
    const tooManyVariables = animationSchema.safeParse({
        animationType: "algorithm",
        code: ["x = 1"],
        frames: [
            {
                caption: "One.",
                array: Array.from({ length: 21 }, (_, index) => index),
            },
            {
                caption: "Two.",
                variables: Object.fromEntries(
                    Array.from({ length: 9 }, (_, index) => [`v${index}`, index])
                ),
            },
        ],
    });
    const oneFrame = animationSchema.safeParse({
        animationType: "algorithm",
        code: ["x = 1"],
        frames: [{ caption: "Only one frame." }],
    });

    assert.equal(tooManyVariables.success, false);
    assert.equal(oneFrame.success, false);
});
