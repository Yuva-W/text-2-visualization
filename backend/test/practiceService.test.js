import assert from "node:assert/strict";
import test from "node:test";
import {
    buildNotesExcerpt,
    buildPracticeExercise,
    buildPracticeSourceHash,
    parseMermaid,
    summarizePracticeAttempts,
    toPublicPractice,
} from "../src/services/practiceService.js";
import { exampleThreads } from "../scripts/exampleThreads.js";

const transactionNotes =
    "In a DBMS, a transaction moves through several states. When it begins execution it is active. After its final statement it enters the partially committed state while the system writes logs and checks constraints. If the commit succeeds, it becomes committed and its changes are permanent. If the transaction fails, or if a rollback completes after a failure, it becomes aborted; the database restores the state from before the transaction started. A transaction that is rolled back moves to the aborted state, because its changes are undone rather than made permanent. From aborted, the transaction can be restarted as a new transaction. The two terminal outcomes are committed and aborted.";

const transactionMermaid = `stateDiagram-v2
  [*] --> Active
  state "Partially committed" as PartiallyCommitted
  Active --> PartiallyCommitted: final statement
  PartiallyCommitted --> Committed: commit succeeds
  PartiallyCommitted --> Aborted: failure
  Active --> Aborted: rollback completed
  Aborted --> [*]
  Committed --> [*]`;

