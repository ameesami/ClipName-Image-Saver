# ClipName Image Saver

A small Chrome extension (Manifest V3) that saves any web image as **JPG, PNG or WebP**.
The file can be **named from your clipboard**, and the name is **numbered automatically** if it already exists in the folder.

```
Copy "Logo"  →  right-click image  →  Save as JPG  →  Logo.jpg
                                       again       →  Logo 1.jpg
                                       again       →  Logo 2.jpg
```

Everything runs locally in your browser. No servers, no analytics, no remote code.

---

## Features

- **Right-click → Save as JPG / PNG / WebP**, converted locally with the Canvas API
- **Filename from clipboard:** copy a name and the Save As window suggests it
- **Auto-numbering:** `name`, `name 1`, `name 2`, … when the file already exists in the folder you last saved to (only the same extension counts)
- **Settings popup:** quality, resize, strip metadata, optimize, clipboard naming on/off
- **Optional folder helper** for Windows: checks the real folder contents instead of Chrome's download history

## Installation

1. Download or clone this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the repository folder (the one containing `manifest.json`).
4. Accept the permission prompts (see [Permissions](#permissions)).

For a step-by-step guide with screens and troubleshooting, open **[GUIDE.html](GUIDE.html)** in your browser.

## Usage

1. Copy a name, e.g. `Logo` (<kbd>Ctrl</kbd>+<kbd>C</kbd>).
2. Right-click an image → **ClipName Image Saver** → **Save as JPG / PNG / WEBP**.
3. The Save As window opens with `Logo.jpg` (or `Logo 1.jpg`, …) filled in.

The clipboard text is used only if it's a **single line of at most 100 characters and not a URL**.
Characters Windows doesn't allow in filenames (`\ / : * ? " < > |`) are removed, and a trailing image extension like `.jpg` is dropped.
In all other cases the image's original filename from the website is used.
The clipboard is only read, never changed.

## How "already exists" is checked

Chrome extensions can't list files on disk, so there are two modes:

| Mode | How it works | Limitation |
|---|---|---|
| **Default** | Uses Chrome's download history: files Chrome saved into the last-used folder that still exist | Files placed there by other programs (Explorer, other apps) are not seen |
| **Folder helper** (optional, Windows) | A small PowerShell [native messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) host lists the real folder | Must be installed once per PC |

### Installing the folder helper

1. Copy the extension **ID** from `chrome://extensions`.
2. Run `folder-helper\install.cmd` and paste the ID. It installs for the current user only and needs no admin rights.
3. Reload the extension. The popup shows **Folder helper: installed**.

Uninstall with `folder-helper\uninstall.cmd`.
The helper is read-only: it only returns file names starting with the copied name, never opens, writes or deletes files, and makes no network calls.
Keep the folder where it is, because Chrome runs the helper from there.

## Permissions

| Permission | Why |
|---|---|
| `contextMenus` | Adds the right-click "Save as …" entries |
| `downloads` | Opens the Save As window and reads the last save folder from the download history |
| `offscreen` | Hidden page that converts the image and reads the clipboard |
| `clipboardRead` | Reads the copied text to use as the filename |
| `nativeMessaging` | Talks to the optional folder helper (unused if it isn't installed) |
| `storage` | Saves your popup settings |
| `notifications` | Shows an error if an image can't be saved |
| `<all_urls>` | Fetches the image you right-clicked so it can be converted |

## Security

- **Local only:** no external servers, analytics, remote scripts, `eval` or `innerHTML`.
- **Clipboard:** read only when you click a "Save as …" menu entry, used only for the suggested filename, never stored or sent anywhere.
- **Messages:** the background and offscreen scripts only accept messages from this extension's own pages, and only download blob URLs the extension created itself.
- **Folder helper:**
  - Chrome lets only this extension's ID call it (`allowed_origins`).
  - It is read-only, accepts only absolute folder paths and plain name prefixes (no wildcards, path separators or `..`), and rejects oversized messages.
  - It installs for the current user only, with no admin rights.
- **No secrets** in the repository. The generated helper manifest (local path + extension ID) is git-ignored.

Found a security issue? Please open an issue on the repository.

## Project structure

```
manifest.json        Extension manifest (MV3)
background.js        Context menu, clipboard filename, auto-numbering, download
offscreen.html/.js   Image conversion (Canvas) and clipboard reading
popup.html/.js/.css  Settings popup
folder-helper/       Optional Windows native messaging host (PowerShell)
icons/               Extension icons
GUIDE.html           Step-by-step user guide
```

Plain JavaScript, no dependencies, no build step.

## Credits and license

Based on an MIT-licensed image-format extension by **Shazy** (2024).
Clipboard naming, auto-numbering, the folder helper and the user guide were added by **Amee Sami** (2026).

Released under the [MIT License](LICENSE). The original copyright notice is kept as the license requires.

> **Not affiliated** with the Chrome Web Store extension *"Save Image As Type"* or any other published extension.
> This project isn't published on the Chrome Web Store.
