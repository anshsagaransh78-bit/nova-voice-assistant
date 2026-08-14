const path = require("path");
require("dotenv").config({
  path: path.join(__dirname, ".env")
});

const { app, BrowserWindow, ipcMain } = require("electron");

const { executeTool } = require("./src/toolExecutor");
const auth = require("./src/authModule");

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 480,
    height: 860,
    minWidth: 380,
    minHeight: 640,
    backgroundColor: "#05060a",
    autoHideMenuBar: true,
    webPreferences: {
      // This app only ever loads its own local HTML/JS (never remote web content),
      // so we relax isolation to let the renderer use Node/npm modules (like @google/genai)
      // directly without a bundler. Do NOT load remote URLs in this window.
      nodeIntegration: true,
      contextIsolation: false,
      sandbox: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, "renderer", "login.html"));
}

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// ---------- IPC: Auth ----------
ipcMain.handle("auth:hasAccount", () => auth.hasAccountSetUp());
ipcMain.handle("auth:createAccount", (_e, { bossName, pin }) => auth.createAccount(bossName, pin));
ipcMain.handle("auth:verifyPin", (_e, { pin }) => auth.verifyPin(pin));
ipcMain.handle("auth:getBossName", () => auth.getBossName());

// ---------- IPC: Env / config ----------
ipcMain.handle("env:getApiKey", () => process.env.GEMINI_API_KEY || "");

// ---------- IPC: Navigation ----------
ipcMain.handle("nav:goToMain", () => {
  mainWindow.loadFile(path.join(__dirname, "renderer", "index.html"));
});
ipcMain.handle("nav:goToLogin", () => {
  mainWindow.loadFile(path.join(__dirname, "renderer", "login.html"));
});

// ---------- IPC: Tool execution (the actual Windows automation) ----------
ipcMain.handle("tool:execute", async (_e, { name, args }) => {
  try {
    return await executeTool(name, args || {});
  } catch (err) {
    return { ok: false, message: `Tool crashed: ${err.message}` };
  }
});
