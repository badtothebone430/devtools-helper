const realms = {
  0: "Magnates",
  1: "Entrepreneurs"
};

const VERSION_CHECK_URL = "https://hdjuetmmypnnrtqrncmu.supabase.co/rest/v1/extension_versions?id=eq.devtools-helper&select=latest_version,download_url,release_notes,required,updated_at&limit=1";
const VERSION_CHECK_ANON_KEY = "sb_publishable_Acn74P7wPVOjNMQntlMzrg_sOeKtcsZ";
const VERSION_CHECK_CACHE_KEY = "extensionVersionCheck";
const VERSION_CHECK_CACHE_MS = 3 * 60 * 60 * 1000;

const elements = Object.fromEntries(
  [...document.querySelectorAll("[id]")].map((element) => [element.id, element])
);

function renderJob(job) {
  const percent = job?.total ? Math.max(0, Math.min(100, Math.round((job.completed / job.total) * 100))) : 0;
  elements.syncCard.classList.toggle("hidden", !job);
  elements.stage.textContent = job?.stage || "";
  elements.progressText.textContent = `${percent}%`;
  elements.progress.value = percent;
  elements.status.textContent = job?.message || "";
  elements.status.className = job?.status === "error" ? "err" : job?.status === "complete" ? "ok" : "hint";
  elements.openSimCompanies.classList.toggle("hidden", !/open simcompanies/i.test(job?.message || ""));
}

function renderSummary(summary) {
  elements.summaryCard.classList.toggle("hidden", !summary);
  if (!summary) return;
  elements.companyName.textContent = summary.companyName || "Unknown";
  elements.bundleRealm.textContent = realms[summary.realmId] || "Unknown";
  elements.exportedAt.textContent = summary.exportedAt ? new Date(summary.exportedAt).toLocaleString() : "Never";
}

function parseVersion(version) {
  return String(version || "")
    .replace(/^v/i, "")
    .split(".")
    .map((part) => Number.parseInt(part, 10))
    .map((part) => (Number.isFinite(part) ? part : 0));
}

function isVersionNewer(latest, current) {
  const left = parseVersion(latest);
  const right = parseVersion(current);
  const length = Math.max(left.length, right.length, 3);
  for (let index = 0; index < length; index += 1) {
    const next = left[index] || 0;
    const currentPart = right[index] || 0;
    if (next > currentPart) return true;
    if (next < currentPart) return false;
  }
  return false;
}

function renderVersionCheck(row) {
  const currentVersion = chrome.runtime.getManifest().version;
  const latestVersion = row?.latest_version || row?.latestVersion;
  if (!latestVersion || !isVersionNewer(latestVersion, currentVersion)) {
    elements.updateCard.classList.add("hidden");
    return;
  }

  elements.updateTitle.textContent = row?.required
    ? `Required update: v${latestVersion}`
    : `DevTools Helper v${latestVersion} is available`;
  elements.updateNotes.textContent = row?.release_notes || "Update it from the Chrome Web Store, then refresh the suite.";
  elements.updateDownload.href = row?.download_url || "https://chromewebstore.google.com/detail/devtools-helper/hhalmjppcbhmalaohpannejncdnoflhe";
  elements.updateCard.classList.remove("hidden");
}

async function checkForExtensionUpdate({ force = false } = {}) {
  if (!VERSION_CHECK_ANON_KEY) return;
  const cached = await chrome.storage.local.get(VERSION_CHECK_CACHE_KEY);
  const cachedRecord = cached?.[VERSION_CHECK_CACHE_KEY];
  if (!force && cachedRecord?.checkedAt && Date.now() - cachedRecord.checkedAt < VERSION_CHECK_CACHE_MS) {
    renderVersionCheck(cachedRecord.row);
    return;
  }

  try {
    const response = await fetch(VERSION_CHECK_URL, {
      method: "GET",
      headers: {
        accept: "application/json",
        apikey: VERSION_CHECK_ANON_KEY,
        authorization: `Bearer ${VERSION_CHECK_ANON_KEY}`
      }
    });
    if (!response.ok) throw new Error(`Version check failed (${response.status})`);
    const rows = await response.json();
    const row = Array.isArray(rows) ? rows[0] : null;
    await chrome.storage.local.set({ [VERSION_CHECK_CACHE_KEY]: { checkedAt: Date.now(), row } });
    renderVersionCheck(row);
  } catch (error) {
    console.warn("DevTools Helper update check failed", error);
  }
}

async function refreshState() {
  const state = await chrome.runtime.sendMessage({ type: "getState" });
  if (!state?.ok) return;
  renderJob(state.job);
  renderSummary(state.summary);
}

async function openSimCompanies() {
  const response = await chrome.runtime.sendMessage({ type: "openSimCompanies" });
  if (!response?.ok) {
    elements.status.textContent = response?.error || "Could not open SimCompanies";
    elements.status.className = "err";
  }
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "syncProgress") {
    renderJob(message.job);
  }
});

elements.openSimCompanies.addEventListener("click", openSimCompanies);
elements.version.textContent = `v${chrome.runtime.getManifest().version}`;
elements.extensionId.textContent = chrome.runtime.id;
elements.copyExtensionId.addEventListener("click", async () => {
  await navigator.clipboard.writeText(chrome.runtime.id);
  elements.copyExtensionId.textContent = "Copied";
  window.setTimeout(() => {
    elements.copyExtensionId.textContent = "Copy ID";
  }, 1400);
});
refreshState();
checkForExtensionUpdate();
setInterval(refreshState, 1000);
