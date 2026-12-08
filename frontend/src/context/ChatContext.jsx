/* eslint-disable react-refresh/only-export-components */

import {
    createContext,
    useContext,
    useState,
    useCallback,
    useEffect,
    useRef,
} from "react";

import {
    getThreads,
    getThread,
    deleteThread as deleteThreadApi,
    sendMessage as sendMessageApi,
} from "../services/api.js";
import { deleteDocumentsByThread } from "../utils/documentStore.js";

const ChatContext = createContext(null);

export function ChatProvider({ children }) {
    const [threads, setThreads] = useState([]);
    const [activeThreadId, setActiveThreadId] = useState(null);
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [retryRequest, setRetryRequest] = useState(null);
    const [practiceRequest, setPracticeRequest] = useState(null);
    const [quizRequest, setQuizRequest] = useState(null);

    const requestId = useRef(0);
    const activeThreadRef = useRef(null);
    const loadingRef = useRef(false);
    const practiceRequestId = useRef(0);
    const quizRequestId = useRef(0);

    // Progress can reopen a saved exercise in the chat. The request carries a
    // monotonic id so asking for the same connection twice still reopens it.
    const openPractice = useCallback((request) => {
        practiceRequestId.current += 1;
        setPracticeRequest({
            ...request,
            requestId: practiceRequestId.current,
        });
    }, []);

    // The same hand-off lets progress reopen a quiz that was already generated
    // and stored, instead of paying for a new model call.
    const openQuiz = useCallback((request) => {
        quizRequestId.current += 1;
        setQuizRequest({
            ...request,
            requestId: quizRequestId.current,
        });
    }, []);

    const fetchThreads = useCallback(async () => {
        try {
            const data = await getThreads();
            setThreads(Array.isArray(data) ? data : []);
        } catch (err) {
            setError(err.message || "Failed to load conversations");
        }
    }, []);

    useEffect(() => {
        // Initial load only; fetchThreads updates state after its request resolves.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchThreads();
    }, [fetchThreads]);

    const createThread = useCallback(() => {
        const threadId = crypto.randomUUID();

        requestId.current++;
        activeThreadRef.current = threadId;

        setActiveThreadId(threadId);
        setMessages([]);
        setError("");
        setRetryRequest(null);

        return threadId;
    }, []);

    const setActiveThread = useCallback(async (threadId) => {
        const currentRequest = ++requestId.current;

        activeThreadRef.current = threadId;
        setActiveThreadId(threadId);
        setError("");
        setRetryRequest(null);

        const existingThread = threads.find(
            (thread) => thread.threadId === threadId
        );

        setMessages(existingThread?.messages || []);

        try {
            const thread = await getThread(threadId);

            if (requestId.current === currentRequest) {
                setMessages(thread.messages || []);
            }
        } catch (err) {
            if (requestId.current === currentRequest) {
                setError(err.message || "Failed to load conversation");
            }
        }
    }, [threads]);

    const runSendMessage = useCallback(
        async ({ threadId, text, language, options, appendUser }) => {
            if (!text || loadingRef.current) return undefined;

            const targetThreadId =
                threadId || activeThreadRef.current || crypto.randomUUID();
            const currentRequest = ++requestId.current;

            activeThreadRef.current = targetThreadId;
            loadingRef.current = true;

            setActiveThreadId(targetThreadId);
            setError("");
            setLoading(true);

            if (appendUser) {
                setMessages((prev) => [
                    ...prev,
                    { role: "user", content: text },
                ]);
            }

            try {
                const data = await sendMessageApi(
                    targetThreadId,
                    text,
                    language,
                    options
                );

                if (!data.reply) {
                    throw new Error("The backend returned no AI reply");
                }

                if (activeThreadRef.current === targetThreadId) {
                    setMessages((prev) => [
                        ...prev,
                        {
                            role: "assistant",
                            content: data.reply,
                            visualization: data.visualization || null,
                            sources: data.sources || options.sources || [],
                        },
                    ]);
                }

                setRetryRequest(null);
                await fetchThreads();
            } catch (err) {
                if (activeThreadRef.current === targetThreadId) {
                    const retryHint = err.retryAfter
                        ? ` Try again in about ${err.retryAfter}s.`
                        : "";

                    setError(
                        `${err.message || "Failed to send message"}${retryHint}`
                    );

                    // Keep the failed turn so the error banner can retry it
                    // without making the student type the prompt again. Stale
                    // prompts and invalid requests are not retryable.
                    if (
                        !err.status ||
                        err.status === 429 ||
                        err.status >= 500
                    ) {
                        setRetryRequest({
                            threadId: targetThreadId,
                            text,
                            language,
                            options,
                        });
                    } else {
                        setRetryRequest(null);
                    }
                }
            } finally {
                loadingRef.current = false;
                setLoading(false);
            }

            return currentRequest;
        },
        [fetchThreads]
    );

    const sendMessage = useCallback(
        (content, language = "auto", options = {}) => {
            const text = content.trim();

            if (!text) return undefined;

            setRetryRequest(null);

            return runSendMessage({
                text,
                language,
                options,
                appendUser: true,
            });
        },
        [runSendMessage]
    );

    const retryLastMessage = useCallback(() => {
        if (!retryRequest || loadingRef.current) return undefined;

        // The optimistic user message is already in the transcript and the
        // backend kept it, so the retry must not append it twice.
        return runSendMessage({
            ...retryRequest,
            options: { ...retryRequest.options, retry: true },
            appendUser: false,
        });
    }, [retryRequest, runSendMessage]);

    const deleteThread = useCallback(async (threadId) => {
        try {
            await deleteThreadApi(threadId);
            await deleteDocumentsByThread(threadId).catch(() => {});

            setThreads((prev) =>
                prev.filter((thread) => thread.threadId !== threadId)
            );

            if (activeThreadRef.current === threadId) {
                requestId.current++;
                activeThreadRef.current = null;

                setActiveThreadId(null);
                setMessages([]);
                setError("");
                setRetryRequest(null);
            }
        } catch (err) {
            setError(err.message || "Failed to delete conversation");
        }
    }, []);

    const value = {
        threads,
        activeThreadId,
        messages,
        loading,
        error,
        canRetry: Boolean(retryRequest),
        fetchThreads,
        createThread,
        setActiveThread,
        sendMessage,
        retryLastMessage,
        deleteThread,
        practiceRequest,
        openPractice,
        quizRequest,
        openQuiz,
    };

    return (
        <ChatContext.Provider value={value}>
            {children}
        </ChatContext.Provider>
    );
}

export function useChatContext() {
    const context = useContext(ChatContext);

    if (!context) {
        throw new Error(
            "useChatContext must be used inside ChatProvider"
        );
    }

    return context;
}

export function useThreads() {
    const {
        threads,
        fetchThreads,
        createThread,
        deleteThread,
    } = useChatContext();

    return { threads, fetchThreads, createThread, deleteThread };
}

export function useActiveThread() {
    const {
        activeThreadId,
        messages,
        setActiveThread,
    } = useChatContext();

    return {
        activeThreadId,
        messages,
        switchThread: setActiveThread,
    };
}

export function useChat() {
    const { sendMessage, retryLastMessage, canRetry, loading, error } =
        useChatContext();

    return { sendMessage, retryLastMessage, canRetry, loading, error };
}

export function usePracticeNavigation() {
    const { practiceRequest, openPractice } = useChatContext();

    return { practiceRequest, openPractice };
}

export function useQuizNavigation() {
    const { quizRequest, openQuiz } = useChatContext();

    return { quizRequest, openQuiz };
}
