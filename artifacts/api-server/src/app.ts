import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Serve static frontend files
const frontendDistPath = path.resolve(__dirname, "../../../artifacts/sanskrit-manuscript/dist/public");
app.use(express.static(frontendDistPath));

// API routes
app.use("/api", router);

// SPA fallback: serve index.html for all non-API routes
app.use((_req, res) => {
  const indexPath = path.join(frontendDistPath, "index.html");
  res.sendFile(indexPath);
});

export default app;
