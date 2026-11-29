import {createRoot} from "react-dom/client";
import "@fontsource-variable/geist";
import "@fontsource-variable/noto-sans-tc";
import "../styles/base.css";
import {App} from "./App.jsx";

createRoot(document.getElementById("root")).render(<App/>);
