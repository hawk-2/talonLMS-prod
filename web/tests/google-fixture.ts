import { googleReader } from "../src/ui/school/google.ts";

const status = document.querySelector("[role=status]")!;
document.querySelector("button")!.addEventListener("click", () => {
  status.textContent = "Waiting";
  googleReader.link().then(
    async () => {
      const school = await googleReader.read();
      status.textContent = `Linked: ${school.assignments.map((a) => `${a.id} ${a.title}`)}`;
    },
    (error: Error) => (status.textContent = error.message),
  );
});
status.textContent = (await googleReader.ready()) ? "Ready" : "Not set up";
