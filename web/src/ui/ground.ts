const KEY = "talon-ground";

/** Remembers this page's colors for /boot.js. Night pages already match the dark start. */
export function keepGround(app: HTMLElement | null, band: HTMLElement | null) {
  if (!app || !band) return;
  try {
    if (app.dataset.theme === "night") return localStorage.removeItem(KEY);
    const sky = band.querySelector<HTMLElement>(".sky")?.style.background;
    const plain = getComputedStyle(band).backgroundColor;
    const top = sky || `linear-gradient(${plain}, ${plain})`;
    const css = `${top} 0 0 / 100% ${app.dataset.card ? innerHeight : band.offsetHeight}px no-repeat, ${getComputedStyle(app).backgroundColor}`;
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
