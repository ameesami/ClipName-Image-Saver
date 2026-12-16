// Initialize messages object
let messages = {};

// Helper function for notifications
function notify(msg) {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icons/icon48.png',
    title: 'ClipName Image Saver',
    message: typeof msg === 'string' ? msg : msg.message || 'Error processing image'
  });
}

// Get suggested filename based on URL and type
function getSuggestedFilename(src, type) {
  if (src.startsWith('blob:') || src.startsWith('data:')) {
    return `image.${type}`;
  }
  
  let filename = src.split('?')[0].split('/').pop().replace(/\+/g, ' ');
  try {
    filename = decodeURIComponent(filename);
  } catch (e) {
    filename = 'image';
  }
  
  // Always use 'jpg' extension for JPEG files
  if (type === 'jpeg') {
    type = 'jpg';
  }
  
  filename = filename.replace(/\.(jpe?g|png|webp)$/i, '')
                    .substring(0, 32)
                    .trim() || 'image';
  
  return `${filename}.${type}`;
}

// ---------------------------------------------------------------------------
// Clipboard filename + auto-numbering
// ---------------------------------------------------------------------------

const NATIVE_HOST = 'clipname_image_saver.folder_helper';
const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|bmp|avif|tiff?|svg|ico|heic)$/i;
const RESERVED_RE = /^(con|prn|aux|nul|com\d|lpt\d)$/i;
const MAX_CLIPBOARD_NAME = 100;

// Turn clipboard text into a base filename (no extension), or null if it
// doesn't look like a filename: multi-line, too long, a URL, or empty after cleanup.
function nameFromClipboard(text) {
  if (typeof text !== 'string') return null;
  const t = text.trim();
  if (!t || /[\r\n]/.test(t) || t.length > MAX_CLIPBOARD_NAME) return null;
  if (/^([a-z][a-z0-9+.-]*:\/\/|data:|blob:|mailto:)/i.test(t)) return null;
  if (/^www\./i.test(t)) return null;

  const name = t
    .replace(IMAGE_EXT_RE, '')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '');

  if (!name || RESERVED_RE.test(name)) return null;
  return name;
}

// Ask the offscreen document for the clipboard text.
async function readClipboardText() {
  try {
    const resp = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'read-clipboard' });
    return resp && typeof resp.text === 'string' ? resp.text : '';
  } catch (e) {
    return '';
  }
}

function splitPath(fullPath) {
  const i = Math.max(fullPath.lastIndexOf('\\'), fullPath.lastIndexOf('/'));
  return i < 0 ? ['', fullPath] : [fullPath.slice(0, i), fullPath.slice(i + 1)];
}

// Folder of the most recent save. Prefers saves made by this extension
// (that's the folder Chrome's Save As dialog remembers), then any download.
async function getLastFolder() {
  const items = await chrome.downloads.search({ orderBy: ['-startTime'], limit: 50 });
  const usable = items.filter(d => d.filename && d.state !== 'interrupted');
  const own = usable.find(d => d.byExtensionId === chrome.runtime.id);
  const hit = own || usable[0];
  return hit ? splitPath(hit.filename)[0] : null;
}

// Optional native helper: really lists the folder. Resolves to a Set of
// lower-case filenames, or null when the helper isn't installed / fails.
function listFolderNative(folder, prefix) {
  return new Promise(resolve => {
    try {
      chrome.runtime.sendNativeMessage(NATIVE_HOST, { cmd: 'list', dir: folder, prefix }, resp => {
        if (chrome.runtime.lastError || !resp || !resp.ok) {
          resolve(null);
          return;
        }
        const files = Array.isArray(resp.files) ? resp.files : (resp.files ? [resp.files] : []);
        resolve(new Set(files.map(n => String(n).toLowerCase())));
      });
    } catch (e) {
      resolve(null);
    }
  });
}

