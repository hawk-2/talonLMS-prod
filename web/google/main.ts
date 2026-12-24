// Google sends the student here after its sign-in. This hands the answer to the Talon that asked,
// which does all the checking.
const answer = location.hash.slice(1);
// The address holds a login, so it doesn't stay in this window's history.
history.replaceState(null, "", location.pathname);

const line = document.querySelector<HTMLElement>("#status")!;
if (answer) {
  // Sent two ways, since Google's pages can cut this window off from the one that opened it.
  const message = { type: "talon:google-answer", answer };
  try {
    window.opener?.postMessage(message, location.origin);
  } catch {
    /* The channel still carries it. */
  }
  const channel = new BroadcastChannel("talon-google");
  channel.postMessage(message);
  channel.close();
  line.textContent = "You can close this window and go back to Talon.";
  window.close();
} else line.textContent = "Go back to Talon and link Google Classroom from there.";
