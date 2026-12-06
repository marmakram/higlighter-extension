const MENU_ID = "toggle-highlight";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Highlight",
      contexts: ["selection"]
    });
  });
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type !== "UPDATE_HIGHLIGHT_MENU") return;

  const title = message.hasHighlight ? "Remove highlight" : "highlight";
  chrome.contextMenus.update(MENU_ID, { title }, () => {
    // Ignore error if menu item is not yet created
    void chrome.runtime.lastError;
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab?.id) return;

  const options = typeof info.frameId === "number" ? { frameId: info.frameId } : undefined;
  await chrome.tabs.sendMessage(tab.id, { type: "HIGHLIGHT_SELECTION" }, options).catch(() => {});
});