const assert = require("node:assert/strict");
const test = require("node:test");

process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
process.env.RESEND_API_KEY = "test-resend-key";

const confirm = require("../api/data-deletion-confirm.js");
const ask = require("../api/data-deletion-request.js");
const ID = "11111111-1111-4111-8111-111111111111";

const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function run(handler, payload, answer) {
  const calls = [];
  const originalFetch = global.fetch;
  const originalError = console.error;
  console.error = () => {};
  global.fetch = async (url, options = {}) => {
    const call = { url: String(url), method: options.method, body: options.body ? JSON.parse(options.body) : null };
    calls.push(call);
    return answer(call);
  };
  const res = { statusCode: 0, body: "", setHeader() {}, end(value) { this.body = String(value || ""); } };
  try {
    await handler({ method: "POST", headers: {}, async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify(payload)); } }, res);
  } finally {
    global.fetch = originalFetch;
    console.error = originalError;
  }
  return { calls, status: res.statusCode, body: JSON.parse(res.body) };
}
const open = (status, answer) => run(confirm, { token: "a".repeat(64) }, (c) => c.url.includes("/rpc/") ? reply(answer) : reply([{ id: ID, status }]));

test("opening the link only starts the wait: nothing is deleted and no email is sent from here", async () => {
  for (const scope of ["account", "data"]) {
    const { calls, status, body } = await open("pending", { ok: true, scope, delete_at: "2027-01-28T10:00:00Z" });
    assert.equal(status, 200);
    assert.deepEqual(body, { ok: true, nobody: false, scope, delete_at: "2027-01-28T10:00:00Z" });
    assert.deepEqual(calls.map((c) => new URL(c.url).pathname), ["/rest/v1/data_deletion_requests", "/rest/v1/rpc/schedule_deletion"]);
    assert.deepEqual(calls[1].body, { p_request: ID });
  }
});

test("a finished request stays finished, and an old link explains itself", async () => {
  const done = await open("processed", null);
  assert.equal(done.body.already_processed, true);
  assert.equal(done.calls.length, 1);
  const old = await open("pending", { ok: false, reason: "expired" });
  assert.equal(old.status, 410);
  assert.match(old.body.message, /24 hours/);
  assert.equal((await open("pending", { ok: true, nobody: true })).body.nobody, true);
});

const form = { email: " Bee@Example.com ", scope: "account", reason: "Too slow", tell_me: true };

test("asking sends one email, and asking again soon after sends no more", async () => {
  const first = await run(ask, form, (c) => c.method === "GET" ? reply([]) : reply({}));
  assert.equal(first.status, 200);
  const mails = first.calls.filter((c) => c.url.includes("resend.com"));
  assert.equal(mails.length, 1);
  assert.match(mails[0].body.text, /30 days/);
  assert.equal(first.calls.find((c) => c.method === "POST" && c.url.includes("supabase")).body.tell_me, true);
  const again = await run(ask, form, (c) => c.method === "GET" ? reply([{ id: ID }]) : reply({}));
  assert.equal(again.status, 200);
  assert.equal(again.calls.length, 1);
});

test("an email that didn't go out doesn't block the next try, and 'tell me' needs a reason", async () => {
  const { calls, status } = await run(ask, { ...form, reason: "" }, (c) => c.url.includes("resend.com") ? reply({ message: "down" }, 500) : reply(c.method === "GET" ? [] : {}));
  assert.equal(status, 500);
  assert.deepEqual(calls.at(-1).body, { status: "expired" });
  assert.equal(calls.find((c) => c.method === "POST" && c.url.includes("supabase")).body.tell_me, false);
});
