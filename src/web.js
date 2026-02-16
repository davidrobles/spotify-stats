import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchSpotifyStats } from "./spotify.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const publicDir = path.join(projectRoot, "public");
const rawFilePath = path.join(projectRoot, "spotify-api-output.json");
const port = Number(process.env.PORT || 3000);

const staticFiles = new Map([
  ["/", "index.html"],
  ["/app.js", "app.js"],
  ["/styles.css", "styles.css"]
]);

function sendJson(res, statusCode, body) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function parseRangeAndLimit(urlObj) {
  const thisYear = urlObj.searchParams.get("thisYear") === "1";
  const timeRange = thisYear ? "long_term" : urlObj.searchParams.get("range") || "medium_term";
  const limit = Number(urlObj.searchParams.get("limit") || 10);
  return { thisYear, timeRange, limit };
}

async function handleApiStats(req, res) {
  try {
    const urlObj = new URL(req.url, `http://${req.headers.host}`);
    const { thisYear, timeRange, limit } = parseRangeAndLimit(urlObj);
    const stats = await fetchSpotifyStats({ timeRange, limit, saveRaw: true });
    sendJson(res, 200, { thisYear, stats });
  } catch (error) {
    sendJson(res, 500, { error: error.message });
  }
}

async function handleApiRaw(_req, res) {
  try {
    const content = await fs.readFile(rawFilePath, "utf8");
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(content);
  } catch {
    sendJson(res, 404, { error: "Raw output file not found. Load stats first." });
  }
}

async function handleStatic(req, res) {
  const filename = staticFiles.get(req.url);
  if (!filename) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }

  const filePath = path.join(publicDir, filename);
  const ext = path.extname(filename);
  const contentType =
    ext === ".js"
      ? "text/javascript; charset=utf-8"
      : ext === ".css"
        ? "text/css; charset=utf-8"
        : "text/html; charset=utf-8";

  try {
    const content = await fs.readFile(filePath);
    res.writeHead(200, { "Content-Type": contentType });
    res.end(content);
  } catch {
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Failed to load static file.");
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method !== "GET") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method not allowed");
    return;
  }

  if (req.url.startsWith("/api/stats")) {
    await handleApiStats(req, res);
    return;
  }
  if (req.url === "/api/raw") {
    await handleApiRaw(req, res);
    return;
  }

  await handleStatic(req, res);
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Spotify Stats Web UI running at http://127.0.0.1:${port}`);
});
