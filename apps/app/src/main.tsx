import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Start } from "./components/Start";
import "./index.css";
import { markPlatform } from "./lib/platform";
import { followSavedTheme } from "./lib/theme";
import { restoreZoom } from "./lib/zoom";
import { markStartup } from "./lib/startup";

// The page's code has loaded and started to run.
markStartup("script");

markPlatform();
restoreZoom();
// The page's colours are back already (public/theme-boot.js); the window around it follows.
followSavedTheme();

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element");

createRoot(root).render(
  <StrictMode>
    <Start />
  </StrictMode>,
);
