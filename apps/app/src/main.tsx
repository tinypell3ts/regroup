import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Start } from "./components/Start";
import "./index.css";
import { markPlatform } from "./lib/platform";
import { restoreZoom } from "./lib/zoom";

markPlatform();
restoreZoom();

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element");

createRoot(root).render(
  <StrictMode>
    <Start />
  </StrictMode>,
);
