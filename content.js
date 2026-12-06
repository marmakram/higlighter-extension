function getValidRange() {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
        return null;
    }

    const range = selection.getRangeAt(0);
    const selectedText = range.toString();

    // Ignore whitespace-only highlights
    if (!selectedText.trim()) {
        return null;
    }

    // Optional: avoid highlighting inside inputs/textareas/editable widgets
    const container =
        range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
            ? range.commonAncestorContainer
            : range.commonAncestorContainer.parentElement;

    if (container && container.closest("input, textarea, [contenteditable='true']")) {
        return null;
    }

    return range;
}

function getFirstTextNode(root) {
    if (root.nodeType === Node.TEXT_NODE) {
        return root;
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    return walker.nextNode();
}

function getLastTextNode(root) {
    if (root.nodeType === Node.TEXT_NODE) {
        return root;
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let last = null;
    while (walker.nextNode()) {
        last = walker.currentNode;
    }
    return last;
}

function getXPath(node) {
    if (!node) return "";

    // If the node is a text node, compute its index among sibling text nodes
    if (node.nodeType === Node.TEXT_NODE) {
        const parent = node.parentNode;
        if (!parent) return "";

        let textIndex = 1;
        let sibling = parent.firstChild;
        while (sibling) {
            if (sibling === node) {
                return `${getXPath(parent)}/text()[${textIndex}]`;
            }
            if (sibling.nodeType === Node.TEXT_NODE) {
                textIndex++;
            }
            sibling = sibling.nextSibling;
        }
    }

    // Element node
    if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.id) {
            // IDs often anchor sections cleanly, though verify uniqueness in your app
            return `//*[@id="${node.id}"]`;
        }
        if (node === document.body) {
            return "/html/body";
        }

        const parent = node.parentNode;
        if (!parent) return "";

        let index = 1;
        let sibling = parent.firstElementChild;
        while (sibling) {
            if (sibling === node) {
                const tag = node.tagName.toLowerCase();
                return `${getXPath(parent)}/${tag}[${index}]`;
            }
            if (sibling.tagName === node.tagName) {
                index++;
            }
            sibling = sibling.nextElementSibling;
        }
    }

    return "";
}
function getSurroundingContext(range, contextLength = 30, rootOverride = null) {
    const container = range.commonAncestorContainer;
    const root =
        rootOverride ||
        (container.nodeType === Node.ELEMENT_NODE ? container : container.parentElement || document.body);

    // Range from start of root to start of selection -> prefix
    const prefixRange = document.createRange();
    prefixRange.setStart(root, 0);
    prefixRange.setEnd(range.startContainer, range.startOffset);
    const prefix = prefixRange.toString().slice(-contextLength);

    // Range from end of selection to end of root -> suffix
    const suffixRange = document.createRange();
    suffixRange.setStart(range.endContainer, range.endOffset);
    const endNode = getLastTextNode(root) || root;
    const endOffset =
        endNode.nodeType === Node.TEXT_NODE ? endNode.nodeValue.length : endNode.childNodes.length;
    suffixRange.setEnd(endNode, endOffset);
    const suffix = suffixRange.toString().slice(0, contextLength);

    return { prefix, suffix };
}

function normalizeUrl(href = window.location.href) {
    const url = new URL(href);
    url.hash = "";
    return url.toString();
}

function serializeRange(range) {
    const text = range.toString();
    if (!text.trim()) return null;

    const startTextNode = getFirstTextNode(range.startContainer);
    const endTextNode = getLastTextNode(range.endContainer);
    if (!startTextNode || !endTextNode) return null;

    const startOffset =
        range.startContainer.nodeType === Node.TEXT_NODE
            ? range.startOffset
            : 0;

    const endOffset =
        range.endContainer.nodeType === Node.TEXT_NODE
            ? range.endOffset
            : endTextNode.nodeValue.length;

    const { prefix, suffix } = getSurroundingContext(range);

    return {
        id: crypto.randomUUID(),
        url: normalizeUrl(),
        text,
        startXPath: getXPath(startTextNode),
        startOffset,
        endXPath: getXPath(endTextNode),
        endOffset,
        prefix,
        suffix,
        createdAt: Date.now()
    };
}

function getIntersectingTextNodes(range) {
    const root =
        range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
            ? range.commonAncestorContainer
            : range.commonAncestorContainer.parentElement || document.body;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let current = walker.nextNode();

    while (current) {
        if (range.intersectsNode(current) && current.nodeValue.length > 0) {
            nodes.push(current);
        }
        current = walker.nextNode();
    }

    return nodes;
}

