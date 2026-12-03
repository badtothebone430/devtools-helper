const { test } = require("node:test");
const assert = require("node:assert/strict");
const { isExecutivePayload, resolveExecutivePayload } = require("./executive-sync.js");

const executivesUrl = "https://www.simcompanies.com/api/v3/companies/123/executives/";
const payload = { executives: [{ id: 1 }], achievements: [] };

test("accepts a captured executive response without another API request", async () => {
  let fallbackCalls = 0;
  const result = await resolveExecutivePayload(
    { [executivesUrl]: { ok: true, data: payload } },
    executivesUrl,
    async () => {
      fallbackCalls += 1;
      return null;
    },
  );

  assert.deepEqual(result, payload);
  assert.equal(fallbackCalls, 0);
});

test("retries missing or malformed capture and accepts an empty executive array", async () => {
  let fallbackCalls = 0;
  const result = await resolveExecutivePayload(
    { [executivesUrl]: { ok: false, error: "API was not captured." } },
    executivesUrl,
    async () => {
      fallbackCalls += 1;
      if (fallbackCalls === 1) return { executives: null };
      return { executives: [], achievements: [] };
    },
  );

  assert.deepEqual(result, { executives: [], achievements: [] });
  assert.equal(fallbackCalls, 2);
});

test("rejects unresolved executive data rather than returning a success-shaped fallback", async () => {
  await assert.rejects(
    resolveExecutivePayload(
      { [executivesUrl]: { ok: false, error: "API was not captured." } },
      executivesUrl,
      async () => {
        throw new Error("Executive API tab did not load.");
      },
    ),
    /Could not sync executive data.*Executive API tab did not load/,
  );
});

test("requires an executives array in the official API payload", () => {
  assert.equal(isExecutivePayload(payload), true);
  assert.equal(isExecutivePayload({ executives: [] }), true);
  assert.equal(isExecutivePayload({ executives: null }), false);
  assert.equal(isExecutivePayload(null), false);
});
