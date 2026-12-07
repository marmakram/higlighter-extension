# Persistent Page Highlighter

A lightweight, cross-browser Manifest V3 extension that lets you highlight text on any webpage and automatically restores your highlights across page reloads.

## Features

- **Persistent Highlights:** Saves highlights locally per URL using `chrome.storage.local` so they remain intact when you refresh or revisit a page.
- **Smart Right-Click Context Menu:** Dynamically updates between **Highlight** and **Remove highlight** depending on whether your selection overlaps an existing highlight.
- **Partial & Full Highlight Removal:** Remove an entire highlighted sentence or carve out a specific subtext (start, middle, or end) without losing the rest of your highlight.
- **Iframe Support:** Works across standard webpages and embedded frames.
- **Privacy-First:** Runs 100% locally in your browser with zero external servers, tracking, or accounts required.

---

## Installation (Google Chrome / Brave / Chromium)

Because this extension is distributed directly from GitHub without store fees, you can install it in under a minute using **Developer mode**:

1. **Download the release:**
   - Go to https://github.com/marmakram/higlighter-extension. and download the source code.
   - Extract the `.zip` file to a **permanent folder** on your computer (for example, `Documents/chrome-extensions/persistent-page-highlighter`) so it does not get accidentally deleted from your `Downloads` folder.
2. **Open Chrome Extensions:**
   - Navigate to `chrome://extensions` in your browser's address bar.
3. **Enable Developer Mode:**
   - Toggle **Developer mode** ON in the top-right corner.
4. **Load the Extension:**
   - Click **Load unpacked** in the top-left corner.
   - Select the extracted folder containing `manifest.json`.

> **Tip:** If you are using **Microsoft Edge**, you can follow the exact same steps at `edge://extensions`.

---

## How to Use

1. **Highlight Text:** Select any text on a webpage, right-click, and choose **highlight**.
2. **Keep Across Reloads:** Refresh (`F5` / `Ctrl+R`) or close and reopen the page—your highlights will reappear automatically.
3. **Remove Full or Partial Highlights:** Select any highlighted text (or just a few words inside a highlight), right-click, and choose **Remove highlight**.

---

## Updating to a New Version

1. Download the latest `highlighter-extension-main.zip` from https://github.com/marmakram/higlighter-extension.
2. Extract and replace the files inside your existing extension folder.
3. Open `chrome://extensions` and click the **Reload** icon (`↻`) on the **Persistent Page Highlighter** card.
4. Refresh any open tabs to apply the update.

---

## Project Structure

```text
web-highlighter/
├── manifest.json       # Extension configuration (Manifest V3)
├── background.js       # Context menu registration and dynamic label updates
├── content.js          # DOM highlighting, subtext removal, and storage sync
├── restore-content.js  # Save the xpath of highlighted text in local storage
├── highlights.css      # Highlight visual styling
└── icons/              # Extension icons (16x16, 32x32, 48x48, 128x128)