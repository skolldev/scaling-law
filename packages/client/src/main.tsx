import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import "./ui/ui.css";
import "./game.css";

createRoot(document.getElementById("root") as HTMLElement).render(<App />);