const transactionVisualization = {
    type: "diagram",
    language: "en",
    title: "DBMS Transaction States",
    summary:
        "A transaction starts active, becomes partially committed, and then either commits or aborts.",
    diagram: {
        diagramType: "state",
        mermaid: transactionMermaid,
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

test("parses state diagram transitions and aliases", () => {
    const parsed = parseMermaid(transactionMermaid);

    assert.equal(parsed.kind, "state");
    assert.equal(
        parsed.nodes.get("PartiallyCommitted"),
        "Partially committed"
    );
    assert.deepEqual(
        parsed.edges.find(
            (edge) => edge.label === "rollback completed"
        ),
        {
            fromId: "Active",
            toId: "Aborted",
            label: "rollback completed",
        }
    );
});

test("builds a curated practice exercise with the checked connection", () => {
    const exercise = buildPracticeExercise({
        notes: transactionNotes,
        visualization: transactionVisualization,
        notesMessageIndex: 0,
    });

    assert.ok(exercise);
    assert.equal(exercise.connections.length, 1);
    assert.equal(exercise.connections[0].toId, "Aborted");
    assert.equal(exercise.connections[0].toLabel, "Aborted");
    assert.equal(
        exercise.connections[0].label,
        "rollback completed"
    );
    assert.match(
        exercise.connections[0].evidence,
        /aborted state/
    );
    assert.deepEqual(exercise.maskedNodeIds, ["Aborted"]);
    assert.ok(
        exercise.connections[0].options.some(
            (option) =>
                option.id === "Aborted" &&
                option.label === "Aborted"
        )
    );
    assert.ok(exercise.connections[0].options.length >= 2);
    assert.equal(exercise.notesMessageIndex, 0);
});

test("the public exercise hides the answer and the evidence", () => {
    const exercise = buildPracticeExercise({
        notes: transactionNotes,
        visualization: transactionVisualization,
        notesMessageIndex: 0,
    });
    const publicExercise = toPublicPractice({
        ...exercise,
        exerciseId: "exercise-1",
    });

    assert.equal(publicExercise.exerciseId, "exercise-1");
    assert.equal(
        publicExercise.connections[0].toId,
        undefined
    );
    assert.equal(
        publicExercise.connections[0].evidence,
        undefined
    );
    assert.equal(publicExercise.notes, undefined);
    assert.ok(publicExercise.maskedNodeIds.includes("Aborted"));
});

test("auto-generates an exercise from a labelled flowchart arrow", () => {
    const mermaid =
        'flowchart LR\n  A["Evaporation"] --> B["Condensation"]\n  B -->|"droplets grow heavy"| C["Precipitation"]\n  C --> D["Collection"]';
    const parsed = parseMermaid(mermaid);

    assert.equal(parsed.kind, "flowchart");
    assert.equal(parsed.nodes.get("A"), "Evaporation");
    assert.deepEqual(parsed.edges[1], {
        fromId: "B",
        toId: "C",
        label: "droplets grow heavy",
    });

    const exercise = buildPracticeExercise({
        notes:
            "As the vapour rises and cools, condensation turns it into tiny droplets that form clouds. When the droplets grow heavy, precipitation falls as rain, snow, or hail.",
        visualization: {
            type: "diagram",
            language: "en",
            title: "The Water Cycle",
            summary:
                "Water evaporates, condenses, falls as precipitation, and collects.",
            diagram: {
                diagramType: "flowchart",
                mermaid,
            },
        },
        notesMessageIndex: 0,
    });

    assert.ok(exercise);
    assert.equal(
        exercise.connections[0].fromLabel,
        "Condensation"
    );
    assert.equal(
        exercise.connections[0].toLabel,
        "Precipitation"
    );
    assert.equal(
        exercise.connections[0].label,
        "droplets grow heavy"
    );
    assert.match(
        exercise.connections[0].evidence,
        /precipitation falls/
    );
});

test("falls back to the only arrow leaving a node when it has no label", () => {
    const exercise = buildPracticeExercise({
        notes: "The start leads to the finish.",
        visualization: {
            type: "diagram",
            language: "en",
            title: "Simple Flow",
            summary: "The process starts and finishes.",
            diagram: {
                diagramType: "flowchart",
                mermaid:
                    'flowchart LR\n  A["Start"] --> B["Finish"]',
            },
        },
        notesMessageIndex: 0,
    });

    assert.ok(exercise);
    assert.equal(exercise.connections[0].label, "next step");
    assert.equal(exercise.connections[0].fromLabel, "Start");
    assert.equal(exercise.connections[0].toLabel, "Finish");
    assert.equal(exercise.connections[0].options.length, 2);
});

test("does not create an exercise for an unsupported diagram", () => {
    const exercise = buildPracticeExercise({
        notes: "A timeline of events.",
        visualization: {
            type: "diagram",
            language: "en",
            title: "Timeline",
            summary: "Events over time.",
            diagram: {
                diagramType: "timeline",
                mermaid:
                    "timeline\n  title Events\n  2020 : Started",
            },
        },
    });

    assert.equal(exercise, null);
});

test("builds a notes excerpt around the evidence sentence", () => {
    const evidence =
        "A transaction that is rolled back moves to the aborted state, because its changes are undone rather than made permanent.";
    const excerpt = buildNotesExcerpt(transactionNotes, evidence);

    assert.match(excerpt, /aborted state/);
    assert.match(excerpt, /transaction starts|terminal outcomes|DBMS/);
});

test("summarizes first-try, hint, and missed-connection progress", () => {
    const attempts = [
        {
            exerciseId: "exercise-1",
            threadId: "thread-1",
            messageIndex: 1,
            exerciseTitle: "DBMS Transaction States",
            topic: "DBMS Transaction States",
            createdAt: new Date("2026-01-02T10:00:00Z"),
            results: [
                {
                    connectionId: "rollback-completed",
                    fromLabel: "Active",
                    label: "rollback completed",
                    correct: false,
                    usedHint: false,
                    firstTry: false,
                },
            ],
        },
        {
            exerciseId: "exercise-1",
            threadId: "thread-1",
            messageIndex: 1,
            exerciseTitle: "DBMS Transaction States",
            topic: "DBMS Transaction States",
            createdAt: new Date("2026-01-01T10:00:00Z"),
            results: [
                {
                    connectionId: "rollback-completed",
                    fromLabel: "Active",
                    label: "rollback completed",
                    correct: true,
                    usedHint: false,
                    firstTry: true,
                },
            ],
        },
    ];

    const summary = summarizePracticeAttempts(attempts);

    assert.equal(summary.totalAttempts, 2);
    assert.equal(summary.totalConnections, 2);
    assert.equal(summary.correctConnections, 1);
    assert.equal(summary.firstTryConnections, 1);
    assert.equal(summary.accuracyPercent, 50);
    assert.equal(summary.firstTryPercent, 50);
    assert.equal(summary.missedConnections.length, 1);
    assert.equal(
        summary.missedConnections[0].exerciseId,
        "exercise-1"
    );
    assert.equal(summary.missedConnections[0].attempts, 2);
    assert.equal(summary.missedConnections[0].lastCorrect, false);
});

test("source hashes change when the notes or diagram change", () => {
    const first = buildPracticeSourceHash({
        notes: transactionNotes,
        visualization: transactionVisualization,
    });
    const second = buildPracticeSourceHash({
        notes: `${transactionNotes} Extra sentence.`,
        visualization: transactionVisualization,
    });

    assert.notEqual(first, second);
    assert.equal(first.length, 64);
});

test("the seeded DBMS and water-cycle demos build their intended exercises", () => {
    const cases = [
        {
            threadId: "demo-dbms-transaction-states",
            connectionId: "rollback-completed",
            fromLabel: "Active",
            toLabel: "Aborted",
            label: "rollback completed",
            evidence: /rolled back moves to the aborted state/,
        },
        {
            threadId: "demo-water-cycle-diagram",
            connectionId: "droplets-grow-heavy",
            fromLabel: "Condensation",
            toLabel: "Precipitation",
            label: "droplets grow heavy",
            evidence: /precipitation falls/,
        },
    ];

    for (const expected of cases) {
        const thread = exampleThreads.find(
            (candidate) => candidate.threadId === expected.threadId
        );

        assert.ok(thread, `${expected.threadId} is seeded`);

        const notes = thread.messages.find(
            (message) => message.role === "user"
        )?.content;
        const assistant = thread.messages.find(
            (message) => message.visualization?.practice
        );

        assert.ok(assistant, `${expected.threadId} has practice metadata`);

        const exercise = buildPracticeExercise({
            notes,
            visualization: assistant.visualization,
            notesMessageIndex: 0,
        });

        assert.ok(exercise);
        assert.equal(exercise.connections.length, 1);
        assert.equal(
            exercise.connections[0].connectionId,
            expected.connectionId
        );
        assert.equal(
            exercise.connections[0].fromLabel,
            expected.fromLabel
        );
        assert.equal(
            exercise.connections[0].toLabel,
            expected.toLabel
        );
        assert.equal(exercise.connections[0].label, expected.label);
        assert.match(
            exercise.connections[0].evidence,
            expected.evidence
        );
        assert.ok(
            exercise.connections[0].options.some(
                (option) => option.id === exercise.connections[0].toId
            )
        );
        assert.deepEqual(exercise.maskedNodeIds, [exercise.connections[0].toId]);
    }
});
