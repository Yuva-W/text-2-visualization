import { createHash } from "node:crypto";

// A practice exercise hides one destination in a diagram and asks the student
// to rebuild that connection. The exercise is built from the Mermaid source and
// the notes the diagram came from, so the same engine works for any subject.
const MAX_OPTIONS = 4;
const MAX_EVIDENCE_LENGTH = 600;
const EVIDENCE_RADIUS = 180;

const STOP_WORDS = new Set([
    "the",
    "and",
    "for",
    "with",
    "from",
    "that",
    "this",
    "into",
    "then",
    "when",
    "what",
    "which",
    "after",
    "before",
    "your",
    "their",
    "they",
    "them",
    "will",
    "can",
    "may",
    "its",
    "has",
    "have",
    "are",
    "was",
    "were",
    "been",
    "being",
    "does",
    "did",
    "not",
    "but",
    "also",
    "more",
    "most",
    "some",
    "such",
    "only",
    "just",
    "very",
    "each",
    "other",
    "than",
    "over",
    "under",
    "between",
    "state",
    "stage",
    "step",
]);

export function normalizeWhitespace(value) {
    return String(value || "")
        .replace(/\s+/g, " ")
        .trim();
}

function stripQuotes(value) {
    return String(value || "")
        .trim()
        .replace(/^["']+|["']+$/g, "")
        .trim();
}

function normalizeKey(value) {
    return String(value || "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, "");
}

function significantTokens(value) {
    return [
        ...new Set(
            String(value || "")
                .toLowerCase()
                .split(/[^\p{L}\p{N}]+/u)
                .filter(
                    (token) =>
                        token.length >= 3 && !STOP_WORDS.has(token)
                )
        ),
    ];
}

function splitSentences(text) {
    return String(text || "")
        .split(/(?<=[.!?])\s+/)
        .map((sentence) => sentence.trim())
        .filter(Boolean);
}

function truncateEvidence(value) {
    const text = String(value || "").trim();

    if (text.length <= MAX_EVIDENCE_LENGTH) {
        return text;
    }

    // Keep an exact substring so the frontend can highlight it inside the
    // source notes without guessing where the sentence was cut.
    return text.slice(0, MAX_EVIDENCE_LENGTH).trimEnd();
}

export function getDiagramKind(mermaid) {
    const source = String(mermaid || "");

    if (/^\s*stateDiagram(?:-v2)?\b/m.test(source)) {
        return "state";
    }

    if (/^\s*(?:flowchart|graph)\b/m.test(source)) {
        return "flowchart";
    }

    return null;
}

function parseFlowchartNode(raw) {
    let trimmed = String(raw || "").trim();

    if (!trimmed) return null;

    // Inline class suffix, for example A["Start"]:::done.
    trimmed = trimmed.replace(/:::[\w-]+\s*$/, "").trim();

    const idMatch = trimmed.match(
        /^([A-Za-z0-9_][A-Za-z0-9_-]*)\s*(.*)$/s
    );

    if (!idMatch) return null;

    const id = idMatch[1];
    const rest = idMatch[2].trim();
    let label = id;

    if (rest) {
        const open = rest[0];
        const close =
            open === "["
                ? "]"
                : open === "("
                  ? ")"
                  : open === "{"
                    ? "}"
                    : open === ">"
                      ? "]"
                      : null;

        if (close) {
            let depth = 0;
            let closeIndex = -1;

            for (let index = 0; index < rest.length; index += 1) {
                if (rest[index] === open) {
                    depth += 1;
                } else if (rest[index] === close) {
                    depth -= 1;

                    if (depth === 0) {
                        closeIndex = index;
                        break;
                    }
                }
            }

            if (closeIndex > 0) {
                const content = rest
                    .slice(1, closeIndex)
                    .trim()
                    .replace(/^[\[\](){}]+|[\[\](){}]+$/g, "")
                    .trim();
                const cleaned = stripQuotes(content);

                if (cleaned) {
                    label = cleaned;
                }
            }
        }
    }

    return { id, label: label || id };
}

function parseFlowchart(mermaid) {
    const nodes = new Map();
    const edges = [];
    const lines = String(mermaid || "").split(/\r?\n/);

    for (const rawLine of lines) {
        const line = rawLine.replace(/%%%?.*$/, "").trim();

        if (!line) continue;
        if (/^(flowchart|graph)\b/i.test(line)) continue;
        if (
            /^(subgraph|end|direction|classDef|class|style|linkStyle|click|accTitle|accDescr)\b/i.test(
                line
            )
        ) {
            continue;
        }

        // Multiple nodes on one line are rare in generated diagrams and make
        // edge ownership ambiguous, so leave them out of the exercise.
        if (line.includes("&")) continue;

        if (!line.includes("-->")) {
            if (/^[A-Za-z0-9_][A-Za-z0-9_-]*\s*[[({>]/.test(line)) {
                const node = parseFlowchartNode(line);

                if (node) {
                    nodes.set(node.id, node.label);
                }
            }

            continue;
        }

        const parts = line.split("-->");
        let previous = null;

        for (let index = 0; index < parts.length; index += 1) {
            let part = parts[index].trim();
            let edgeLabel = "";

            if (index > 0) {
                const labelMatch = part.match(
                    /^\|([^|]*)\|\s*(.*)$/s
                );

                if (labelMatch) {
                    edgeLabel = stripQuotes(labelMatch[1]);
                    part = labelMatch[2].trim();
                }
            }

            const node = parseFlowchartNode(part);

            if (!node) {
                previous = null;
                continue;
            }

            const existing = nodes.get(node.id);

            if (
                !existing ||
                (node.label && node.label !== node.id)
            ) {
                nodes.set(node.id, node.label || existing || node.id);
            }

            if (previous && index > 0) {
                edges.push({
                    fromId: previous.id,
                    toId: node.id,
                    label: edgeLabel,
                });
            }

            previous = node;
        }
    }

    return { kind: "flowchart", nodes, edges };
}

function parseStateDiagram(mermaid) {
    const nodes = new Map();
    const aliases = new Map();
    const edges = [];
    const lines = String(mermaid || "").split(/\r?\n/);

    for (const rawLine of lines) {
        const line = rawLine.replace(/%%%?.*$/, "").trim();

        if (!line) continue;
        if (/^stateDiagram(?:-v2)?\b/i.test(line)) continue;
        if (
            /^(direction|classDef|class|note|hide|show)\b/i.test(line)
        ) {
            continue;
        }

        const aliasMatch = line.match(
            /^state\s+"([^"]+)"\s+as\s+([A-Za-z0-9_][A-Za-z0-9_.-]*)\s*$/i
        );

        if (aliasMatch) {
            aliases.set(aliasMatch[2], aliasMatch[1].trim());
            continue;
        }

        const transitionMatch = line.match(
            /^(\[\*\]|[A-Za-z0-9_][A-Za-z0-9_.-]*)\s*-->\s*(\[\*\]|[A-Za-z0-9_][A-Za-z0-9_.-]*)\s*(?::\s*(.+))?$/
        );

        if (!transitionMatch) continue;

        const fromId = transitionMatch[1];
        const toId = transitionMatch[2];
        const label = stripQuotes(transitionMatch[3] || "");

        if (fromId !== "[*]" && !nodes.has(fromId)) {
            nodes.set(fromId, fromId);
        }

        if (toId !== "[*]" && !nodes.has(toId)) {
            nodes.set(toId, toId);
        }

        edges.push({ fromId, toId, label });
    }

    for (const [id, label] of aliases) {
        if (
            nodes.has(id) ||
            edges.some(
                (edge) => edge.fromId === id || edge.toId === id
            )
        ) {
            nodes.set(id, label);
        }
    }

    return { kind: "state", nodes, edges };
}

export function parseMermaid(mermaid) {
    const kind = getDiagramKind(mermaid);

    if (kind === "state") {
        return parseStateDiagram(mermaid);
    }

    if (kind === "flowchart") {
        return parseFlowchart(mermaid);
    }

    return null;
}

function findNodeId(nodes, value) {
    if (!value) return null;

    const raw = String(value).trim();

    if (nodes.has(raw)) {
        return raw;
    }

    const key = normalizeKey(raw);

    for (const [id, label] of nodes) {
        if (
            normalizeKey(id) === key ||
            normalizeKey(label) === key
        ) {
            return id;
        }
    }

    return null;
}

function findEdge(edges, fromId, toId) {
    return (
        edges.find(
            (edge) =>
                edge.fromId === fromId &&
                edge.toId === toId &&
                edge.label
        ) ||
        edges.find(
            (edge) =>
                edge.fromId === fromId && edge.toId === toId
        ) ||
        null
    );
}

function buildOptions(nodes, correctId) {
    const entries = [];
    const seenLabels = new Set();

    for (const [id, label] of nodes) {
        if (id === "[*]") continue;

        const clean = String(label || id).trim();

        if (!clean) continue;

        const key = clean.toLowerCase();

        if (seenLabels.has(key)) {
            if (id === correctId) {
                const existingIndex = entries.findIndex(
                    (entry) => entry.label.toLowerCase() === key
                );

                if (existingIndex !== -1) {
                    entries[existingIndex] = {
                        id,
                        label: clean,
                    };
                }
            }

            continue;
        }

        seenLabels.add(key);
        entries.push({ id, label: clean });
    }

    if (!entries.some((entry) => entry.id === correctId)) {
        const label = nodes.get(correctId);

        if (!label) return [];

        entries.push({ id: correctId, label });
    }

    if (entries.length <= MAX_OPTIONS) {
        return entries;
    }

    // Keep the correct option plus the first distractors in diagram order.
    const selectedIds = new Set([correctId]);

    for (const entry of entries) {
        if (selectedIds.size >= MAX_OPTIONS) break;

        selectedIds.add(entry.id);
    }

    return entries.filter((entry) => selectedIds.has(entry.id));
}

function findEvidence(notes, edge, nodes) {
    const normalized = normalizeWhitespace(notes);

    if (!normalized) return "";

    const sentences = splitSentences(normalized);
    const toLabel = nodes.get(edge.toId) || edge.toId;
    const fromLabel = nodes.get(edge.fromId) || edge.fromId;
    const toTokens = significantTokens(toLabel);
    const fromTokens = significantTokens(fromLabel);
    const labelTokens = significantTokens(edge.label);

    let best = "";
    let bestScore = 0;

    for (const sentence of sentences) {
        const lower = sentence.toLowerCase();
        let score = 0;

        for (const token of toTokens) {
            if (lower.includes(token)) score += 3;
        }

        for (const token of labelTokens) {
            if (lower.includes(token)) score += 2;
        }

        for (const token of fromTokens) {
            if (lower.includes(token)) score += 1;
        }

        if (
            /\b(because|therefore|so|means|becomes|moves|leads|after|when|then|since)\b/.test(
                lower
            )
        ) {
            score += 1;
        }

        if (score > bestScore) {
            bestScore = score;
            best = sentence;
        }
    }

    if (best && bestScore > 0) {
        return truncateEvidence(best);
    }

    // No direct keyword match: use the first sentence that mentions any
    // significant token, then fall back to the opening sentence.
    for (const token of [
        ...toTokens,
        ...labelTokens,
        ...fromTokens,
    ]) {
        const found = sentences.find((sentence) =>
            sentence.toLowerCase().includes(token)
        );

        if (found) {
            return truncateEvidence(found);
        }
    }

    return truncateEvidence(sentences[0] || normalized);
}

export function buildNotesExcerpt(notes, evidence) {
    const normalized = normalizeWhitespace(notes);
    const needle = normalizeWhitespace(evidence);

    if (!normalized || !needle) {
        return needle;
    }

    const index = normalized.indexOf(needle);

    if (index === -1) {
        return needle;
    }

    const start = Math.max(0, index - EVIDENCE_RADIUS);
    const end = Math.min(
        normalized.length,
        index + needle.length + EVIDENCE_RADIUS
    );

    return `${start > 0 ? "…" : ""}${normalized.slice(start, end)}${
        end < normalized.length ? "…" : ""
    }`;
}

function buildConnectionId(fromId, toId) {
    return `connection-${fromId}-${toId}`
        .replace(/[^A-Za-z0-9_-]+/g, "-")
        .slice(0, 60);
}

function buildAutoConnection(parsed, notes) {
    const { nodes, edges } = parsed;
    const labelledEdges = edges.filter(
        (edge) =>
            edge.label &&
            edge.fromId !== "[*]" &&
            edge.toId !== "[*]" &&
            edge.fromId !== edge.toId
    );

    let edge = labelledEdges[0] || null;

    if (!edge) {
        const outgoing = new Map();

        for (const candidate of edges) {
            if (
                candidate.fromId === "[*]" ||
                candidate.toId === "[*]" ||
                candidate.fromId === candidate.toId
            ) {
                continue;
            }

            const list = outgoing.get(candidate.fromId) || [];
            list.push(candidate);
            outgoing.set(candidate.fromId, list);
        }

        for (const list of outgoing.values()) {
            if (list.length === 1) {
                edge = list[0];
                break;
            }
        }
    }

    if (!edge) return null;

    const fromLabel = nodes.get(edge.fromId) || edge.fromId;
    const toLabel = nodes.get(edge.toId) || edge.toId;
    const edgeLabel = edge.label || "";
    const label = edgeLabel || "next step";
    const evidence = findEvidence(notes, edge, nodes);
    const explanation = edgeLabel
        ? `The arrow labelled "${edgeLabel}" leads from "${fromLabel}" to "${toLabel}".`
        : `The only arrow leaving "${fromLabel}" leads to "${toLabel}".`;
    const hint = edgeLabel
        ? `Read the arrow label "${edgeLabel}" and think about what happens after "${fromLabel}".`
        : `Look at the only arrow leaving "${fromLabel}". Which state or step comes next?`;

    return {
        connectionId: buildConnectionId(edge.fromId, edge.toId),
        fromId: edge.fromId,
        fromLabel,
        toId: edge.toId,
        toLabel,
        label,
        edgeLabel,
        evidence,
        hint,
        explanation,
    };
}

function buildCuratedConnection(curated, parsed, notes) {
    const fromId = findNodeId(parsed.nodes, curated.from);
    const toId = findNodeId(parsed.nodes, curated.to);

    if (!fromId || !toId || fromId === toId) {
        return null;
    }

    const edge = findEdge(parsed.edges, fromId, toId);
    const edgeLabel = curated.label || edge?.label || "";
    const label = edgeLabel || "next step";
    const fromLabel = parsed.nodes.get(fromId) || fromId;
    const toLabel =
        curated.toLabel || parsed.nodes.get(toId) || toId;

    const normalizedNotes = normalizeWhitespace(notes);
    const curatedEvidence = normalizeWhitespace(
        curated.evidence || ""
    );
    let evidence = "";

    if (curatedEvidence) {
        const index = normalizedNotes
            .toLowerCase()
            .indexOf(curatedEvidence.toLowerCase());

        if (index !== -1) {
            // Quote the notes exactly as the student wrote them.
            evidence = normalizedNotes.slice(
                index,
                index + curatedEvidence.length
            );
        }
    }

    if (!evidence) {
        evidence = findEvidence(
            notes,
            { fromId, toId, label: edgeLabel },
            parsed.nodes
        );
    }

    return {
        connectionId:
            curated.id || buildConnectionId(fromId, toId),
        fromId,
        fromLabel,
        toId,
        toLabel,
        label,
        edgeLabel,
        evidence,
        hint:
            curated.hint ||
            `Read the arrow label "${label}" and think about what happens after "${fromLabel}".`,
        explanation:
            curated.explanation ||
            `The arrow labelled "${label}" leads from "${fromLabel}" to "${toLabel}".`,
    };
}

export function buildPracticeExercise({
    notes = "",
    visualization,
    notesMessageIndex = null,
}) {
    const mermaid = visualization?.diagram?.mermaid;
    const parsed = parseMermaid(mermaid);

    if (!parsed || parsed.nodes.size < 2) {
        return null;
    }

    const curated = visualization.practice;
    let connection = null;

    if (curated?.connections?.length) {
        connection = buildCuratedConnection(
            curated.connections[0],
            parsed,
            notes
        );
    }

    if (!connection) {
        connection = buildAutoConnection(parsed, notes);
    }

    if (!connection) {
        return null;
    }

    const options = buildOptions(parsed.nodes, connection.toId);

    if (options.length < 2) {
        return null;
    }

    const instructions =
        curated?.instructions ||
        (connection.edgeLabel
            ? `The destination of the arrow labelled "${connection.edgeLabel}" is hidden. Choose the state or step that completes it.`
            : `The destination of the only arrow leaving "${connection.fromLabel}" is hidden. Choose the state or step that completes it.`);

    return {
        title:
            curated?.title ||
            `Rebuild: ${visualization.title || "this diagram"}`,
        instructions,
        topic: visualization.title || "Diagram practice",
        language: visualization.language || "en",
        diagramType: visualization.diagram.diagramType,
        mermaid,
        // Store normalized notes so the evidence sentence is always an exact
        // substring of the text used for the feedback excerpt.
        notes: normalizeWhitespace(notes),
        notesMessageIndex,
        maskedNodeIds: [connection.toId],
        connections: [
            {
                ...connection,
                options,
            },
        ],
    };
}

export function toPublicPractice(exercise) {
    const value =
        typeof exercise?.toObject === "function"
            ? exercise.toObject()
            : exercise;

    if (!value) return null;

    return {
        exerciseId: value.exerciseId,
        title: value.title,
        instructions: value.instructions,
        topic: value.topic,
        language: value.language,
        notesMessageIndex: value.notesMessageIndex,
        diagram: {
            diagramType: value.diagramType,
            mermaid: value.mermaid,
        },
        maskedNodeIds: value.maskedNodeIds || [],
        connections: (value.connections || []).map((connection) => ({
            id: connection.connectionId,
            fromId: connection.fromId,
            fromLabel: connection.fromLabel,
            label: connection.label,
            hint: connection.hint,
            options: connection.options,
        })),
    };
}

export function buildPracticeSourceHash({
    notes,
    visualization,
}) {
    return createHash("sha256")
        .update(normalizeWhitespace(notes))
        .update("\n")
        .update(visualization?.diagram?.mermaid || "")
        .update("\n")
        .update(JSON.stringify(visualization?.practice || null))
        .digest("hex");
}

export function summarizePracticeAttempts(attempts = []) {
    const results = attempts.flatMap((attempt) =>
        (attempt.results || []).map((result) => ({
            ...result,
            attempt,
        }))
    );

    const totalConnections = results.length;
    const correctConnections = results.filter(
        (result) => result.correct
    ).length;
    const firstTryConnections = results.filter(
        (result) => result.firstTry
    ).length;
    const hintUses = results.filter(
        (result) => result.usedHint
    ).length;

    const latestByConnection = new Map();
    const attemptCounts = new Map();

    for (const attempt of attempts) {
        for (const result of attempt.results || []) {
            const key = `${attempt.exerciseId}:${result.connectionId}`;

            attemptCounts.set(
                key,
                (attemptCounts.get(key) || 0) + 1
            );

            if (!latestByConnection.has(key)) {
                latestByConnection.set(key, { attempt, result });
            }
        }
    }

    const missedConnections = [...latestByConnection.entries()]
        .filter(
            ([, { result }]) =>
                !result.correct || result.usedHint
        )
        .map(([key, { attempt, result }]) => ({
            key,
            exerciseId: attempt.exerciseId,
            threadId: attempt.threadId,
            messageIndex: attempt.messageIndex,
            exerciseTitle: attempt.exerciseTitle,
            topic: attempt.topic,
            connectionId: result.connectionId,
            fromLabel: result.fromLabel,
            label: result.label,
            usedHint: result.usedHint,
            lastCorrect: result.correct,
            lastAttemptAt: attempt.createdAt,
            attempts: attemptCounts.get(key) || 1,
        }))
        .sort(
            (a, b) =>
                new Date(b.lastAttemptAt) -
                new Date(a.lastAttemptAt)
        )
        .slice(0, 5);

    return {
        totalAttempts: attempts.length,
        totalConnections,
        correctConnections,
        firstTryConnections,
        hintUses,
        accuracyPercent: totalConnections
            ? Math.round(
                  (correctConnections / totalConnections) * 100
              )
            : 0,
        firstTryPercent: totalConnections
            ? Math.round(
                  (firstTryConnections / totalConnections) * 100
              )
            : 0,
        missedConnections,
    };
}
