(() => {
  "use strict";
  const message = document.querySelector("#auth-message");
  const signIn = document.querySelector("#sign-in");
  const params = new URLSearchParams(window.location.search);
  const error = params.get("error");
  if (error) {
    message.textContent = error;
    message.hidden = false;
  }

  signIn.setAttribute("aria-disabled", "true");
  signIn.addEventListener("click", (event) => {
    if (signIn.getAttribute("aria-disabled") === "true") event.preventDefault();
  });

  fetch("/healthz", { headers: { Accept: "application/json" }, cache: "no-store" })
    .then(async (response) => {
      if (!response.ok) throw new Error("Main Server is not reachable at this site origin.");
      const health = await response.json();
      if (health.service !== "nodren-main-server" || !health.account_sign_in_available) {
        throw new Error("Account sign-in is not configured for this Nodren deployment.");
      }
      signIn.removeAttribute("aria-disabled");
      if (!error) message.hidden = true;
    })
    .catch((error) => {
      signIn.removeAttribute("href");
      signIn.setAttribute("aria-disabled", "true");
      message.textContent = error.message || "Account sign-in is not available.";
      message.dataset.kind = "error";
      message.hidden = false;
    });
})();
