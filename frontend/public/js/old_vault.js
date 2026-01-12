// Simple IndexedDB helpers to store/get the handle under key "dir"
const DB_NAME = "fs-access-handles";
const STORE_NAME = "handles";
function openDb() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME);
            }
        };
        req.onsuccess = (e) => resolve(e.target.result);
        req.onerror = (e) => reject(e.target.error);
    });
}

async function saveHandle(key, handle) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(handle, key);
        tx.oncomplete = () => {
            db.close();
            resolve();
        };
        tx.onerror = (e) => {
            db.close();
            reject(e.target.error);
        };
    });
}

async function getHandle(key) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = (e) => {
            db.close();
            resolve(e.target.result);
        };
        req.onerror = (e) => {
            db.close();
            reject(e.target.error);
        };
    });
}

// Permission helpers for FileSystemHandle (DirectoryHandle or FileHandle)
async function verifyPermission(handle, mode = "readwrite") {
    if (!handle) return false;
    // Check if permission was already granted. If not, request it.
    const opts = { mode };
    if ((await handle.queryPermission(opts)) === "granted") return true;
    if ((await handle.requestPermission(opts)) === "granted") return true;
    return false;
}

// UI wiring
const chooseFolderBtn = document.getElementById("chooseFolderBtn");
const folderLabel = document.getElementById("folderLabel");
const nextBtn = document.getElementById("nextBtn");
const uploadForm = document.getElementById("uploadForm");

let savedDirHandle = null; // module-level reference to the opened directory

function updateNextButtonState(enabled) {
    if (!nextBtn) return;
    nextBtn.disabled = !enabled;
    // // optionally change aria/state for accessibility
    nextBtn.setAttribute("aria-disabled", (!enabled).toString());
}

// call updateNextButtonState(true) when folder is saved & permitted,
// and updateNextButtonState(false) when cleared or permission missing.

// enable navigation when Next is clicked
if (nextBtn) {
    nextBtn.addEventListener("click", () => {
        const target = nextBtn.dataset.nextUrl || "/next";
        // You can change this to a function call or router navigation instead
        window.location.href = target;
    });
}


async function initSavedHandle() {
    // Attempt to restore saved handle from IndexedDB on load
    if (!("showDirectoryPicker" in window)) {
        folderLabel.textContent = "Folder selection not supported in this browser";
        chooseFolderBtn.disabled = true;
        // show fallback hint to user (use webkitdirectory or upload)
        return;
    }

    try {
        const handle = await getHandle("directory");
        if (handle) {
            // Ask for permission to ensure it is still usable
            const ok = await verifyPermission(handle, "readwrite");
            if (ok) {
                savedDirHandle = handle;
                folderLabel.textContent = `Using: ${handle.name}`;
                updateNextButtonState(true);
            } else {
                folderLabel.textContent = "Saved folder needs permission — please reselect";
            }
        } else {
            folderLabel.textContent = "No folder selected";
        }
    } catch (err) {
        console.error("Could not restore handle from IndexedDB", err);
    }
}

// User clicks to pick a folder
chooseFolderBtn.addEventListener("click", async () => {
    if (!("showDirectoryPicker" in window)) {
        alert("Your browser does not support folder selection. Try Chromium-based browser.");
        return;
    }
    try {
        const dirHandle = await window.showDirectoryPicker();
        // Request read/write permission now
        const allowed = await verifyPermission(dirHandle, "readwrite");
        if (!allowed) {
            alert("You must grant permission to use that folder.");
            return;
        }
        savedDirHandle = dirHandle;
        folderLabel.textContent = `Using: ${dirHandle.name}`;
        updateNextButtonState(true);
        // Persist it for future visits (IndexedDB)
        await saveHandle("directory", dirHandle);
    } catch (err) {
        console.error("Folder selection cancelled or failed", err);
    }
});

// initialize on page load
initSavedHandle();