function wrapRangeWithHighlight(range, highlightId) {
    const textNodes = getIntersectingTextNodes(range);
    const createdSpans = [];

    for (const node of textNodes) {
        const isStart =
            node === range.startContainer && range.startContainer.nodeType === Node.TEXT_NODE;
        const isEnd =
            node === range.endContainer && range.endContainer.nodeType === Node.TEXT_NODE;

        const start = isStart ? range.startOffset : 0;
        const end = isEnd ? range.endOffset : node.nodeValue.length;

        if (start >= end) continue;

        // Split from end to start so earlier offsets do not shift
        if (end < node.nodeValue.length) {
            node.splitText(end);
        }

        const target = start > 0 ? node.splitText(start) : node;

        const span = document.createElement("span");
        span.className = "ext-highlight";
        span.dataset.highlightId = highlightId;

        target.parentNode.insertBefore(span, target);
        span.appendChild(target);
        createdSpans.push(span);
    }

    return createdSpans;
}

function getPageKey(url = window.location.href) {
    const parsed = new URL(url);
    parsed.hash = "";
    return `highlights:${parsed.toString()}`;
}

async function saveHighlight(highlight) {
    const key = getPageKey();
    const data = await chrome.storage.local.get({ [key]: [] });
    const updated = [...data[key], highlight];
    await chrome.storage.local.set({ [key]: updated });
}

async function handleSelectionHighlight(range) {

    const highlight = serializeRange(range);
    if (!highlight) return;

    const spans = wrapRangeWithHighlight(range, highlight.id);
    if (spans.length === 0) return;

    window.getSelection()?.removeAllRanges();
    await saveHighlight(highlight);
}

// remove highlights by ID

function hasStorageLocal() {
    return Boolean(
        typeof chrome !== "undefined" &&
        chrome.storage &&
        chrome.storage.local &&
        typeof chrome.storage.local.get === "function" &&
        typeof chrome.storage.local.set === "function"
    );
}

function serializeRemainingSpan(span, fallbackItem) {
  if (!span || !span.parentNode) return null;

  const text = span.textContent || "";
  if (!text.trim()) return null;

  try {
    const range = document.createRange();
    const firstTextNode = getFirstTextNode(span);
    const lastTextNode = getLastTextNode(span);
    if (!firstTextNode || !lastTextNode) return null;

    range.setStart(firstTextNode, 0);
    range.setEnd(lastTextNode, lastTextNode.nodeValue.length);
    const serialized = typeof serializeRange === "function" ? serializeRange(range) : null;
    if (serialized && serialized.text) {
      const { prefix, suffix } = getSurroundingContext(range, 30, document.body);
      return {
        ...fallbackItem,
        ...serialized,
        text: serialized.text,
        startXPath: "",
        startOffset: 0,
        endXPath: "",
        endOffset: 0,
        prefix,
        suffix
      };
    }
  } catch (err) {
    console.warn("Fallback serialization used for split highlight:", err);
  }

  const prevText = span.previousSibling?.textContent || "";
  const nextText = span.nextSibling?.textContent || "";

  return {
    ...fallbackItem,
    text,
    startXPath: "",
    startOffset: 0,
    endXPath: "",
    endOffset: 0,
    prefix: prevText.slice(-30),
    suffix: nextText.slice(0, 30)
  };
}

async function syncHighlightsAfterRemoval(affectedIds) {
  if (!hasStorageLocal() || affectedIds.length === 0) return;

  const key = getPageKey();
  const data = await chrome.storage.local.get({ [key]: [] });
  const existing = Array.isArray(data[key]) ? data[key] : [];
  const nextList = [];
  const spanIdUpdates = [];

  for (const item of existing) {
    if (!affectedIds.includes(item.id)) {
      nextList.push(item);
      continue;
    }

    const remainingSpans = Array.from(
      document.querySelectorAll(`[data-highlight-id="${CSS.escape(item.id)}"]`)
    ).filter((el) => el.textContent && el.textContent.trim().length > 0);

    if (remainingSpans.length === 0) {
      continue;
    }

    remainingSpans.forEach((span, idx) => {
      const updated = serializeRemainingSpan(span, item);
      if (updated) {
        const id = idx === 0 ? item.id : `${item.id}_${idx}`;
        spanIdUpdates.push({ span, id });
        nextList.push({
          ...updated,
          id
        });
      }
    });
  }

  await chrome.storage.local.set({ [key]: nextList });
  spanIdUpdates.forEach(({ span, id }) => {
    span.dataset.highlightId = id;
  });
}

