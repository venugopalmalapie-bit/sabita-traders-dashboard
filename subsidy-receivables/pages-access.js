const api = "https://sabita-subsidy-receivables.venug1809.chatgpt.site/pages";
const storageKey = "sabita-dealer-session";
const form = document.querySelector("#pages-login");
const password = document.querySelector("#pages-password");
const button = form.querySelector("button");
const message = document.querySelector("#access-message");
let session = sessionStorage.getItem(storageKey);

function lockLedger() {
  sessionStorage.removeItem(storageKey);
  location.reload();
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers);
  if (session) headers.set("X-Sabita-Dealer-Session", session);
  return fetch(api + path, { ...options, headers, credentials: "omit", cache: "no-store" });
}

export async function dealerFetch(path, options) {
  const response = await request(path, options);
  if (response.status === 401) lockLedger();
  return response;
}

async function openLedger() {
  await import("./app.js?v=hosted-refresh");
  delete document.body.dataset.pagesLocked;
}

document.querySelector("#pages-lock").addEventListener("click", lockLedger);

form.addEventListener("submit", async event => {
  event.preventDefault();
  button.disabled = true;
  message.textContent = "Opening the ledger…";
  try {
    const response = await request("/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: password.value }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    session = result.session;
    sessionStorage.setItem(storageKey, session);
    password.value = "";
    await openLedger();
  } catch (error) {
    message.textContent = error.message === "Failed to fetch" ? "The ledger service is unavailable. Try again shortly." : error.message;
  } finally {
    button.disabled = false;
  }
});

if (session) {
  request("/session").then(response => {
    if (response.ok) return openLedger();
    sessionStorage.removeItem(storageKey);
    session = null;
  }).catch(() => {
    message.textContent = "The ledger service is unavailable. Try again shortly.";
  });
}
