// Phones only show notifications that come from a service worker. This one does nothing else.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((pages) => (pages[0] ? pages[0].focus() : self.clients.openWindow("/"))),
  );
});
