var dt = new Date();
document.getElementById("date").innerHTML = dt.toLocaleDateString();
const suggestButton = document.getElementById("suggest-button");

const promptToken = window.APP_CONFIG && window.APP_CONFIG.promptToken;
console.log(promptToken)

suggestButton.addEventListener("click", async () => {
    const quick = document.getElementById("quick-input").value;

    const prompt_response = await fetch(
        'https://noggin.rea.gent/troubled-mole-2476',
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer {token}',
            },
            body: JSON.stringify({
                // fill variables here.
                "quick": quick,
            }),
        }
    ).then(response => response.text());

    document.getElementById("prompt-input").value = prompt_response;
});

const HANDLE_KEY = "directory"; // same key used when saving the dir handle earlier
const saveButton = document.getElementById("save-button");

let savedDirHandle = null;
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

async function getHandle(key) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = (e) => { db.close(); resolve(e.target.result); };
        req.onerror = (e) => { db.close(); reject(e.target.error); };
    });
}

saveButton.addEventListener("click", async () => {
    try {
        // read values
        const quick = document.getElementById("quick-input").value.trim();
        const prompt = document.getElementById("prompt-input").value.trim();
        const response = document.getElementById("response-input").value.trim();

        // basic validation (optional)
        if (!quick && !prompt && !response) {
            alert("Please fill at least one field before saving.");
            return;
        }

        // restore savedDirHandle if needed
        if (!savedDirHandle) {
            try {
                const restored = await getHandle(HANDLE_KEY);
                if (restored) savedDirHandle = restored;
            } catch (err) {
                console.warn("Could not restore saved directory handle:", err);
            }
        }

        if (!savedDirHandle) {
            alert("Please select a folder first (click 'Select Folder…').");
            return;
        }

        // ensure we have read/write permission
        // const allowed = await verifyPermission(savedDirHandle, "readwrite");
        // if (!allowed) {
        //     alert("Write permission required for the selected folder. Please re-select the folder and grant permission.");
        //     return;
        // }

        const dt = new Date();
        const iso = dt.toISOString().slice(0,19).replace(/[:T]/g, '-'); // "2026-01-11-14-30-00"
        const filename = `journal_${iso}.json`;;

        // get or create the file handle
        const fileHandle = await savedDirHandle.getFileHandle(filename, { create: true });

        // read existing contents (if any)
        let entries = [];
        try {
            const file = await fileHandle.getFile();
            const text = await file.text();
            if (text) {
                const parsed = JSON.parse(text);
                if (Array.isArray(parsed)) entries = parsed;
                else {
                    // if parsed is not an array, convert to array for backwards compatibility
                    entries = [parsed];
                }
            }
        } catch (readErr) {
            // If reading/parsing fails, continue with empty array
            console.warn("Could not read/parse existing journal.json, will create a new one:", readErr);
            entries = [];
        }

        // create the new entry
        const entry = {
            id: Date.now(),
                            created_at: new Date().toISOString(),
                            quick,
                            prompt,
                            response,
        };

        entries.push(entry);

        // write back the updated JSON (atomic replace)
        const writable = await fileHandle.createWritable();
        await writable.write(JSON.stringify(entries, null, 2));
        await writable.close();

        // optionally persist the dir handle again (not necessary if already saved)
        try {
            await saveHandle(HANDLE_KEY, savedDirHandle);
        } catch (saveErr) {
            console.warn("Could not re-save directory handle to IndexedDB:", saveErr);
        }

        // UI feedback
        alert("Saved to " + filename);
    } catch (err) {
        console.error("Save failed:", err);
        alert("Save failed: " + (err && err.message ? err.message : err));
    }
});
