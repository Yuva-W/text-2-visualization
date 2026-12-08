import { useEffect, useRef, useState } from "react";
import mermaid from "mermaid";

const FONT_FAMILY =
    '"Segoe UI", "Nirmala UI", "Noto Sans", "Noto Sans Devanagari", "Noto Sans Kannada", Arial, Helvetica, sans-serif';

// Mermaid renders through temporary DOM nodes keyed by the ID it receives.
// A global sequence keeps every render unique, even across StrictMode effect
// replays, remounts, and multiple diagrams on the same page.
let renderSequence = 0;

mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "dark",
    fontFamily: FONT_FAMILY,
    // SVG text labels keep PNG export from tainting the canvas.
    htmlLabels: false,
    // We render errors ourselves; Mermaid's built-in error diagram can leave
    // temporary DOM nodes behind.
    suppressErrorRendering: true,
    // Timelines and gantt charts have a natural horizontal reading direction.
    // Keep their intrinsic width so labels stay legible and let the wrapper
    // scroll instead of shrinking the whole diagram into unreadable type.
    gantt: {
        useMaxWidth: false,
        barHeight: 24,
        fontSize: 12,
        sectionFontSize: 12,
    },
    timeline: {
        useMaxWidth: false,
    },
    themeVariables: {
        background: "#0a1117",
        primaryColor: "#14232d",
        primaryTextColor: "#e8eef2",
        primaryBorderColor: "#334b57",
        secondaryColor: "#0e1922",
        tertiaryColor: "#0e1922",
        lineColor: "#617582",
        edgeLabelBackground: "#0e1922",
        clusterBkg: "#0a1117",
        titleColor: "#e8eef2",
    },
});

const SVG_NS = "http://www.w3.org/2000/svg";

function matchesNodeId(node, ids) {
    if (!ids.length) return false;

    const dataId = node.getAttribute("data-id");
    const elementId = node.id || "";

    return ids.some((nodeId) => {
        if (!nodeId) return false;
        if (dataId === nodeId) return true;

        const escaped = nodeId.replace(
            /[.*+?^${}()|[\]\\]/g,
            "\\$&"
        );

        return new RegExp(`(^|-)${escaped}(-\\d+)?$`).test(
            elementId
        );
    });
}

function restoreMaskedLabels(root) {
    root.querySelectorAll("[data-practice-mask]").forEach((node) => {
        node.remove();
    });

    root.querySelectorAll("[data-practice-masked-label]").forEach(
        (node) => {
            node.removeAttribute("data-practice-masked-label");
            node.removeAttribute("aria-hidden");
        }
    );
}

function maskNodeLabel(node) {
    // Mermaid can render labels as SVG <text> or as an HTML span inside a
    // foreignObject. Only SVG text has getBBox(), so prefer it when present.
    const label = [...node.querySelectorAll(".nodeLabel, text")].find(
        (candidate) => typeof candidate.getBBox === "function"
    );

    if (!label) return;

    let box;

    try {
        box = label.getBBox();
    } catch {
        return;
    }

    if (!box || box.width === 0 || box.height === 0) return;

    const parent = label.parentNode || node;
    const padding = Math.max(6, box.height * 0.22);
    const overlay = document.createElementNS(SVG_NS, "g");

    overlay.setAttribute("data-practice-mask", "true");
    overlay.setAttribute("pointer-events", "none");

    const rect = document.createElementNS(SVG_NS, "rect");

    rect.setAttribute("x", box.x - padding);
    rect.setAttribute("y", box.y - padding);
    rect.setAttribute("width", box.width + padding * 2);
    rect.setAttribute("height", box.height + padding * 2);
    rect.setAttribute("rx", "6");
    rect.setAttribute("fill", "#0e1922");
    rect.setAttribute("stroke", "#c9f27a");
    rect.setAttribute("stroke-width", "1.5");
    rect.setAttribute("stroke-dasharray", "5 4");

    const question = document.createElementNS(SVG_NS, "text");

    question.setAttribute("x", box.x + box.width / 2);
    question.setAttribute("y", box.y + box.height / 2);
    question.setAttribute("fill", "#c9f27a");
    question.setAttribute("font-size", String(Math.max(14, box.height)));
    question.setAttribute("font-weight", "700");
    question.setAttribute("text-anchor", "middle");
    question.setAttribute("dominant-baseline", "central");
    question.textContent = "?";

    overlay.appendChild(rect);
    overlay.appendChild(question);
    parent.appendChild(overlay);

    label.setAttribute("data-practice-masked-label", "true");
    label.setAttribute("aria-hidden", "true");
}

