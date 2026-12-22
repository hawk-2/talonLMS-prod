// Phones only show notifications that come from a service worker. This one does nothing else.
self.addEventListener("push", (event) => {
  let text = "";
  try {
    text = event.data.json().text;
  } catch {
    /* Phones want something shown for every alert. */
  }
  event.waitUntil(
    self.registration.showNotification("Talon", {
      body: text || "Your next block is ready.",
      icon: "/icons/icon-192.png",
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((pages) => (pages[0] ? pages[0].focus() : self.clients.openWindow("/"))),
  );
});
