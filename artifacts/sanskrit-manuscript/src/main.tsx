import { createRoot } from "react-dom/client";
import { setBaseUrl } from "@workspace/api-client-react";
import App from "./App";
import "./index.css";

const configuredApiBaseUrl = (() => {
	const trimmed = import.meta.env.VITE_API_BASE_URL?.trim();
	if (trimmed) return trimmed;

	// Use same-origin /api paths. In dev, Vite proxies /api to the API server.
	return null;
})();

setBaseUrl(configuredApiBaseUrl ?? null);

createRoot(document.getElementById("root")!).render(<App />);
