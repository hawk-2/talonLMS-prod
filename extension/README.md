# Talon browser extension

The extension works in Chrome, Edge, Brave, Vivaldi, Opera and other browsers built on Chromium 120 or later. In Talon on a computer, open **Settings > Get the extension** to download it. To load it from this repo, open `chrome://extensions` in any of those browsers, turn on **Developer mode**, select **Load unpacked**, and choose this `extension` folder.

A setup guide opens after the first install. It picks the sites to time, sends a test alert, and opens Talon or reloads the tab that's already open. The popup links back to it.

The extension works with Talon at `https://talon-lms.vercel.app` and the local app at `http://127.0.0.1:4190`. Start a homework or review block in Talon, then use a listed site for at least two minutes. Return to Talon for the calendar choice, or click the notification when returning to another page. Readjusting the calendar records a break. **This was for homework** asks what the student was doing and checks it against tonight's assignments. Unless it clearly doesn't match, the time counts as work. Undo is available until the Flight or other saved plans change.

Use the extension popup to add or remove sites. A listed domain includes its subdomains. The browser asks for access when you add a new domain. Removing an added domain releases its optional permission. The default domains have install-time permissions, and removing them from the list stops timing them.

The extension times only the active tab in the focused browser window. It stores the site list and visit timing locally. It sends Talon a visit ID, block ID, start time, and rounded duration. It does not send browsing URLs. Titles of the pages in a visit stay on the computer unless the student presses **This was for homework**. Talon then shows them, and sends them with the student's explanation when they press **Send**. No time is counted during a break already on the plan.

Run the extension's timing tests with `bun test extension/test` from the repo root.