function getIntersectingHighlightSpans(range) {
    if (!range || range.collapsed) return [];

    const root =
        range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
            ? range.commonAncestorContainer
            : range.commonAncestorContainer.parentElement || document.body;

    const spans = [];

    // Check if the selection starts or ends inside an existing highlight span
    const startSpan =
        range.startContainer.nodeType === Node.ELEMENT_NODE
            ? range.startContainer.closest?.(".ext-highlight")
            : range.startContainer.parentElement?.closest?.(".ext-highlight");

    const endSpan =
        range.endContainer.nodeType === Node.ELEMENT_NODE
            ? range.endContainer.closest?.(".ext-highlight")
            : range.endContainer.parentElement?.closest?.(".ext-highlight");

    if (startSpan) spans.push(startSpan);
    if (endSpan && endSpan !== startSpan) spans.push(endSpan);

    // Also collect any highlight spans inside or intersecting the range
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    let current = walker.nextNode();
    while (current) {
        if (
            current.classList?.contains("ext-highlight") &&
            !spans.includes(current) &&
            range.intersectsNode(current)
        ) {
            spans.push(current);
        }
        current = walker.nextNode();
    }

    return spans;
}

function removeHighlightFromRange(range) {
    const targetSpans = getIntersectingHighlightSpans(range);
    if (targetSpans.length === 0) return [];

    const affectedIds = new Set();

    for (const span of targetSpans) {
        const highlightId = span.dataset.highlightId;
        if (highlightId) affectedIds.add(highlightId);

        const parent = span.parentNode;
        if (!parent) continue;

        const textWalker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
        const textNodes = [];
        let n = textWalker.nextNode();
        while (n) {
            if (range.intersectsNode(n) && n.nodeValue.length > 0) {
                textNodes.push(n);
            }
            n = textWalker.nextNode();
        }

        for (const node of textNodes) {
            const isStart = node === range.startContainer;
            const isEnd = node === range.endContainer;

            const start = isStart ? Math.max(0, Math.min(range.startOffset, node.nodeValue.length)) : 0;
            const end = isEnd ? Math.max(0, Math.min(range.endOffset, node.nodeValue.length)) : node.nodeValue.length;
            if (start >= end) continue;

            let workingNode = node;
            let afterNode = null;

            // 1. Keep trailing text highlighted in a new span after `span`
            if (end < workingNode.nodeValue.length) {
                afterNode = workingNode.splitText(end);
            }

            // 2. Isolate the selected slice to unwrap
            const removedNode = start > 0 ? workingNode.splitText(start) : workingNode;

            // 3. Move selected text outside `span` so it is no longer highlighted
            if (start === 0) {
                parent.insertBefore(removedNode, span);
            } else {
                parent.insertBefore(removedNode, span.nextSibling);
            }

            // 4. Re-wrap trailing text if it existed
            if (afterNode) {
                const afterSpan = document.createElement("span");
                afterSpan.className = "ext-highlight";
                if (highlightId) afterSpan.dataset.highlightId = highlightId;
                parent.insertBefore(afterSpan, removedNode.nextSibling);
                afterSpan.appendChild(afterNode);
            }
        }

        // Remove empty highlight spans
        if (!span.textContent || span.textContent.length === 0) {
            span.remove();
        }
    }

    const parentsToNormalize = new Set(
        targetSpans.map((s) => s.parentNode).filter(Boolean)
    );
    parentsToNormalize.forEach((p) => p.normalize());

    window.getSelection()?.removeAllRanges();
    return Array.from(affectedIds);
}

async function handleRemoveSelectionHighlight(range) {

    const affectedIds = removeHighlightFromRange(range);
    if (affectedIds.length === 0) return;

    await syncHighlightsAfterRemoval(affectedIds);
}

/* document.addEventListener("mouseup", () => {
  // Small delay lets the browser finalize the selection range
  setTimeout(() => {
    handleSelectionHighlight();
  }, 10);
}); */

chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "HIGHLIGHT_SELECTION") {
        const range = getValidRange();
        if (!range) return;

        const hasExistingHighlight = getIntersectingHighlightSpans(range).length > 0;
        const action = hasExistingHighlight
            ? handleRemoveSelectionHighlight(range)
            : handleSelectionHighlight(range);

        action.catch((err) => console.error(":-( highlight failed: ", err));
    }
    return true; // Keep the message channel open for async response
});

//change the context menu title based on whether the selection is already highlighted
let selectionSyncTimer = null;
let lastHighlightMenuState = null;

function notifySelectionHighlightState() {
  const range = getValidRange();
  const hasHighlight = Boolean(range && getIntersectingHighlightSpans(range).length > 0);

  if (hasHighlight === lastHighlightMenuState) return;
  lastHighlightMenuState = hasHighlight;

  chrome.runtime
    .sendMessage({
      type: "UPDATE_HIGHLIGHT_MENU",
      hasHighlight
    })
    .catch(() => {});
}

document.addEventListener("selectionchange", () => {
  clearTimeout(selectionSyncTimer);
  selectionSyncTimer = setTimeout(notifySelectionHighlightState, 80);
});