export const DEFAULT_CHUNK_CHARS = 1200;
export const DEFAULT_CHUNK_OVERLAP = 150;
export const DEFAULT_MAX_CONTEXT_CHARS = 6000;
export const DEFAULT_MAX_CHUNKS = 6;

const STOPWORDS = new Set([
    "a",
    "about",
    "above",
    "after",
    "again",
    "against",
    "all",
    "also",
    "am",
    "an",
    "and",
    "any",
    "are",
    "as",
    "at",
    "be",
    "because",
    "been",
    "before",
    "being",
    "below",
    "between",
    "both",
    "but",
    "by",
    "can",
    "could",
    "did",
    "do",
    "does",
    "doing",
    "down",
    "during",
    "each",
    "few",
    "for",
    "from",
    "further",
    "had",
    "has",
    "have",
    "having",
    "he",
    "her",
    "here",
    "hers",
    "herself",
    "him",
    "himself",
    "his",
    "how",
    "i",
    "if",
    "in",
    "into",
    "is",
    "it",
    "its",
    "itself",
    "just",
    "me",
    "more",
    "most",
    "my",
    "myself",
    "no",
    "nor",
    "not",
    "now",
    "of",
    "off",
    "on",
    "once",
    "only",
    "or",
    "other",
    "our",
    "ours",
    "ourselves",
    "out",
    "over",
    "own",
    "same",
    "she",
    "should",
    "so",
    "some",
    "such",
    "than",
    "that",
    "the",
    "their",
    "theirs",
    "them",
    "themselves",
    "then",
    "there",
    "these",
    "they",
    "this",
    "those",
    "through",
    "to",
    "too",
    "under",
    "until",
    "up",
    "very",
    "was",
    "we",
    "were",
    "what",
    "when",
    "where",
    "which",
    "while",
    "who",
    "whom",
    "why",
    "will",
    "with",
    "would",
    "you",
    "your",
    "yours",
    "yourself",
    "yourselves",
    "explain",
    "tell",
    "give",
    "please",
    "document",
    "pdf",
    "notes",
    "according",
    "say",
    "says",
    "said",
    "mention",
    "mentions",
    "page",
    "pages",
    "from",
    "about",
    "this",
    "that",
]);

const SUMMARY_PATTERN =
    /\b(summar(?:y|ize|ise)|overview|key points|main points|whole document|entire document|tl;?dr)\b|सारांश|ಸಾರಾಂಶ/i;

export function tokenize(value) {
    const matches =
        String(value || "")
            .toLowerCase()
            // \p{M} keeps Indic vowel signs and viramas attached to their
            // letters; without it, Hindi and Kannada words split mid-syllable.
            .match(/[\p{L}\p{M}\p{N}]+/gu) || [];

    return matches.filter(
        (token) => token.length > 1 && !STOPWORDS.has(token)
    );
}

function splitBoundary(text, start, maxChars) {
    const hardEnd = Math.min(text.length, start + maxChars);

    if (hardEnd >= text.length) return text.length;

    const window = text.slice(start, hardEnd);
    const candidates = [
        window.lastIndexOf(". "),
        window.lastIndexOf("? "),
        window.lastIndexOf("! "),
        window.lastIndexOf("\n"),
        window.lastIndexOf("। "),
        window.lastIndexOf("।"),
    ];
    const sentenceEnd = Math.max(...candidates);

    if (sentenceEnd > maxChars * 0.55) {
        return start + sentenceEnd + 1;
    }

    const space = window.lastIndexOf(" ");

    if (space > maxChars * 0.6) {
        return start + space;
    }

    return hardEnd;
}

export function chunkPages(
    pages,
    {
        maxChars = DEFAULT_CHUNK_CHARS,
        overlapChars = DEFAULT_CHUNK_OVERLAP,
    } = {}
) {
    const chunks = [];
    const limit = Math.max(200, Math.floor(maxChars) || DEFAULT_CHUNK_CHARS);
    const overlap = Math.max(
        0,
        Math.min(
            Math.floor(overlapChars) || 0,
            Math.floor(limit * 0.4)
        )
    );

    for (const page of pages || []) {
        const text = String(page?.text || "").trim();
        const pageNumber = Number(page?.pageNumber);

        if (!text || !Number.isInteger(pageNumber)) continue;

        let start = 0;
        let chunkIndex = 0;

        while (start < text.length) {
            const end = splitBoundary(text, start, limit);
            const chunkText = text.slice(start, end).trim();

            if (chunkText.length >= 40) {
                chunks.push({
                    id: `p${pageNumber}-c${chunkIndex}`,
                    page: pageNumber,
                    text: chunkText,
                });
                chunkIndex += 1;
            }

            if (end >= text.length) break;

            start = Math.max(end - overlap, start + 1);
        }
    }

    return chunks;
}

