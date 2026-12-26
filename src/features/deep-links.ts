// Links that open somewhere: ?view=desk, ?view=prairie, ?tour=1 and ?theme=amber, alone or together.
// index.html loads this ahead of main.ts, so the theme is in place before the first paint and the
// rest arrives as the terminal's own `#command` link. Without a query it does nothing. (?view=prairie
// is carried on from the desk by desk.ts.)
import { bus } from "../bus";
import { isTheme, store } from "../themes";

const query = new URLSearchParams(location.search);
const theme = query.get("theme")?.toLowerCase();
if (theme && isTheme(theme)) store.set("cjsh.theme", theme);

const command = query.get("tour") === "1" ? "tour" : /^(desk|prairie)$/.test(query.get("view") ?? "") ? "exit" : null;
if (command && !location.hash) {
  const link = location.href;
  history.replaceState(history.state, "", `#${command}`);
  // The desk is being built, so the command has been read: back to the link as it was shared.
  const off = bus.on("desk:mode", () => {
    off();
    if (location.hash === `#${command}`) history.replaceState(history.state, "", link);
  });
  // A direct link skips the typed introduction, the way a tap on it does.
  document.addEventListener("DOMContentLoaded", () => window.dispatchEvent(new Event("pointerdown")), { once: true });
}
