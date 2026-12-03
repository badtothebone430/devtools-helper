(function attachExecutiveSync(root) {
  function isExecutivePayload(payload) {
    return Boolean(
      payload &&
      typeof payload === "object" &&
      !Array.isArray(payload) &&
      Array.isArray(payload.executives)
    );
  }

  async function resolveExecutivePayload(batch, url, fetchFallback, fallbackAttempts = 2) {
    const captured = batch?.[url];
    if (captured?.ok && isExecutivePayload(captured.data)) return captured.data;

    const errors = [];
    if (captured?.error) errors.push(captured.error);
    else if (captured?.ok) errors.push("Captured response did not contain an executives array.");

    for (let attempt = 0; attempt < fallbackAttempts; attempt += 1) {
      try {
        const payload = await fetchFallback(url, attempt + 1);
        if (isExecutivePayload(payload)) return payload;
        errors.push("API response did not contain an executives array.");
      } catch (error) {
        errors.push(error?.message || String(error));
      }
    }

    const detail = errors.filter(Boolean).join(" ");
    throw new Error(`Could not sync executive data. ${detail || "The executive API response was unavailable."}`);
  }

  const api = { isExecutivePayload, resolveExecutivePayload };
  root.SimcoExecutiveSync = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
