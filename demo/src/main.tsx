import { createRoot } from "react-dom/client";
import App from "./App";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/outfit";
import "katex/dist/katex.min.css";
import "./index.css";

createRoot(document.getElementById("root")!).render(<App />);
