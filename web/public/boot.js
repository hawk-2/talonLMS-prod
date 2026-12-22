// Paints something until Talon draws, so a start never blinks to black. That's the logo when the
// opening's about to play, and the last page's colors otherwise.
try {
  // The same rule as openingDue() in opening.ts: once per launch.
  const opening =
    !matchMedia("(prefers-reduced-motion: reduce)").matches &&
    (new URLSearchParams(location.search).has("opening") ||
      !sessionStorage.getItem("talon-opening"));
  if (opening) {
    // The same place and size as the opening's <img>, so the logo doesn't move when it takes over.
    const start = Math.min(1.6, Math.max(1, innerHeight / 844));
    const width = 114.6 * start;
    const height = (width * 757.8) / 608;
    const left = innerWidth / 2 - 57.2 * start;
    const top = innerHeight * 0.44 - 72.2 * start;
    document.documentElement.dataset.ground = "";
    document.documentElement.style.background = `url("/hawk/logo.svg") ${left}px ${top}px / ${width}px ${height}px no-repeat #0b1428`;
    preload("/hawk/logo.svg", "image");
    // The opening's frames, early. It reads them with a plain fetch, which this has to match.
    const look = localStorage.getItem("talon-hawk");
    const looks = ["redtail", "snow", "slate", "midnight", "golden", "lagoon", "violet", "rose"];
    if (looks.includes(look)) {
      const size = matchMedia("(min-width: 900px)").matches ? "-wide" : "";
      preload(`/hawk/${look}-opening${size}.bin`, "fetch", "anonymous");
    }
  } else {
    const ground = JSON.parse(localStorage.getItem("talon-ground") || "null");
    if (ground) {
      document.documentElement.dataset.ground = "";
      document.documentElement.style.background = ground.css;
    }
  }
} catch {
  /* Private browsing. The page starts dark. */
}

function preload(href, as, crossOrigin) {
  const link = document.createElement("link");
  link.rel = "preload";
  link.as = as;
  if (crossOrigin) link.crossOrigin = crossOrigin;
  link.href = href;
  document.head.append(link);
}
