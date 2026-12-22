// Paints the last page's colors until Talon draws, so a reload never blinks to black.
try {
  const ground = JSON.parse(localStorage.getItem("talon-ground") || "null");
  const opening =
    !matchMedia("(prefers-reduced-motion: reduce)").matches &&
    (new URLSearchParams(location.search).has("opening") ||
      localStorage.getItem("talon-opening") !== new Date().toDateString());
  if (ground && !(ground.hawk && opening)) {
    document.documentElement.dataset.ground = "";
    document.documentElement.style.background = ground.css;
  }
} catch {
  /* Private browsing. The page starts dark. */
}
