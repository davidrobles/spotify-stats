import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const tokenFile = path.join(projectRoot, ".spotify-tokens.json");

const CLIENT_ID = process.env.SPOTIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;
const REDIRECT_URI = process.env.SPOTIFY_REDIRECT_URI || "http://127.0.0.1:8888/callback";
const TOKEN_ENDPOINT = "https://accounts.spotify.com/api/token";
const AUTH_ENDPOINT = "https://accounts.spotify.com/authorize";

const SCOPES = ["user-top-read", "user-read-recently-played"];

function requireEnv(name, value) {
  if (!value) {
    throw new Error(`Missing ${name}. Add it to your .env file.`);
  }
}

function toBasicAuth(clientId, clientSecret) {
  return Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
}

async function saveTokens(tokens) {
  await fs.writeFile(tokenFile, JSON.stringify(tokens, null, 2), "utf8");
}

export async function loadTokens() {
  try {
    const raw = await fs.readFile(tokenFile, "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function buildAuthUrl(state) {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: CLIENT_ID,
    scope: SCOPES.join(" "),
    redirect_uri: REDIRECT_URI,
    state
  });

  return `${AUTH_ENDPOINT}?${params.toString()}`;
}

function waitForCode(expectedState) {
  const callbackUrl = new URL(REDIRECT_URI);
  const host = callbackUrl.hostname;
  const port = Number(callbackUrl.port || 80);
  const callbackPath = callbackUrl.pathname;

  return new Promise((resolve, reject) => {
    const timeoutMs = 120000;
    const timeout = setTimeout(() => {
      server.close();
      reject(new Error("Timed out waiting for Spotify callback."));
    }, timeoutMs);

    const server = http.createServer((req, res) => {
      const incoming = new URL(req.url, `${callbackUrl.protocol}//${req.headers.host}`);
      if (incoming.pathname !== callbackPath) {
        res.statusCode = 404;
        res.end("Not found");
        return;
      }

      const code = incoming.searchParams.get("code");
      const state = incoming.searchParams.get("state");
      const error = incoming.searchParams.get("error");

      if (error) {
        res.statusCode = 400;
        res.end(`Auth failed: ${error}`);
        clearTimeout(timeout);
        server.close();
        reject(new Error(`Spotify returned error: ${error}`));
        return;
      }

      if (state !== expectedState) {
        res.statusCode = 400;
        res.end("State mismatch.");
        clearTimeout(timeout);
        server.close();
        reject(new Error("State mismatch during OAuth callback."));
        return;
      }

      res.statusCode = 200;
      res.end("Spotify login complete. You can close this tab.");
      clearTimeout(timeout);
      server.close();
      resolve(code);
    });

    server.listen(port, host, () => {
      const authUrl = buildAuthUrl(expectedState);
      console.log("");
      console.log("Open this URL in your browser and approve access:");
      console.log(authUrl);
      console.log("");
      console.log(`Waiting for callback on ${REDIRECT_URI} ...`);
    });
  });
}

async function exchangeCodeForTokens(code) {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: REDIRECT_URI
  });

  const response = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Basic ${toBasicAuth(CLIENT_ID, CLIENT_SECRET)}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Token exchange failed (${response.status}): ${text}`);
  }

  const data = await response.json();
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + data.expires_in * 1000
  };
}

export async function refreshAccessToken(refreshToken) {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken
  });

  const response = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Basic ${toBasicAuth(CLIENT_ID, CLIENT_SECRET)}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Token refresh failed (${response.status}): ${text}`);
  }

  const data = await response.json();
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token || refreshToken,
    expires_at: Date.now() + data.expires_in * 1000
  };
}

export async function getValidAccessToken() {
  requireEnv("SPOTIFY_CLIENT_ID", CLIENT_ID);
  requireEnv("SPOTIFY_CLIENT_SECRET", CLIENT_SECRET);

  const tokens = await loadTokens();
  if (!tokens) {
    throw new Error("No saved tokens. Run `npm run login` first.");
  }

  if (tokens.expires_at - Date.now() > 60000) {
    return tokens.access_token;
  }

  const refreshed = await refreshAccessToken(tokens.refresh_token);
  await saveTokens(refreshed);
  return refreshed.access_token;
}

export async function runLoginFlow() {
  requireEnv("SPOTIFY_CLIENT_ID", CLIENT_ID);
  requireEnv("SPOTIFY_CLIENT_SECRET", CLIENT_SECRET);

  const state = crypto.randomBytes(16).toString("hex");
  const code = await waitForCode(state);

  if (!code) {
    throw new Error("No code received from Spotify callback.");
  }

  const tokens = await exchangeCodeForTokens(code);
  await saveTokens(tokens);
  return tokens;
}
