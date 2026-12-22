import { STARTING_SITES } from "./visits.js";

const HOME = "https://talon-lms.vercel.app";
const NAMES = {
  "youtube.com": "YouTube",
  "instagram.com": "Instagram",
  "tiktok.com": "TikTok",
  "reddit.com": "Reddit",
  "x.com": "X",
  "twitch.tv": "Twitch",
  "netflix.com": "Netflix",
  "discord.com": "Discord",
};
const $ = (id) => document.querySelector(`#${id}`);
let sites = [];

function fail(message = "") {
  $("error").textContent = message;
  $("error").hidden = !message;
}

function showSites() {
  $("sites").replaceChildren(
    ...STARTING_SITES.map((site) => {
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.value = site;
      box.checked = sites.includes(site);
      label.append(box, NAMES[site] ?? site);
      return label;
    }),
  );
}

$("sites").addEventListener("change", async ({ target }) => {
  const before = sites;
  sites = target.checked ? [...sites, target.value] : sites.filter((site) => site !== target.value);
  fail();
  try {
    await chrome.storage.local.set({ sites });
  } catch {
    sites = before;
    target.checked = !target.checked;
    fail("That choice couldn't be saved. Try again.");
  }
});

$("test").addEventListener("click", async () => {
  const result = $("test-result");
  try {
    if ((await chrome.notifications.getPermissionLevel()) !== "granted") throw new Error("denied");
    // Clearing first makes a second test show up again.
    await chrome.notifications.clear("talon-test");
    await chrome.notifications.create("talon-test", {
      type: "basic",
      iconUrl: "icons/icon-192.png",
      title: "Talon",
      message: "Alerts work. This is what one looks like.",
    });
    result.textContent =
      "Nothing showed up? Allow notifications for this browser in your computer's settings, and turn off Do Not Disturb.";
  } catch {
    result.textContent =
      "This browser is blocking alerts. Talon still asks about a break when you go back to its tab.";
  }
});

$("open").addEventListener("click", async () => {
  fail();
  try {
    const [tab] = await chrome.tabs.query({ url: `${HOME}/*` });
    if (!tab) return void (await chrome.tabs.create({ url: HOME }));
    // A tab that was open before the extension can't hear it until it reloads.
    const heard = await chrome.tabs
      .sendMessage(
        tab.id,
        {
          source: "talon-extension",
          type: "hello",
          version: chrome.runtime.getManifest().version,
        },
        { frameId: 0 },
      )
      .catch(() => false);
    if (!heard) await chrome.tabs.reload(tab.id);
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  } catch {
    fail("Talon couldn't be opened. Go to talon-lms.vercel.app yourself.");
  }
});

function showConnected(connected) {
  $("connected").textContent = connected ? "Connected. You can close this tab." : "";
  $("connected").classList.toggle("ok", connected);
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.connected) showConnected(changes.connected.newValue === true);
  if (changes.sites) {
    sites = changes.sites.newValue ?? STARTING_SITES;
    for (const box of $("sites").querySelectorAll("input")) box.checked = sites.includes(box.value);
  }
});

try {
  const saved = await chrome.storage.local.get(["sites", "connected"]);
  sites = saved.sites ?? STARTING_SITES;
  showConnected(saved.connected === true);
} catch {
  sites = STARTING_SITES;
  fail("Talon couldn't read your saved choices. Reload this page.");
}
showSites();
