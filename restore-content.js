//resolve xpaths to node dom
function resolveXPath(xpath) {
    if (!xpath) return null;
    try {
        const result = document.evaluate(
            xpath,
            document,
            null,
            XPathResult.FIRST_ORDERED_NODE_TYPE,
            null
        );
        return result.singleNodeValue;
    } catch {
        return null;
    }
}

function clampOffset(node, offset) {
    if (!node) return 0;
    if (node.nodeType === Node.TEXT_NODE) {
        return Math.max(0, Math.min(offset, node.nodeValue.length));
    }
    return Math.max(0, Math.min(offset, node.childNodes.length));
}

function createRangeFromHighlight(highlight) {
    const startNode = resolveXPath(highlight.startXPath);
    const endNode = resolveXPath(highlight.endXPath);
    if (!startNode || !endNode) return null;

    const startOffset = clampOffset(startNode, highlight.startOffset);
    const endOffset = clampOffset(endNode, highlight.endOffset);

    const range = document.createRange();
    range.setStart(startNode, startOffset);
    range.setEnd(endNode, endOffset);
    return range;
}

//2. Add a Context Fallback When XPaths Shift
function findRangeByContextFallback(highlight) {
    if (!highlight.text || !document.body) return null;

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const segments = [];
    let fullText = "";
    let current = walker.nextNode();

    while (current) {
        if (current.nodeValue.length > 0) {
            const start = fullText.length;
            fullText += current.nodeValue;
            segments.push({
                node: current,
                start,
                end: fullText.length
            });
        }
        current = walker.nextNode();
    }

    let bestMatch = null;
    let bestScore = -1;
    let searchFrom = 0;

    while (searchFrom < fullText.length) {
        const idx = fullText.indexOf(highlight.text, searchFrom);
        if (idx === -1) break;

        const actualPrefix = fullText.slice(Math.max(0, idx - (highlight.prefix?.length || 30)), idx);
        const actualSuffix = fullText.slice(
            idx + highlight.text.length,
            idx + highlight.text.length + (highlight.suffix?.length || 30)
        );

        let score = 0;
        if (highlight.prefix && actualPrefix.endsWith(highlight.prefix)) score += 2;
        else if (highlight.prefix && actualPrefix.includes(highlight.prefix.slice(-12))) score += 1;

        if (highlight.suffix && actualSuffix.startsWith(highlight.suffix)) score += 2;
        else if (highlight.suffix && actualSuffix.includes(highlight.suffix.slice(0, 12))) score += 1;

        if (score > bestScore) {
            bestScore = score;
            bestMatch = { start: idx, end: idx + highlight.text.length };
        }

        searchFrom = idx + 1;
    }

    if (!bestMatch || bestScore <= 0) return null;

    const startSeg = segments.find((s) => bestMatch.start >= s.start && bestMatch.start <= s.end);
    const endSeg = segments.find((s) => bestMatch.end >= s.start && bestMatch.end <= s.end);
    if (!startSeg || !endSeg) return null;

    const range = document.createRange();
    range.setStart(startSeg.node, clampOffset(startSeg.node, bestMatch.start - startSeg.start));
    range.setEnd(endSeg.node, clampOffset(endSeg.node, bestMatch.end - endSeg.start));
    return range;
}

//3. Restore Highlights on Load (and Avoid Duplicate Wrapping)
const restoredIds = new Set();

async function restoreHighlights() {
    try {
        const key = getPageKey();
        const data = await chrome.storage.local.get({ [key]: [] });
        const highlights = data[key];
        if (!Array.isArray(highlights) || highlights.length === 0) return;

        for (const highlight of highlights) {
            if (restoredIds.has(highlight.id)) continue;
            if (document.querySelector(`[data-highlight-id="${CSS.escape(highlight.id)}"]`)) {
                restoredIds.add(highlight.id);
                continue;
            }

            let range = createRangeFromHighlight(highlight);
            const exactMatch = range && range.toString() === highlight.text;

            if (!exactMatch) {
                range = findRangeByContextFallback(highlight);
            }

            if (!range) continue;

            const spans = wrapRangeWithHighlight(range, highlight.id);
            if (spans.length > 0) {
                restoredIds.add(highlight.id);
            }
        }
    } catch (err) {
        console.warn("Restore skipped in frame:", err);
    }
}

//4. Hook Restoration Into Page Load and Dynamic Updates
restoreHighlights();

let restoreTimer = null;
const observer = new MutationObserver((mutations) => {
    const hasExternalChange = mutations.some((m) =>
        Array.from(m.addedNodes).some(
            (node) =>
                node.nodeType === Node.ELEMENT_NODE &&
                !node.classList?.contains("ext-highlight") &&
                !node.querySelector?.(".ext-highlight")
        )
    );

    if (!hasExternalChange) return;

    clearTimeout(restoreTimer);
    restoreTimer = setTimeout(() => {
        restoreHighlights();
    }, 150);
});

if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
}