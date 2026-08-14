const { shell } = require("electron");
const { exec } = require("child_process");
const path = require("path");
const fs = require("fs");
const os = require("os");

const contactsPath = path.join(__dirname, "..", "contacts.json");

function getContactNumber(name) {
  try {
    const contacts = JSON.parse(
      fs.readFileSync(contactsPath, "utf8")
    );

    const key = String(name).toLowerCase().trim();

    return contacts[key] || null;
  } catch (error) {
    console.error("Contacts file error:", error);
    return null;
  }
}

const isWin = process.platform === "win32";

function run(cmd) {
  return new Promise((resolve) => {
    exec(
      cmd,
      {
        windowsHide: true,
        maxBuffer: 1024 * 1024
      },
      (error, stdout, stderr) => {
        if (error) {
          resolve({
            ok: false,
            error: error.message,
            stdout,
            stderr
          });
        } else {
          resolve({
            ok: true,
            stdout,
            stderr
          });
        }
      }
    );
  });
}

// ==================================================
// APP MAP
// ==================================================

const APP_MAP = {
  chrome: "start chrome",
  "google chrome": "start chrome",

  edge: "start msedge",
  microsoftedge: "start msedge",

  notepad: "start notepad",

  "vs code": "code",
  vscode: "code",
  "visual studio code": "code",

  spotify: "start spotify:",

  calculator: "start calc",
  calc: "start calc",

  explorer: "start explorer",
  "file explorer": "start explorer",

  whatsapp: "start whatsapp:",

  word: "start winword",
  excel: "start excel",
  paint: "start mspaint",

  terminal: "start wt",
  powershell: "start powershell",
  cmd: "start cmd",

  settings: "start ms-settings:"
};

// ==================================================
// INSTALLED APP SEARCH
// ==================================================