// Fallback: files Chrome itself saved into that folder that still exist.
async function listFolderFromHistory(folder) {
  const items = await chrome.downloads.search({ limit: 0 });
  const want = folder.toLowerCase();
  const names = new Set();
  for (const d of items) {
    if (!d.filename || !(d.exists || d.state === 'in_progress')) continue;
    const [dir, base] = splitPath(d.filename);
    if (dir.toLowerCase() === want) names.add(base.toLowerCase());
  }
  return names;
}

// "name.jpg" if free, else "name 1.jpg", "name 2.jpg", ...
function nextFreeName(base, ext, taken) {
  const first = `${base}.${ext}`;
  if (!taken.has(first.toLowerCase())) return first;
  for (let n = 1; n < 100000; n++) {
    const candidate = `${base} ${n}.${ext}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return first;
}

// Filename from the clipboard (numbered against the last folder),
// or null to fall back to the website's filename.
async function getClipboardFilename(type) {
  const base = nameFromClipboard(await readClipboardText());
  if (!base) return null;

  const ext = type === 'jpeg' ? 'jpg' : type;
  try {
    const folder = await getLastFolder();
    if (!folder) return `${base}.${ext}`;
    const taken = (await listFolderNative(folder, base)) || (await listFolderFromHistory(folder));
    return nextFreeName(base, ext, taken);
  } catch (e) {
    return `${base}.${ext}`;
  }
}

// Download function
function download(url, filename) {
  chrome.downloads.download(
    { url, filename, saveAs: true },
    (downloadId) => {
      if (!downloadId && chrome.runtime.lastError) {
        notify(`Error saving image: ${chrome.runtime.lastError.message}`);
      }
    }
  );
}

// Check if offscreen document exists
async function hasOffscreenDocument() {
  const offscreenUrl = chrome.runtime.getURL('offscreen.html');
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT']
  });
  return existingContexts.some(context => context.documentUrl === offscreenUrl);
}

// Create offscreen document
async function createOffscreenDocument() {
  try {
    if (!(await hasOffscreenDocument())) {
      await chrome.offscreen.createDocument({
        url: 'offscreen.html',
        reasons: ['DOM_PARSER', 'CLIPBOARD'],
        justification: 'Image format conversion requires DOM manipulation; clipboard text is used as the filename'
      });
    }
  } catch (error) {
    throw new Error(`Failed to create offscreen document: ${error.message}`);
  }
}

// Create context menu items
chrome.runtime.onInstalled.addListener(() => {
  const formats = ['jpg', 'png', 'webp'];
  formats.forEach(type => {
    chrome.contextMenus.create({
      id: `save-as-${type}`,
      title: `Save as ${type.toUpperCase()}`,
      contexts: ['image']
    });
  });
});

// Handle messages from offscreen document
chrome.runtime.onMessage.addListener((message, sender) => {
  // Only accept messages from this extension's own pages
  if (sender.id !== chrome.runtime.id || !message) return;

  if (message.type === 'download') {
    // Only blob URLs created by our offscreen document
    const ownBlob = `blob:chrome-extension://${chrome.runtime.id}/`;
    if (typeof message.url !== 'string' || !message.url.startsWith(ownBlob)) return;
    download(message.url, message.filename);
  } else if (message.type === 'error') {
    notify(message.error);
  }
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!info.srcUrl) {
    notify('No image source URL found');
    return;
  }

  const type = info.menuItemId.replace('save-as-', '');
  let filename = getSuggestedFilename(info.srcUrl, type);

  try {
    await createOffscreenDocument();

    // Get current settings
    const settings = await chrome.storage.sync.get({
      quality: 92,
      stripMetadata: false,
      optimizeImage: true,
      useClipboardName: true,
      width: null,
      height: null
    });

    if (settings.useClipboardName) {
      filename = (await getClipboardFilename(type)) || filename;
    }

    // Send message to offscreen document to process image
    chrome.runtime.sendMessage({
      target: 'offscreen',
      type: 'convert',
      src: info.srcUrl,
      format: type === 'jpg' ? 'jpeg' : type,
      filename: filename,
      settings: settings
    });
  } catch (error) {
    notify(`Failed to process image: ${error.message}`);
    // Fallback: try direct download
    download(info.srcUrl, filename);
  }
});