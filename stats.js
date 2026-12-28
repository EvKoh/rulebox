// Visit counter of the public website: Cloudflare Web Analytics (no cookie, no localStorage, no query
// string recorded). Loaded only on the real site, and not at all for a visitor who refused on
// privacy.html or whose browser asks not to be tracked. The refusal is the only thing we store.
export const TOKEN = "c12eb52a15eb4cfe8b9f321542abbd11"; // public: every page shows it
export const HOST = "evkoh.github.io";
export const REFUSED = "rulebox-no-stats";

/** Storage may be blocked: then nothing was refused here, the browser signals still count. */
export function refused(storage) {
  try {
    return storage().getItem(REFUSED) === "1";
  } catch {
    return false;
  }
}

/** Returns true when the choice was really kept. */
export function setRefused(storage, no) {
  try {
    if (no) storage().setItem(REFUSED, "1");
    else storage().removeItem(REFUSED);
    return refused(storage) === no;
  } catch {
    return false;
  }
}

export function allowed({ host, navigator = {}, storage }) {
  return host === HOST && navigator.globalPrivacyControl !== true && navigator.doNotTrack !== "1" && !refused(storage);
}

if (typeof document !== "undefined") {
  const storage = () => globalThis.localStorage;
  if (allowed({ host: location.hostname, navigator, storage })) {
    const s = document.createElement("script");
    s.defer = true;
    s.src = "https://static.cloudflareinsights.com/beacon.min.js";
    s.dataset.cfBeacon = JSON.stringify({ token: TOKEN });
    document.head.append(s);
  }
  const box = document.getElementById("no-stats");
  if (box) {
    box.checked = refused(storage);
    box.disabled = false;
    box.addEventListener("change", () => {
      if (!setRefused(storage, box.checked)) {
        box.checked = refused(storage);
        document.getElementById("no-stats-failed").hidden = false;
      }
    });
  }
}
