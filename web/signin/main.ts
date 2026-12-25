// Shows Blackbaud's sign-in page in a browser tab and hands Talon the address it ends on.
// The page's traffic is encrypted here, in the browser, and checked against Blackbaud's own
// certificate, so the relay that carries it can't read it.
import EpoxyTransport from "@mercuryworkshop/epoxy-transport";
import { Plugin, ScramjetHeaders } from "@mercuryworkshop/scramjet";
import { Controller } from "@mercuryworkshop/scramjet-controller";
import { isBlackbaudCallback, isGoogleBlock } from "@hawk2/osprey";

const status = document.querySelector<HTMLElement>("#status")!;
const page = document.querySelector<HTMLIFrameElement>("#page")!;
const before = document.querySelector<HTMLElement>("#before")!;
const say = (text: string) => (status.textContent = text);

/** Talon opened this in a hidden frame to sign in again. Nobody is there to answer. */
let quiet = false;
/** Google's pages that wait for a person. */
const asksPerson = ({ hostname, pathname }: URL) =>
  hostname === "accounts.google.com" &&
  /\/(identifier|challenge|accountchooser|selectaccount|rejected|consent)/i.test(pathname);
const needsStudent = () =>
  window.parent.postMessage({ type: "talon:needs-student" }, location.origin);

/** Tells the student what to expect, and waits until they choose to go on. */
async function explain() {
  // An iPad calls itself a Mac, but only the iPad has a touch screen.
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const iPad = /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  document.querySelector<HTMLElement>(apple || iPad ? "#iphone" : "#other")!.hidden = false;
  status.hidden = true;
  before.hidden = false;
  const button = document.querySelector<HTMLButtonElement>("#continue")!;
  await new Promise((resolve) => button.addEventListener("click", resolve, { once: true }));
  before.hidden = true;
  status.hidden = false;
  page.hidden = false;
}

/** Only Blackbaud's own pages open here, whoever made the link. */
function blackbaudAddress(value: string | null): string | undefined {
  try {
    const url = new URL(value ?? "");
    const ours = url.protocol === "https:" && url.hostname.endsWith(".blackbaud.com");
    return ours && !url.username && !url.password && !url.port ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** Sent two ways, since a sign-in can cut this tab off from the one that opened it. */
function handOver(url: string, attempt: string) {
  const message = { type: "talon:blackbaud-callback", url, attempt };
  try {
    window.opener?.postMessage(message, location.origin);
  } catch {
    /* The channel still carries it. */
  }
  new BroadcastChannel("talon-signin").postMessage(message);
  page.remove();
  say("Signed in. You can close this tab and go back to Talon.");
}

const ended = (text: string) => {
  const headers = new ScramjetHeaders();
  headers.set("content-type", "text/plain; charset=utf-8");
  return { body: text, headers, status: 200, statusText: "OK" };
};

async function open() {
  const given = new URLSearchParams(location.hash.slice(1));
  const target = blackbaudAddress(given.get("url"));
  const attempt = given.get("attempt") ?? "";
  // The address holds this attempt's details, so it doesn't stay in the tab's history.
  quiet = given.get("quiet") === "1" && window.parent !== window;
  history.replaceState(null, "", location.pathname);
  if (!target || !attempt) return say("Go back to Talon and press Link Blackbaud again.");
  if (!("serviceWorker" in navigator))
    return say("This browser can't open the sign-in here. Private windows often block it.");

  const { relay } = (await (await fetch("/signin/config.json")).json()) as { relay?: string };
  if (!relay) return say("Blackbaud can't be linked on this site yet.");
  if (quiet) page.hidden = false;
  else await explain();
  await navigator.serviceWorker.register("/signin/sw.js", { scope: "/signin/" });
  const { active } = await navigator.serviceWorker.ready;

  const controller = new Controller({
    serviceworker: navigator.serviceWorker.controller ?? active!,
    transport: new EpoxyTransport({ wisp: relay }),
    config: {
      prefix: "/signin/~/",
      scramjetPath: "/signin/proxy/scramjet.js",
      injectPath: "/signin/proxy/controller.inject.js",
      wasmPath: "/signin/proxy/scramjet.wasm",
      virtualWasmPath: "scramjet.wasm.js",
      // Copied into the page as source text, so these can't be the built-in functions themselves.
      codec: {
        encode: (url: string) => (url ? encodeURIComponent(url) : url),
        decode: (url: string) => (url ? decodeURIComponent(url) : url),
      },
    },
  });
  await controller.wait();
  const frame = controller.createFrame(page);
  // Blackbaud's logo is an image with an empty address, which its styles look for to draw the logo.
  // The proxy fills in every empty address, so this one is emptied again.
  new Plugin("talon-logo").tap(frame.hooks.init.post, ({ window: inside, client }) => {
    const { prototype } = (inside as Window & typeof globalThis).Element;
    const { setAttribute } = prototype;
    prototype.setAttribute = function (name, value) {
      setAttribute.call(this, name, value);
      if (this.localName === "img" && `${name}`.toLowerCase() === "src" && `${value}` === "")
        client.natives.call("Element.prototype.setAttribute", this, "src", "");
    };
  });
  let finished = false;
  new Plugin("talon-callback").tap(frame.hooks.fetch.intercept, ({ parsed }, props) => {
    const url = parsed.url.href;
    // The code in this address works once, so Blackbaud's page must not use it first.
    if (isBlackbaudCallback(url)) {
      props.response = ended("Signed in.");
      if (!finished) handOver(url, attempt);
      finished = true;
    } else if (quiet && (asksPerson(parsed.url) || isGoogleBlock(url))) needsStudent();
    else if (isGoogleBlock(url))
      say(
        "Google wouldn't sign in from this tab. Close it, then add your homework by hand in Talon.",
      );
  });
  say("Sign in below with your school account.");
  frame.go(target);
}

open().catch(() => {
  say("The sign-in page didn't open. Close this tab and try again.");
  if (quiet) needsStudent();
});
