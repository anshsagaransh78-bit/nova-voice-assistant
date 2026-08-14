const { ipcRenderer } = require("electron");

const setupView = document.getElementById("setup-view");
const loginView = document.getElementById("login-view");

async function init() {
  const hasAccount = await ipcRenderer.invoke("auth:hasAccount");
  if (hasAccount) {
    const bossName = await ipcRenderer.invoke("auth:getBossName");
    document.getElementById("welcome-back-text").textContent = `Welcome back, ${bossName}.`;
    loginView.classList.remove("hidden");
    document.getElementById("login-pin").focus();
  } else {
    setupView.classList.remove("hidden");
    document.getElementById("setup-name").focus();
  }
}

document.getElementById("setup-btn").addEventListener("click", async () => {
  const name = document.getElementById("setup-name").value.trim();
  const pin = document.getElementById("setup-pin").value.trim();
  const pinConfirm = document.getElementById("setup-pin-confirm").value.trim();
  const errorEl = document.getElementById("setup-error");
  errorEl.textContent = "";

  if (!name) return (errorEl.textContent = "I need a name to call you, Boss.");
  if (pin.length < 4) return (errorEl.textContent = "PIN needs to be at least 4 digits.");
  if (pin !== pinConfirm) return (errorEl.textContent = "PINs don't match. Try again.");

  await ipcRenderer.invoke("auth:createAccount", { bossName: name, pin });
  await ipcRenderer.invoke("nav:goToMain");
});

document.getElementById("login-btn").addEventListener("click", attemptLogin);
document.getElementById("login-pin").addEventListener("keydown", (e) => {
  if (e.key === "Enter") attemptLogin();
});

async function attemptLogin() {
  const pin = document.getElementById("login-pin").value.trim();
  const errorEl = document.getElementById("login-error");
  errorEl.textContent = "";

  const result = await ipcRenderer.invoke("auth:verifyPin", { pin });
  if (result.ok) {
    await ipcRenderer.invoke("nav:goToMain");
  } else {
    errorEl.textContent = "Wrong PIN. Nice try though.";
  }
}

init();
