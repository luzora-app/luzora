(function () {
  "use strict";

  var root = document.getElementById("delete-confirmation");
  if (!root) return;

  var title = root.querySelector("[data-confirm-title]");
  var text = root.querySelector("[data-confirm-text]");
  var primary = root.querySelector("[data-confirm-primary]");
  var secondary = root.querySelector("[data-confirm-secondary]");

  function setCopy(nextTitle, nextText) {
    if (title) title.textContent = nextTitle;
    if (text) text.textContent = nextText;
  }

  function setActions(showPrimary) {
    if (primary) primary.style.display = showPrimary ? "" : "none";
    if (secondary) secondary.textContent = showPrimary ? "Go Home" : "Go Home";
  }

  async function confirmRequest(token) {
    var response = await fetch("/api/data-deletion-confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: token })
    });

    var data = null;
    try {
      data = await response.json();
    } catch (error) {}

    if (response.ok && data && data.ok) {
      return data;
    }

    var message = data && data.message || "That didn’t work. Please try again.";
    throw new Error(message);
  }

  async function start() {
    var token = new URLSearchParams(window.location.search).get("token") || "";

    if (!token) {
      setCopy(
        "Deletion link required",
        "Open the link in the email we sent you."
      );
      setActions(false);
      return;
    }

    setCopy("One moment", "We’re checking your link.");
    setActions(false);

    try {
      var result = await confirmRequest(token);
      if (result.already_processed) {
        setCopy("Already deleted", "There’s nothing left to do.");
      } else if (result.nobody) {
        setCopy("Nothing to delete", "There’s no Luzora account with this email. If you got our newsletter, we’ve taken you off the list.");
      } else {
        var day = new Date(result.delete_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
        setCopy(
          result.scope === "data" ? "Your data will be deleted on " + day : "Your account will be deleted on " + day,
          result.scope === "data"
            ? "Changed your mind? Open Account settings in Luzora before then and choose Keep my data."
            : "Changed your mind? Sign in before then and everything is still here."
        );
      }
      setActions(false);

      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, "", window.location.pathname);
      }
    } catch (error) {
      setCopy(
        "That link didn’t work",
        error && error.message ? error.message : "Please ask for a new link."
      );
      setActions(false);
    }
  }

  start();
})();
