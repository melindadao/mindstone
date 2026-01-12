var dt = new Date();
document.getElementById("date").innerHTML = dt.toLocaleDateString();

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

// Count files in the selected folder (non-recursive) and write to #days
async function updateDaysCount() {
    const daysEl = document.getElementById("days");
    if (!daysEl) return;

    try {
        // restore handle if not in memory
        if (!savedDirHandle) {
            try {
                savedDirHandle = await getHandle(HANDLE_KEY);
            } catch (err) {
                console.warn("Could not get saved handle:", err);
            }
        }

        if (!savedDirHandle) {
            daysEl.innerHTML = "0";
            return;
        }

        let count = 0;

        // Prefer entries() which yields [name, handle]; fallback to values() if needed
        if (typeof savedDirHandle.entries === "function") {
            for await (const [name, handle] of savedDirHandle.entries()) {
                if (handle && handle.kind === "file") count++;
            }
        } else if (typeof savedDirHandle.values === "function") {
            for await (const handle of savedDirHandle.values()) {
                if (handle && handle.kind === "file") count++;
            }
        } else {
            console.warn("DirectoryHandle does not support entries() or values()");
        }

        daysEl.innerHTML = String(count);
    } catch (err) {
        console.error("Failed to count files:", err);
        document.getElementById("days").innerHTML = "0";
    }
}

document.getElementById("insights-button").addEventListener("click", function () {

    const insightsText = "As your therapist, I notice how thoughtful and curious you are, especially in the way you reflect on your learning rather than shutting down when things feel hard. I see that meditation and walking are already helping you regulate stress, even when work and finals feel overwhelming. I also notice how tightly you tie your sense of worth to performance and feedback, which adds extra pressure. I’d encourage you to treat confusion and slow progress—especially in machine learning—as normal and expected, not personal failures. Overall, I see a resilient person who would benefit from offering themselves the same patience and kindness they bring to their growth.";

    document.getElementById("insights").textContent = insightsText;

    // Set animal image
    const img = document.getElementById("animal-image");
    img.src = "../dashboard/images/red-panda.png"; // your actual image file
    img.alt = "A curious red panda representing your thoughtful, growing nature.";
    document.getElementById("animal").innerHTML = "curious Red Panda!"

});
updateDaysCount();

