// Paints something until Talon draws, so a start never blinks to black. That's the logo when the
// opening's about to play, and the last page's colors otherwise.
try {
  // The same rule as openingDue() in opening.ts: once per launch.
  const opening =
    !matchMedia("(prefers-reduced-motion: reduce)").matches &&
    (new URLSearchParams(location.search).has("opening") ||
      !sessionStorage.getItem("talon-opening"));
  if (opening) {
    document.documentElement.dataset.ground = "";
    document.documentElement.style.background = "#0b1428";
    // One logo, holding still from here until the hawk takes over in opening.ts. It's drawn here because a file
    // would arrive late, and the logo would blink.
    const logo = document.createElement("div");
    logo.id = "talon-logo";
    logo.setAttribute("aria-hidden", "true");
    logo.innerHTML =
      '<svg viewBox="208 133.1 608 757.8" width="100%" height="100%" style="display:block"><path fill="#f2bd6b" d="M525.9 148.8Q532.7 133.1 534.8 134.5L544.2 140.6Q553.5 146.7 563.2 212.8L565.4 227.5Q575.1 293.7 577.2 391.1L579.2 488.5Q579.7 510.2 596.3 503.4L670.9 473.0Q745.6 442.5 772.0 420.2L798.4 397.9Q804.3 392.9 805.5 395.4L810.7 406.3Q816.0 417.3 797.7 455.8L793.7 464.4Q775.4 503.0 697.5 574.8L680.2 590.8Q602.2 662.6 588.8 730.8L585.8 746.0Q572.4 814.2 550.1 848.7L527.8 883.2Q522.8 890.9 516.9 883.8L490.1 852.2Q463.3 820.5 449.9 760.0L446.9 746.6Q433.5 686.1 349.5 602.1L330.8 583.4Q246.8 499.4 229.3 413.7L225.4 394.7Q208.0 309.0 215.3 298.1L222.6 287.1Q224.2 284.7 225.9 285.7L233.7 290.1Q241.4 294.6 329.5 381.5L417.6 468.3Q437.1 487.6 439.8 467.9L452.0 379.0Q464.2 290.1 495.0 219.5Z"/></svg>';
    // An iPhone's launch picture fills the screen, but the page starts under the status bar. The logo
    // goes where the picture has it. For its first frames the page also claims the whole screen's
    // height, so the bar's height comes from the last start, or from the phone's size on the first.
    const installed = () => navigator.standalone && innerHeight > innerWidth;
    const bars = {
      667: 20,
      812: 50,
      844: 47,
      852: 59,
      874: 62,
      896: 48,
      912: 68,
      926: 47,
      932: 59,
      956: 62,
    };
    const bar = Number(localStorage.getItem("talon-bar") ?? bars[screen.height] ?? 0);
    setTimeout(() => {
      try {
        if (installed()) localStorage.setItem("talon-bar", String(screen.height - innerHeight));
      } catch {
        /* Storage is full. The phone's size does. */
      }
    }, 4000);
    const place = () => {
      const tall = installed() ? screen.height : innerHeight;
      const scale = Math.min(1.6, Math.max(1, tall / 844));
      const top = tall * 0.44 - 72.2 * scale - (installed() ? tall - innerHeight || bar : 0);
      const left = innerWidth / 2 - 57.2 * scale;
      logo.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;left:${left}px;top:${top}px;width:${114.6 * scale}px;height:${(114.6 * scale * 757.8) / 608}px`;
    };
    place();
    const follow = () => (logo.isConnected ? place() : removeEventListener("resize", follow));
    addEventListener("resize", follow);
    document.documentElement.append(logo);
    // The hawk itself, early. Talon reads it with a plain fetch, which this has to match.
    preload("/hawk/hawk.mesh", "fetch", "anonymous");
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
