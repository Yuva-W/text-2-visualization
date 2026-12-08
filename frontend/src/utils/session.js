const STORAGE_KEY = "t2v.sessionId";
const MAX_SESSION_ID_LENGTH = 100;

let memorySessionId = null;

function createSessionId() {
    if (globalThis.crypto?.randomUUID) {
        return globalThis.crypto.randomUUID();
    }

    return `t2v-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}${Math.random().toString(36).slice(2)}`;
}

// A `?session=...` link lets the demo seed open the dashboard without asking
// the reader to edit localStorage. It overrides the stored ID for that visit
// only, so a shared demo link does not replace someone's own progress.
function readSessionFromUrl() {
    try {
        const value = new URLSearchParams(window.location.search).get(
            "session"
        );
        const trimmed = (value || "").trim();

        if (!trimmed || trimmed.length > MAX_SESSION_ID_LENGTH) {
            return null;
        }

        return trimmed;
    } catch {
        return null;
    }
}

export function getSessionId() {
    const override = readSessionFromUrl();

    if (override) {
        return override;
    }

    try {
        const existing = window.localStorage.getItem(STORAGE_KEY);

        if (existing) {
            return existing;
        }

        const nextId = createSessionId();
        window.localStorage.setItem(STORAGE_KEY, nextId);
        return nextId;
    } catch {
        if (!memorySessionId) {
            memorySessionId = createSessionId();
        }

        return memorySessionId;
    }
}
