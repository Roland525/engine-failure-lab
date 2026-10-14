import "@fontsource/ibm-plex-mono/cyrillic-400.css";
import "@fontsource/ibm-plex-mono/cyrillic-500.css";
import "@fontsource/ibm-plex-mono/cyrillic-600.css";
import "@fontsource/barlow/latin-400.css";
import "@fontsource/barlow/latin-500.css";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/barlow-condensed/latin-500.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import "./comfort.css";
import "./cockpit.css";
import "./gear-lever.css";
import "./aux-instruments.css";
import { Lab } from "./game/lab";
try {
  new Lab();
} catch (error) {
  console.error(error);
  const app = document.getElementById("app")!;
  const notice = document.createElement("div");
  notice.className = "modal-overlay";
  const text = document.createElement("div");
  text.className = "modal";
  text.textContent =
    "The 3D workshop could not initialize. Enable WebGL / hardware acceleration and reload. " +
    (error instanceof Error ? error.message : "");
  notice.append(text);
  app.append(notice);
}
import "./laboratory.css";
import "./assembly-refinement.css";
import "./compact-cockpit.css";
