const crypto = require("crypto");

const SUPABASE_URL = process.env.SUPABASE_URL || "https://wtunedbjhpxnmlsvssiw.supabase.co";

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  var chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }

  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function supabaseRequest(path, options) {
  var serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured.");
  }

  var response = await fetch(SUPABASE_URL + path, {
    method: options.method,
    headers: {
      apikey: serviceKey,
      Authorization: "Bearer " + serviceKey,
      "Content-Type": "application/json",
      Prefer: options.prefer || "return=representation"
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  var text = "";
  try {
    text = await response.text();
  } catch (error) {}

  var data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch (error) {
      data = text;
    }
  }

  if (!response.ok) {
    var message = data && typeof data === "object" && (data.message || data.error_description || data.error);
    throw new Error(typeof data === "string" ? data : message || "Supabase request failed.");
  }

  return data;
}

// Opening the emailed link starts the 30-day wait. The deletion itself, and
// every email about it, is done by the account-deletions function (Luzora-App).
const PROBLEM = {
  expired: "This link is older than 24 hours. Please ask for a new one.",
  cancelled: "You chose to keep your account after this link was sent, so it no longer works. You can ask again.",
  rejected: "This request was closed. You can ask again.",
  admin: "This is an administrator's account, so it can't be deleted here."
};

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { ok: false, message: "Method not allowed." });
  }

  try {
    var body = await readJson(req);
    var token = String(body.token || "").trim();

    if (!/^[a-f0-9]{64}$/i.test(token)) {
      return json(res, 400, { ok: false, message: "This link isn't complete. Open it from the email again." });
    }

    var tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    var rows = await supabaseRequest(
      "/rest/v1/data_deletion_requests?token_hash=eq." + tokenHash + "&select=id,status",
      { method: "GET" }
    );
    var request = Array.isArray(rows) ? rows[0] : null;

    if (!request) {
      return json(res, 404, { ok: false, message: "We don't know this link. Please ask for a new one." });
    }
    if (request.status === "processed") {
      return json(res, 200, { ok: true, already_processed: true });
    }

    var answer = await supabaseRequest("/rest/v1/rpc/schedule_deletion", {
      method: "POST",
      body: { p_request: request.id }
    });
    if (!answer || !answer.ok) {
      return json(res, 410, { ok: false, message: PROBLEM[answer && answer.reason] || "Please ask for a new link." });
    }
    return json(res, 200, { ok: true, nobody: Boolean(answer.nobody), scope: answer.scope, delete_at: answer.delete_at });
  } catch (error) {
    console.error("Luzora data deletion confirmation failed:", error);
    return json(res, 500, { ok: false, message: "That didn't work, and nothing was changed. Please try again." });
  }
};