function withTerms(chunks) {
    return (chunks || []).map((chunk) => {
        const tokens = tokenize(chunk.text);
        const termFreq = new Map();

        for (const token of tokens) {
            termFreq.set(token, (termFreq.get(token) || 0) + 1);
        }

        return {
            ...chunk,
            tokens,
            termFreq,
            length: Math.max(1, tokens.length),
        };
    });
}

export function rankChunks(chunks, query) {
    const queryTerms = [...new Set(tokenize(query))];

    if (!queryTerms.length) return [];

    const indexed = withTerms(chunks);
    const total = indexed.length;

    if (!total) return [];

    const averageLength =
        indexed.reduce((sum, chunk) => sum + chunk.length, 0) / total;
    const documentFrequency = new Map();

    for (const term of queryTerms) {
        let count = 0;

        for (const chunk of indexed) {
            if (chunk.termFreq.has(term)) count += 1;
        }

        documentFrequency.set(term, count);
    }

    const k1 = 1.2;
    const b = 0.75;

    return indexed
        .map((chunk) => {
            let score = 0;

            for (const term of queryTerms) {
                const frequency = chunk.termFreq.get(term) || 0;

                if (!frequency) continue;

                const df = documentFrequency.get(term) || 0;
                const idf = Math.log(
                    1 + (total - df + 0.5) / (df + 0.5)
                );
                const denominator =
                    frequency +
                    k1 *
                        (1 - b + (b * chunk.length) / averageLength);

                score += idf * ((frequency * (k1 + 1)) / denominator);
            }

            return { ...chunk, score };
        })
        .filter((chunk) => chunk.score > 0)
        .sort((left, right) => right.score - left.score);
}

function sampleEvenly(chunks, maxChunks) {
    if (!chunks.length || maxChunks <= 0) return [];

    const sorted = [...chunks].sort((left, right) => {
        if (left.page !== right.page) return left.page - right.page;
        return String(left.id).localeCompare(String(right.id));
    });

    if (sorted.length <= maxChunks) return sorted;

    const step = (sorted.length - 1) / (maxChunks - 1);
    const picked = [];

    for (let index = 0; index < maxChunks; index += 1) {
        const candidate = sorted[Math.round(index * step)];

        if (candidate && !picked.includes(candidate)) {
            picked.push(candidate);
        }
    }

    return picked;
}

export function buildContext(
    chunks,
    {
        maxChars = DEFAULT_MAX_CONTEXT_CHARS,
        maxChunks = DEFAULT_MAX_CHUNKS,
    } = {}
) {
    const selected = [];
    const sources = [];
    const seenPages = new Map();
    let used = 0;

    for (const chunk of chunks || []) {
        if (selected.length >= maxChunks) break;

        // Keep some page variety instead of letting one long page fill the
        // whole context budget.
        const pageCount = seenPages.get(chunk.page) || 0;

        if (pageCount >= 2) continue;

        const header = `[p. ${chunk.page}] `;
        const remaining = maxChars - used;

        if (remaining <= header.length + 80) break;

        const text =
            chunk.text.length > remaining - header.length
                ? chunk.text.slice(0, remaining - header.length)
                : chunk.text;
        const block = `${header}${text.trim()}`;

        selected.push(chunk);
        seenPages.set(chunk.page, pageCount + 1);
        used += block.length + 2;

        if (
            !sources.some(
                (source) =>
                    source.page === chunk.page &&
                    source.documentId === chunk.documentId
            )
        ) {
            sources.push({
                page: chunk.page,
                documentId: chunk.documentId || "",
                fileName: chunk.fileName || "",
                snippet: chunk.text.slice(0, 280).trim(),
            });
        }
    }

    return {
        context: selected
            .map((chunk) => `[p. ${chunk.page}] ${chunk.text.trim()}`)
            .join("\n\n")
            .slice(0, maxChars),
        sources,
        chunks: selected,
    };
}

export function selectDocumentContext({
    chunks,
    query,
    previousQuery = "",
    maxChars = DEFAULT_MAX_CONTEXT_CHARS,
    maxChunks = DEFAULT_MAX_CHUNKS,
} = {}) {
    if (!Array.isArray(chunks) || !chunks.length) {
        return { context: "", sources: [], chunks: [] };
    }

    if (SUMMARY_PATTERN.test(String(query || ""))) {
        return buildContext(sampleEvenly(chunks, maxChunks), {
            maxChars,
            maxChunks,
        });
    }

    const combinedQuery = `${query || ""} ${previousQuery || ""}`.trim();
    const ranked = rankChunks(chunks, combinedQuery);

    if (!ranked.length) {
        return buildContext(chunks, { maxChars, maxChunks });
    }

    return buildContext(ranked, { maxChars, maxChunks });
}

export function mergeDocumentChunks(documents) {
    const chunks = [];

    for (const document of documents || []) {
        for (const chunk of document.chunks || []) {
            chunks.push({
                ...chunk,
                documentId: document.documentId,
                fileName: document.fileName,
            });
        }
    }

    return chunks;
}
