// Diagram practice is kept in the codebase but hidden by default. Set
// VITE_ENABLE_DIAGRAM_PRACTICE=true to expose the Practise button and the
// matching progress section.
export const DIAGRAM_PRACTICE_ENABLED =
    String(
        import.meta.env?.VITE_ENABLE_DIAGRAM_PRACTICE || ""
    ).toLowerCase() === "true";
