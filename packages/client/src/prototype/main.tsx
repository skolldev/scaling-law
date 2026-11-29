import { createRoot } from "react-dom/client";
import { Prototype } from "./Prototype.js";
import "../ui/ui.css";
import "./prototype.css";

createRoot(document.getElementById("root") as HTMLElement).render(<Prototype />);
