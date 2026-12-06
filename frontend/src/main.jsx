import { createRoot } from "react-dom/client";
import App from "./ui/App.jsx";
import "./ui/estilos.css";

// Sin StrictMode: montaría Phaser dos veces en desarrollo.
createRoot(document.getElementById("root")).render(<App />);
