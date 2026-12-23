const KEY = "talon-ground";

/** Remembers this page's colors for /boot.js. Pages that are all sky already match the dark start at night. */
export function keepGround(app: HTMLElement | null, band: HTMLElement | null) {
  if (!app || !band) return;
  try {
    const allSky = app.dataset.theme === "night";
    if (allSky && app.dataset.sky !== "day") return localStorage.removeItem(KEY);
    const sky = (allSky ? app : band).querySelector<HTMLElement>(".sky")?.style.background;
    const plain = getComputedStyle(band).backgroundColor;
    const top = sky || `linear-gradient(${plain}, ${plain})`;
    const css = `${top} 0 0 / 100% ${allSky || app.dataset.card ? innerHeight : band.offsetHeight}px no-repeat, ${getComputedStyle(app).backgroundColor}`;
    localStorage.setItem(KEY, JSON.stringify({ css, hawk: !!sky }));
  } catch {
    /* The next load starts dark. */
  }
}
/** Called once Talon has drawn over the remembered colors. */
export function clearGround() {
  delete document.documentElement.dataset.ground;
  document.documentElement.style.background = "";
}
