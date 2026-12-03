const realms = {
  0: "Magnates",
  1: "Entrepreneurs"
};

const VERSION_CHECK_URL = "https://hdjuetmmypnnrtqrncmu.supabase.co/rest/v1/extension_versions?id=eq.devtools-helper&select=latest_version,download_url,release_notes,required,updated_at&limit=1";
const VERSION_CHECK_ANON_KEY = "sb_publishable_Acn74P7wPVOjNMQntlMzrg_sOeKtcsZ";
const VERSION_CHECK_CACHE_KEY = "extensionVersionCheck";
const VERSION_CHECK_CACHE_MS = 3 * 60 * 60 * 1000;

const elements = {
  realm: document.getElementById("realm"),
  sync: document.getElementById("sync"),
  plannerSync: document.getElementById("plannerSync"),
  refreshProfile: document.getElementById("refreshProfile"),
  openSimCompanies: document.getElementById("openSimCompanies"),
  stage: document.getElementById("stage"),
  progressText: document.getElementById("progressText"),
  progressFill: document.getElementById("progressFill"),
  item: document.getElementById("item"),
  status: document.getElementById("status"),
  companyName: document.getElementById("companyName"),
  exportedAt: document.getElementById("exportedAt"),
  resourceCount: document.getElementById("resourceCount"),
  historyCount: document.getElementById("historyCount"),
  bundleRealm: document.getElementById("bundleRealm"),
  extensionId: document.getElementById("extensionId"),
  copyExtensionId: document.getElementById("copyExtensionId"),
  updateCard: document.getElementById("updateCard"),
  updateTitle: document.getElementById("updateTitle"),
  updateNotes: document.getElementById("updateNotes"),
  updateDownload: document.getElementById("updateDownload")
};

function formatDate(value) {
  if (!value) return "Never";
  return new Date(value).toLocaleString();
}

function progressPercent(job) {
  if (!job?.total) return 0;
  return Math.max(0, Math.min(100, Math.round((job.completed / job.total) * 100)));
}

function renderJob(job) {
  const percent = progressPercent(job);
  const running = job?.status === "running";
  elements.stage.textContent = job?.stage || "Ready";
  elements.progressText.textContent = job ? `${percent}%` : "Idle";
  elements.progressFill.style.width = `${percent}%`;
  elements.item.textContent = job?.currentItem || job?.message || "Use Sync Data on DevTools Suite.";
  elements.status.textContent = job?.message || "Ready";
  elements.status.className = `status ${job?.status === "error" ? "err" : job?.status === "complete" ? "ok" : ""}`.trim();
  elements.sync.disabled = true;
  elements.plannerSync.disabled = true;
  elements.refreshProfile.disabled = true;
  elements.openSimCompanies.classList.toggle("hidden", !/open simcompanies/i.test(job?.message || ""));
}

function renderSummary(summary) {
  elements.companyName.textContent = summary?.companyName || "-";
  elements.exportedAt.textContent = formatDate(summary?.exportedAt);
  elements.resourceCount.textContent = String(summary?.resourceCount ?? 0);
  elements.historyCount.textContent = String(summary?.resourceHistoryCount ?? 0);
  elements.bundleRealm.textContent = summary ? realms[summary.realmId] : "-";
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
  elements.updateNotes.textContent = row?.release_notes || "Download the latest helper, replace the old folder, then reload the extension.";
  elements.updateDownload.href = row?.download_url || "https://devtools.lokiclarke.com/extension.zip";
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
  elements.realm.value = String(state.realmId ?? 0);
  renderJob(state.job);
  renderSummary(state.summary);
}

async function startSync() {
  const realmId = Number(elements.realm.value) || 0;
  elements.sync.disabled = true;
  const response = await chrome.runtime.sendMessage({ type: "startSync", realmId });
  if (!response?.ok) {
    elements.status.textContent = response?.error || "Sync failed to start";
    elements.status.className = "status err";
  }
  await refreshState();
}

async function startPlannerSync() {
  const realmId = Number(elements.realm.value) || 0;
  elements.plannerSync.disabled = true;
  const response = await chrome.runtime.sendMessage({ type: "startSync", realmId, skipResourceHistory: true });
  if (!response?.ok) {
    elements.status.textContent = response?.error || "Planner sync failed to start";
    elements.status.className = "status err";
  }
  await refreshState();
}

async function refreshProfile() {
  const realmId = Number(elements.realm.value) || 0;
  elements.refreshProfile.disabled = true;
  elements.status.textContent = "Refreshing company profile...";
  elements.status.className = "status";
  const response = await chrome.runtime.sendMessage({ type: "refreshCompanyProfile", realmId });
  if (!response?.ok) {
    elements.status.textContent = response?.error || "Profile refresh failed";
    elements.status.className = "status err";
  } else {
    elements.status.textContent = "Company profile refreshed";
    elements.status.className = "status ok";
  }
  await refreshState();
  elements.refreshProfile.disabled = false;
}

async function openSimCompanies() {
  const response = await chrome.runtime.sendMessage({ type: "openSimCompanies" });
  if (!response?.ok) {
    elements.status.textContent = response?.error || "Could not open SimCompanies";
    elements.status.className = "status err";
  }
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "syncProgress") {
    renderJob(message.job);
  }
});

elements.sync.addEventListener("click", startSync);
elements.plannerSync.addEventListener("click", startPlannerSync);
elements.refreshProfile.addEventListener("click", refreshProfile);
elements.openSimCompanies.addEventListener("click", openSimCompanies);
elements.extensionId.textContent = chrome.runtime.id;
elements.copyExtensionId.addEventListener("click", async () => {
  await navigator.clipboard.writeText(chrome.runtime.id);
  elements.copyExtensionId.textContent = "Copied";
  window.setTimeout(() => {
    elements.copyExtensionId.textContent = "Copy ID";
  }, 1400);
});
elements.realm.addEventListener("change", async () => {
  await chrome.storage.sync.set({ realmId: Number(elements.realm.value) || 0 });
});

refreshState();
checkForExtensionUpdate();
setInterval(refreshState, 1000);
