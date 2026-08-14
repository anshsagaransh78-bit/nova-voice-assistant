/**
 * Function declarations exposed to the Gemini Live API.
 * Loaded by the renderer and passed into session config as `tools`.
 * NOTE: this file has no Node-only requires so it can be safely
 * loaded in the renderer via <script> as well as required in main.
 */

const TOOL_DECLARATIONS = [
  {
    name: "openApp",
    description:
      "Open, focus, or close an installed Windows application by name. Use this whenever " +
      "Boss asks to open/launch/close/minimize any app (e.g. Chrome, Notepad, Spotify, VS Code).",
    parameters: {
      type: "object",
      properties: {
        appName: { type: "string", description: "Name of the application, e.g. 'chrome', 'spotify', 'notepad'." },
        action: {
          type: "string",
          enum: ["open", "close", "minimize"],
          description: "What to do with the app. Defaults to 'open'."
        }
      },
      required: ["appName"]
    }
  },
  {
    name: "playMedia",
    description:
      "Play a song, video, or playlist that Boss asks for, by searching YouTube (default) or " +
      "opening Spotify. Also handles play/pause/next/volume control words.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "What to play, e.g. 'Blinding Lights by The Weeknd'." },
        platform: {
          type: "string",
          enum: ["youtube", "spotify"],
          description: "Where to play it. Defaults to 'youtube'."
        },
        control: {
          type: "string",
          enum: ["play", "pause", "next", "volume_up", "volume_down"],
          description: "Use this instead of `query` for simple playback controls on the currently playing media."
        }
      }
    }
  },
  {
    name: "openWebsite",
    description: "Open a specific website URL in the default browser.",
    parameters: {
      type: "object",
      properties: {
        url: { type: "string", description: "Full URL to open, e.g. 'https://github.com'." }
      },
      required: ["url"]
    }
  },
  {
  name: "sendMessage",
  description:
    "Send a WhatsApp message to a contact by name or directly to a phone number. " +
    "If Boss provides a contact name such as Mohit, Rahul, or Aman, use the contact name. " +
    "The application will look up the saved phone number automatically. " +
    "If Boss provides a phone number directly, use the phone number. " +
    "Always get the message content from Boss's command.",
  parameters: {
    type: "object",
    properties: {
      name: {
        type: "string",
        description:
          "Name of the WhatsApp contact, e.g. 'Mohit', 'Rahul', or 'Aman'. " +
          "Use this when Boss says a person's name."
      },
      number: {
        type: "string",
        description:
          "Recipient phone number with country code. Use this only when Boss gives a phone number directly."
      },
      message: {
        type: "string",
        description:
          "The exact text message content to send."
      }
    },
    required: ["message"]
  }
},
{
  name: "fileAction",
    description:
  "Search for, open, rename, move, or delete a file/folder on the PC. Deleting is " +
    "irreversible-ish (goes to a safety-check step) so double check before calling with 'delete'.",
    parameters: {
    type: "object",
      properties: {
      action: {
        type: "string",
          enum: ["search", "open", "rename", "move", "delete"],
          description: "What to do."
      },
      query: { type: "string", description: "File name or search term." },
      newName: { type: "string", description: "New name, only used for 'rename'." },
      destination: { type: "string", description: "Destination folder path, only used for 'move'." }
    },
    required: ["action", "query"]
  }
},
{
  name: "codeAction",
    description:
  "Write new code, edit existing code, or run a terminal command for Boss. Use this for any " +
    "coding-related request: creating a file with code, modifying a file, or running a build/" +
    "test/npm/git command. Opens the result in VS Code when relevant.",
    parameters: {
    type: "object",
      properties: {
      task: {
        type: "string",
          enum: ["writeFile", "runCommand", "openInEditor"],
          description: "The kind of coding action to perform."
      },
      filePath: { type: "string", description: "Path to the file to write/open (for writeFile/openInEditor)." },
      content: { type: "string", description: "The full file content to write (for writeFile)." },
      command: { type: "string", description: "Shell command to run (for runCommand)." }
    },
    required: ["task"]
  }
},
{
  name: "windowControl",
    description:
  "Close the current browser tab, close the current window, or open a new tab in whatever " +
    "app/window currently has focus. Use this when Boss says things like 'ye tab band karo', " +
    "'close this tab', 'is window ko band karo', or 'naya tab kholo'.",
    parameters: {
    type: "object",
      properties: {
      action: {
        type: "string",
          enum: ["closeTab", "closeWindow", "newTab", "switchTab"],
          description: "Which window/tab action to perform on the currently focused window."
      }
    },
    required: ["action"]
  }
},
{
  name: "systemInfo",
    description: "Get quick system status: battery level, current time, and OS info.",
      parameters: {
    type: "object",
      properties: { }
  }
}
];

if (typeof module !== "undefined" && module.exports) {
  module.exports = { TOOL_DECLARATIONS };
}