function DiagramView({ code, highlightIds, maskedNodeIds }) {
    const [svg, setSvg] = useState("");
    const [error, setError] = useState("");
    const containerRef = useRef(null);
    const highlightKey = Array.isArray(highlightIds)
        ? highlightIds.join("|")
        : "";
    const maskedKey = Array.isArray(maskedNodeIds)
        ? maskedNodeIds.join("|")
        : "";
    const isWideDiagram = /^\s*(timeline|gantt)\b/m.test(code);

    useEffect(() => {
        let cancelled = false;

        async function renderDiagram() {
            setError("");
            setSvg("");

            // Mermaid keeps temporary elements under the ID it is given.
            // StrictMode intentionally runs this effect twice, so reusing one
            // ID lets one render remove the other render's container and
            // triggers "Cannot read properties of null (reading 'firstChild')".
            const renderId = `mermaid-diagram-${++renderSequence}`;

            // Mermaid treats __name__ as Markdown emphasis inside diagrams.
            // Swap Python dunders for same-length placeholders while
            // rendering, then restore the underscores in the SVG. Limit this
            // to class diagrams so intentional Markdown emphasis in other
            // diagram types is left alone.
            const isClassDiagram = /^\s*classDiagram\b/m.test(code);
            const renderCode = isClassDiagram
                ? code.replace(
                      /__([A-Za-z][A-Za-z0-9_]*)__/g,
                      "@@$1@@"
                  )
                : code;

            try {
                const result = await mermaid.render(renderId, renderCode);

                if (!cancelled) {
                    setSvg(
                        isClassDiagram
                            ? result.svg.replace(
                                  /@@([A-Za-z][A-Za-z0-9_]*)@@/g,
                                  "__$1__"
                              )
                            : result.svg
                    );
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err?.message || "The diagram could not be rendered"
                    );
                }
            } finally {
                document.getElementById(renderId)?.remove();
            }
        }

        renderDiagram();

        return () => {
            cancelled = true;
        };
    }, [code]);

    useEffect(() => {
        const root = containerRef.current;

        if (!root) return;

        const activeIds = highlightKey
            ? highlightKey.split("|").filter(Boolean)
            : [];

        root.querySelectorAll("g.node").forEach((node) => {
            node.classList.toggle(
                "is-highlighted",
                matchesNodeId(node, activeIds)
            );
        });
    }, [svg, highlightKey]);

    useEffect(() => {
        const root = containerRef.current;

        if (!root) return;

        restoreMaskedLabels(root);

        const ids = maskedKey ? maskedKey.split("|").filter(Boolean) : [];

        if (!ids.length) return;

        root.querySelectorAll("g.node").forEach((node) => {
            if (matchesNodeId(node, ids)) {
                maskNodeLabel(node);
            }
        });
    }, [svg, maskedKey]);

    if (error) {
        return (
            <div className="space-y-3">
                <p className="rounded-lg bg-red-950/40 p-3 text-sm text-red-400">
                    {error}
                </p>
                <pre className="overflow-x-auto rounded-lg bg-ink-950/60 p-3 text-xs text-mist">
                    {code}
                </pre>
            </div>
        );
    }

    if (!svg) {
        return (
            <p className="p-6 text-center text-sm text-mist">
                Rendering diagram...
            </p>
        );
    }

    return (
        <div
            ref={containerRef}
            className={`mermaid-output mermaid-animate flex w-full overflow-x-auto ${
                isWideDiagram ? "mermaid-wide" : "justify-center"
            }`}
            dangerouslySetInnerHTML={{ __html: svg }}
        />
    );
}

export default DiagramView;
