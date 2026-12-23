// The sign-in page keeps the school's and Google's cookies in this browser, so a later sign-in can
// finish without a password. Signing out has to take them away too.

/** The sign-in proxy's own names for where it keeps them. */
const DATABASE = "__scramjet_controller";
const STORE = "state";

/** Never throws. A browser that blocks storage has nothing kept. */
export function clearSchoolCookies(): Promise<void> {
  return new Promise((done) => {
    try {
      const open = indexedDB.open(DATABASE, 1);
      // The proxy never adds this later, so an empty database would break the next sign-in.
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onerror = () => done();
      open.onsuccess = () => {
        const database = open.result;
        const end = () => {
          database.close();
          done();
        };
        try {
          const change = database.transaction(STORE, "readwrite");
          change.objectStore(STORE).clear();
          change.oncomplete = change.onabort = end;
        } catch {
          end();
        }
      };
    } catch {
      done();
    }
  });
}