async function launchInstalledApp(name) {
  if (!isWin) {
    return {
      launched: false,
      raw: ""
    };
  }

  const safeName = String(name).replace(/'/g, "''");

  const psScript = `
$match = Get-StartApps |
    Where-Object { $_.Name -like '*${safeName}*' } |
    Select-Object -First 1

if ($match) {
    if ($match.AppID -like '*!*') {
        explorer.exe "shell:appsFolder\\\\$($match.AppID)"
    }
    else {
        Start-Process -FilePath "$($match.AppID)"
    }

    Write-Output "FOUND:$($match.Name)"
}
else {
    Write-Output "NOTFOUND"
}
`;

  const command =
    `powershell -NoProfile -ExecutionPolicy Bypass -Command ` +
    `"${psScript.replace(/\r?\n/g, " ")}"`;

  const result = await run(command);

  const foundInstalled =
    result.ok &&
    String(result.stdout || "").includes("FOUND:");

  return {
    launched: foundInstalled,
    raw: result.stdout || ""
  };
}

// ==================================================
// OPEN / CLOSE APP
// ==================================================

async function openApp({ appName, action = "open" }) {
  if (!isWin) {
    return {
      ok: false,
      message: "This action requires Windows."
    };
  }

  const key = String(appName || "")
    .trim()
    .toLowerCase();

  if (!key) {
    return {
      ok: false,
      message: "Application name missing."
    };
  }

  // CLOSE APP
  if (action === "close") {
    const processMap = {
      chrome: "chrome.exe",
      "google chrome": "chrome.exe",
      edge: "msedge.exe",
      notepad: "notepad.exe",
      spotify: "spotify.exe",
      whatsapp: "WhatsApp.exe",
      word: "WINWORD.EXE",
      excel: "EXCEL.EXE",
      "vs code": "Code.exe",
      vscode: "Code.exe",
      "visual studio code": "Code.exe"
    };

    const processName =
      processMap[key] ||
      `${key.replace(/\s+/g, "")}.exe`;

    const result = await run(
      `taskkill /IM "${processName}" /F`
    );

    return {
      ok: result.ok,
      message: result.ok
        ? `Closed ${appName}.`
        : `Couldn't find a running process for ${appName}.`
    };
  }

  // MINIMIZE
  if (action === "minimize") {
    return {
      ok: false,
      message: "Minimize is not supported for individual apps yet."
    };
  }

  // COMMON APPS
  if (APP_MAP[key]) {
    const result = await run(APP_MAP[key]);

    return {
      ok: result.ok,
      message: result.ok
        ? `Opened ${appName}.`
        : `Couldn't open ${appName}: ${result.error}`
    };
  }

  // INSTALLED APPS
  const installed = await launchInstalledApp(key);

  if (installed.launched) {
    return {
      ok: true,
      message: `Opened your installed ${appName} app.`
    };
  }

  // FALLBACK
  const fallback = await run(
    `start "" "${key}"`
  );

  return {
    ok: fallback.ok,
    message: fallback.ok
      ? `Opened ${appName}.`
      : `Couldn't find or open "${appName}".`
  };
}

// ==================================================
// MEDIA CONTROL
// ==================================================

async function playMedia({
  query,
  platform = "youtube",
  control
}) {
  // ------------------------------------------------
  // MEDIA CONTROL
  // ------------------------------------------------

  if (control) {
    if (!isWin) {
      return {
        ok: false,
        message: "Media controls require Windows."
      };
    }

    const keyMap = {
      play: 0xB3,
      pause: 0xB3,
      next: 0xB0,
      volume_up: 0xAF,
      volume_down: 0xAE
    };

    const vk = keyMap[control];

    if (!vk) {
      return {
        ok: false,
        message: "Unknown media control."
      };
    }

    const psScript = `
Add-Type @"
using System;
using System.Runtime.InteropServices;

public class MediaKeys {
    [DllImport("user32.dll", SetLastError = true)]
    public static extern void keybd_event(
        byte bVk,
        byte bScan,
        uint dwFlags,
        UIntPtr dwExtraInfo
    );
}
"@

[MediaKeys]::keybd_event(
    ${vk},
    0,
    0,
    [UIntPtr]::Zero
)

Start-Sleep -Milliseconds 80

[MediaKeys]::keybd_event(
    ${vk},
    0,
    2,
    [UIntPtr]::Zero
)
`;

    const command =
      `powershell -NoProfile -ExecutionPolicy Bypass ` +
      `-Command "${psScript.replace(/\r?\n/g, " ")}"`;

    const result = await run(command);

    return {
      ok: result.ok,
      message: result.ok
        ? `Did it: ${control}.`
        : `Media control failed: ${result.error}`
    };
  }

  // ------------------------------------------------
  // QUERY REQUIRED
  // ------------------------------------------------

  if (!query) {
    return {
      ok: false,
      message: "No song/video specified."
    };
  }

  // ------------------------------------------------
  // SPOTIFY
  // ------------------------------------------------

  if (platform === "spotify") {
    try {
      await shell.openExternal(
        `spotify:search:${encodeURIComponent(query)}`
      );

      return {
        ok: true,
        message: `Opened Spotify and searched for "${query}".`
      };
    } catch (error) {
      return {
        ok: false,
        message: `Couldn't open Spotify: ${error.message}`
      };
    }
  }

  // ------------------------------------------------
  // YOUTUBE
  // ------------------------------------------------

  const url =
    `https://www.youtube.com/results?search_query=` +
    `${encodeURIComponent(query)}`;

  try {
    await shell.openExternal(url);
  } catch (error) {
    return {
      ok: false,
      message: `Couldn't open YouTube: ${error.message}`
    };
  }

  // Wait for browser
  await new Promise((resolve) =>
    setTimeout(resolve, 5000)
  );

  // Try first result
  if (isWin) {
    const psCmd =
      `powershell -NoProfile -Command ` +
      `"$wshell = New-Object -ComObject WScript.Shell; ` +
      `$wshell.SendKeys('{TAB}'); ` +
      `$wshell.SendKeys('{TAB}'); ` +
      `$wshell.SendKeys('~')"`; 

    await run(psCmd);
  }

  return {
    ok: true,
    message: `Opened YouTube and tried to play "${query}".`
  };
}

// ==================================================
// OPEN WEBSITE
// ==================================================

async function openWebsite({ url }) {
  if (!url) {
    return {
      ok: false,
      message: "Website URL missing."
    };
  }

  try {
    let targetUrl = String(url).trim();

    if (!/^https?:\/\//i.test(targetUrl)) {
      targetUrl = "https://" + targetUrl;
    }

    await shell.openExternal(targetUrl);

    return {
      ok: true,
      message: `Opened ${targetUrl}.`
    };
  } catch (error) {
    return {
      ok: false,
      message: `Couldn't open website: ${error.message}`
    };
  }
}

// ==================================================
// SEND WHATSAPP MESSAGE
// ==================================================

async function sendMessage({
  number,
  name,
  message
}) {
  if (!message) {
    return {
      ok: false,
      message: "Message missing."
    };
  }

  if (!number && name) {
    number = getContactNumber(name);
  }

  if (!number) {
    return {
      ok: false,
      message:
        `I couldn't find a phone number for ` +
        `${name || "this contact"}.`
    };
  }

  const cleanNumber = String(number)
    .replace(/[^\d]/g, "");

  if (!cleanNumber) {
    return {
      ok: false,
      message: "Invalid phone number."
    };
  }

  const nativeUrl =
    `whatsapp://send?phone=${encodeURIComponent(cleanNumber)}` +
    `&text=${encodeURIComponent(message)}`;

  try {
    await shell.openExternal(nativeUrl);

    return {
      ok: true,
      message:
        `Opened WhatsApp for ${name || cleanNumber}.`
    };
  } catch (error) {
    return {
      ok: false,
      message:
        `Couldn't open WhatsApp: ${error.message}`
    };
  }
}

// ==================================================
// FILE ACTION
// ==================================================

async function fileAction({
  action,
  query,
  newName,
  destination
}) {
  const home = os.homedir();

  if (!query) {
    return {
      ok: false,
      message: "File or folder name/path missing."
    };
  }

  // ------------------------------------------------
  // SEARCH
  // ------------------------------------------------

  if (action === "search") {
    if (!isWin) {
      return {
        ok: false,
        message: "Search requires Windows."
      };
    }

    const safeQuery = String(query)
      .replace(/'/g, "''");

    const psScript = `
Get-ChildItem -Path '${home}' -Recurse
-Filter '*${safeQuery}*'
-ErrorAction SilentlyContinue |
Select-Object -First 10 -ExpandProperty FullName
`;

    const command =
      `powershell -NoProfile -ExecutionPolicy Bypass ` +
      `-Command "${psScript.replace(/\r?\n/g, " ")}"`;

    const result = await run(command);

    const files = String(result.stdout || "")
      .split(/\r?\n/)
      .filter(Boolean);

    return {
      ok: true,
      message: files.length
        ? `Found ${files.length} match(es).`
        : "No matches found.",
      files
    };
  }

  // ------------------------------------------------
  // OPEN
  // ------------------------------------------------

  if (action === "open") {
    const err = await shell.openPath(query);

    return {
      ok: !err,
      message: err
        ? `Couldn't open: ${err}`
        : `Opened ${query}.`
    };
  }

  // ------------------------------------------------
  // RENAME
  // ------------------------------------------------

  if (action === "rename") {
    if (!newName) {
      return {
        ok: false,
        message: "No new name given."
      };
    }

    try {
      const dir = path.dirname(query);
      const target = path.join(dir, newName);

      fs.renameSync(query, target);

      return {
        ok: true,
        message: `Renamed to ${newName}.`
      };
    } catch (error) {
      return {
        ok: false,
        message: `Rename failed: ${error.message}`
      };
    }
  }

  // ------------------------------------------------
  // MOVE
  // ------------------------------------------------

  if (action === "move") {
    if (!destination) {
      return {
        ok: false,
        message: "No destination given."
      };
    }

    try {
      const base = path.basename(query);
      const target = path.join(destination, base);

      fs.renameSync(query, target);

      return {
        ok: true,
        message: `Moved to ${destination}.`
      };
    } catch (error) {
      return {
        ok: false,
        message: `Move failed: ${error.message}`
      };
    }
  }

  // ------------------------------------------------
  // DELETE -> RECYCLE BIN
  // ------------------------------------------------

  if (action === "delete") {
    if (!isWin) {
      return {
        ok: false,
        message: "Delete requires Windows."
      };
    }

    const safeQuery = String(query)
      .replace(/'/g, "''");

    // IMPORTANT:
    // Keep the complete PowerShell command INSIDE
    // this JavaScript template string.
    const psScript = `
$shell = New-Object -ComObject Shell.Application

$item = Get-Item -LiteralPath '${safeQuery}' -ErrorAction Stop

$folder = $shell.Namespace($item.DirectoryName)

$fileObj = $folder.ParseName($item.Name)

$fileObj.InvokeVerb('delete')
`;

    const command =
      `powershell -NoProfile -ExecutionPolicy Bypass ` +
      `-Command "${psScript.replace(/\r?\n/g, " ")}"`;

    const result = await run(command);

    return {
      ok: result.ok,
      message: result.ok
        ? `Sent ${query} to Recycle Bin.`
        : `Delete failed: ${result.error}`
    };
  }

  return {
    ok: false,
    message: "Unknown file action."
  };
}

// ==================================================
// CODE ACTION
// ==================================================

async function codeAction({
  task,
  filePath,
  content,
  command
}) {
  // WRITE FILE
  if (task === "writeFile") {
    if (!filePath) {
      return {
        ok: false,
        message: "No file path given."
      };
    }

    try {
      fs.mkdirSync(
        path.dirname(filePath),
        { recursive: true }
      );

      fs.writeFileSync(
        filePath,
        content ?? "",
        "utf-8"
      );

      return {
        ok: true,
        message: `Wrote code to ${filePath}.`
      };
    } catch (error) {
      return {
        ok: false,
        message: `Write failed: ${error.message}`
      };
    }
  }

  // RUN COMMAND
  if (task === "runCommand") {
    if (!command) {
      return {
        ok: false,
        message: "No command given."
      };
    }

    const result = await run(command);

    return {
      ok: result.ok,
      message: result.ok
        ? "Command ran successfully."
        : `Command failed: ${result.error}`,
      output:
        (result.stdout || result.stderr || "")
          .slice(0, 2000)
    };
  }

  // OPEN IN VS CODE
  if (task === "openInEditor") {
    if (!filePath) {
      return {
        ok: false,
        message: "No file path given."
      };
    }

    const result = await run(
      `code "${filePath}"`
    );

    return {
      ok: result.ok,
      message: result.ok
        ? `Opened ${filePath} in VS Code.`
        : `Couldn't open VS Code: ${result.error}`
    };
  }

  return {
    ok: false,
    message: "Unknown code action."
  };
}

// ==================================================
// WINDOW CONTROL
// ==================================================

async function windowControl({ action }) {
  if (!isWin) {
    return {
      ok: false,
      message: "This action requires Windows."
    };
  }

  const keyMap = {
    closeTab: "^w",
    closeWindow: "%{F4}",
    newTab: "^t",
    switchTab: "^{TAB}"
  };

  const keys = keyMap[action];

  if (!keys) {
    return {
      ok: false,
      message: "Unknown window action."
    };
  }

  const psCmd =
    `powershell -NoProfile -Command ` +
    `"$wshell = New-Object -ComObject WScript.Shell; ` +
    `$wshell.SendKeys('${keys}')"`; 

  const result = await run(psCmd);

  return {
    ok: result.ok,
    message: result.ok
      ? `Done: ${action}.`
      : `Couldn't do that. Error: ${result.error}`
  };
}

// ==================================================
// SYSTEM INFO
// ==================================================

async function systemInfo() {
  const batteryResult = isWin
    ? await run(
        `powershell -NoProfile -Command ` +
        `"(Get-CimInstance -ClassName Win32_Battery).EstimatedChargeRemaining"`
      )
    : { ok: false };

  const batteryValue =
    String(batteryResult.stdout || "").trim();

  return {
    ok: true,
    time: new Date().toLocaleString(),
    platform: `${os.type()} ${os.release()}`,
    battery:
      batteryResult.ok && batteryValue
        ? `${batteryValue}%`
        : "No battery info (desktop PC?).",
    uptimeMinutes:
      Math.round(os.uptime() / 60)
  };
}

// ==================================================
// TOOL DISPATCH
// ==================================================

async function executeTool(name, args) {
  switch (name) {
    case "openApp":
      return openApp(args);

    case "playMedia":
      return playMedia(args);

    case "openWebsite":
      return openWebsite(args);

    case "sendMessage":
      return sendMessage(args);

    case "fileAction":
      return fileAction(args);

    case "windowControl":
      return windowControl(args);

    case "codeAction":
      return codeAction(args);

    case "systemInfo":
      return systemInfo();

    default:
      return {
        ok: false,
        message: `Unknown tool: ${name}`
      };
  }
}

// ==================================================
// EXPORT
// ==================================================

module.exports = {
  executeTool
};