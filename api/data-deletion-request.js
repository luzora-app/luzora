const crypto = require("crypto");

const SUPABASE_URL = process.env.SUPABASE_URL || "https://wtunedbjhpxnmlsvssiw.supabase.co";
const RESEND_API_URL = "https://api.resend.com";
const USER_AGENT = "luzora-website/1.0";

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function cleanEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

function getSiteOrigin(req) {
  var envOrigin = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (envOrigin) return envOrigin.replace(/\/+$/, "");

  var host = req.headers["x-forwarded-host"] || req.headers.host || "www.luzora.app";
  var proto = req.headers["x-forwarded-proto"] || "https";
  return proto + "://" + host;
}

async function readJson(req) {
  var chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }

  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function callResend(path, options) {
  var apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not configured.");
  }

  var response = await fetch(RESEND_API_URL + path, {
    method: options.method,
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json",
      "User-Agent": USER_AGENT
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  var data = null;
  try {
    data = await response.json();
  } catch (error) {}

  if (!response.ok) {
    var message = data && (data.message || data.name || data.error);
    throw new Error(message || "Resend email failed.");
  }

  return data;
}

async function database(path, options) {
  var serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured.");
  }

  var response = await fetch(SUPABASE_URL + "/rest/v1/data_deletion_requests" + path, {
    method: options.method,
    headers: {
      apikey: serviceKey,
      Authorization: "Bearer " + serviceKey,
      "Content-Type": "application/json",
      Prefer: "return=minimal"
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  if (!response.ok) throw new Error((await response.text().catch(function () { return ""; })) || "Could not store the deletion request.");
  return options.method === "GET" ? response.json() : null;
}

/** The one email that asks them to confirm. If they don't, we never write again. */
function verificationEmail(verifyUrl, scope) {
  var what = scope === "account" ? "Luzora account" : "Luzora tasks and projects";
  var lines = [
    "You asked us to delete your " + what + ". Open this link to confirm it was you.",
    "Nothing is deleted for 30 days after that, so you can still change your mind.",
    "The link works for 24 hours. Didn't ask for this? Ignore this email and nothing happens."
  ];
  var font = "font-family:'DM Sans','Helvetica Neue',Helvetica,Arial,sans-serif;";
  var paragraph = function (line) { return '<p class="ink" style="margin:0 0 16px;' + font + 'font-size:16px;line-height:24px;color:#151411;">' + line + "</p>"; };
  var html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">'
    + "<style>:root{color-scheme:light dark}@media (prefers-color-scheme:dark){.ink{color:#f3f2ee!important}}</style></head>"
    + '<body style="margin:0;padding:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:32px 16px;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px;"><tr><td align="left">'
    + '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding-right:10px;"><img src="https://app.luzora.app/assets/pwa/icon-192.png" width="32" height="32" alt="" style="display:block;border-radius:10px;"></td>'
    + '<td class="ink" style="' + font + 'font-size:18px;line-height:32px;font-weight:700;color:#151411;">Luzora</td></tr></table>'
    + '<h1 class="ink" style="margin:32px 0 20px;' + font + 'font-size:30px;line-height:36px;font-weight:700;letter-spacing:-0.03em;color:#151411;">Was this you?</h1>'
    + paragraph(lines[0])
    + '<div style="padding:8px 0 24px;"><a href="' + verifyUrl.replace(/&/g, "&amp;").replace(/"/g, "&quot;") + '" style="display:inline-block;padding:12px 20px;border-radius:16px;border:1px solid #d9ad1c;border-bottom-width:3px;background:#fecc0c;color:#151411;' + font + 'font-size:16px;line-height:22px;font-weight:600;text-decoration:none;">Yes, it was me</a></div>'
    + paragraph(lines[1]) + paragraph(lines[2])
    + "</td></tr></table></td></tr></table></body></html>";
  return { html: html, text: [lines[0], verifyUrl, lines[1], lines[2], "Victor from Luzora"].join("\n\n") };
}

async function sendVerificationEmail(email, verifyUrl, scope) {
  var mail = verificationEmail(verifyUrl, scope);
  return callResend("/emails", {
    method: "POST",
    body: {
      from: "Luzora <hello@luzora.app>",
      to: [email],
      reply_to: "hello@luzora.app",
      subject: "Confirm it's you",
      html: mail.html,
      text: mail.text
    }
  });
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { ok: false, message: "Method not allowed." });
  }

  try {
    var body = await readJson(req);
    var email = cleanEmail(body.email);
    var scope = String(body.scope || "").trim();
    var reason = String(body.reason || "").trim();

    if (!isValidEmail(email)) {
      return json(res, 400, { ok: false, message: "Please enter a valid email address." });
    }

    if (scope !== "data" && scope !== "account") {
      return json(res, 400, { ok: false, message: "Please choose what you want to delete." });
    }

    if (reason.length > 2000) {
      return json(res, 400, { ok: false, message: "Please keep the optional reason under 2,000 characters." });
    }

    // Pressing the button again doesn't send the same email again.
    var recent = await database("?email_normalized=eq." + encodeURIComponent(email) + "&scope=eq." + scope +
      "&status=eq.pending&requested_at=gt." + encodeURIComponent(new Date(Date.now() - 10 * 60 * 1000).toISOString()) + "&select=id&limit=1", { method: "GET" });
    if (recent && recent.length) return json(res, 200, { ok: true });

    var token = crypto.randomBytes(32).toString("hex");
    var tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    var now = Date.now();
    var expiresAt = new Date(now + 24 * 60 * 60 * 1000).toISOString();
    var siteOrigin = getSiteOrigin(req);
    var verifyUrl = siteOrigin + "/delete-confirmed?token=" + encodeURIComponent(token);

    var row = {
      email,
      scope,
      reason,
      token_hash: tokenHash,
      status: "pending",
      page_url: body.page_url ? String(body.page_url).slice(0, 1000) : null,
      referrer: body.referrer ? String(body.referrer).slice(0, 1000) : null,
      user_agent: req.headers["user-agent"] || body.user_agent || null,
      expires_at: expiresAt,
      tell_me: body.tell_me === true && reason !== ""
    };
    await database("", { method: "POST", body: row });

    try {
      await sendVerificationEmail(email, verifyUrl, scope);
    } catch (error) {
      // It never arrived, so trying again must send a new one.
      await database("?token_hash=eq." + tokenHash, { method: "PATCH", body: { status: "expired" } }).catch(function () {});
      throw error;
    }

    return json(res, 200, { ok: true });
  } catch (error) {
    console.error("Luzora data deletion request failed:", error);
    return json(res, 500, {
      ok: false,
      message: "Could not send the verification email. Please try again."
    });
  }
};
