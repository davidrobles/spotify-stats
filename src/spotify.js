import fs from "node:fs/promises";
import path from "node:path";
import { getValidAccessToken } from "./auth.js";

const API_BASE = "https://api.spotify.com/v1";
const VALID_RANGES = new Set(["short_term", "medium_term", "long_term"]);

function validateOptions(timeRange, limit) {
  if (!VALID_RANGES.has(timeRange)) {
    throw new Error("Invalid time range. Use: short_term, medium_term, or long_term.");
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new Error("Invalid limit. Use an integer from 1 to 50.");
  }
}

function artistKey(artist) {
  return artist.id || artist.name;
}

function minutesFromMs(ms) {
  return Number((ms / 60000).toFixed(1));
}

function rangeLabel(timeRange) {
  if (timeRange === "short_term") return "last ~4 weeks";
  if (timeRange === "medium_term") return "last ~6 months";
  return "long term";
}

function buildArtistTrackStats(topTracks) {
  const stats = new Map();
  topTracks.items.forEach((track) => {
    const durationMs = track.duration_ms || 0;
    track.artists.forEach((artist) => {
      const key = artistKey(artist);
      const current = stats.get(key) || { track_count: 0, estimated_duration_ms: 0 };
      current.track_count += 1;
      current.estimated_duration_ms += durationMs;
      stats.set(key, current);
    });
  });
  return stats;
}

async function spotifyGet(pathAndQuery, onRequest, onResponse) {
  const url = new URL(`${API_BASE}${pathAndQuery}`);
  const call = {
    method: "GET",
    path: url.pathname,
    params: Object.fromEntries(url.searchParams.entries()),
    started_at: new Date().toISOString()
  };
  if (onRequest) onRequest(call);

  const accessToken = await getValidAccessToken();
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  call.status = response.status;
  call.completed_at = new Date().toISOString();
  if (onResponse) onResponse(call);

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Spotify API error (${response.status}) on ${pathAndQuery}: ${text}`);
  }

  return { data: await response.json(), call };
}

export async function fetchSpotifyStats({ timeRange = "medium_term", limit = 10, saveRaw = true, onRequest, onResponse } = {}) {
  validateOptions(timeRange, limit);

  const [artistsResult, tracksResult, recentResult] = await Promise.all([
    spotifyGet(`/me/top/artists?time_range=${timeRange}&limit=${limit}`, onRequest, onResponse),
    spotifyGet(`/me/top/tracks?time_range=${timeRange}&limit=${limit}`, onRequest, onResponse),
    spotifyGet(`/me/player/recently-played?limit=${limit}`, onRequest, onResponse)
  ]);

  const topArtistsRaw = artistsResult.data;
  const topTracksRaw = tracksResult.data;
  const recentRaw = recentResult.data;

  const artistTrackStats = buildArtistTrackStats(topTracksRaw);
  const topArtists = topArtistsRaw.items.map((artist, index) => {
    const stats = artistTrackStats.get(artistKey(artist));
    return {
      rank: index + 1,
      name: artist.name,
      track_count: stats?.track_count ?? 0,
      estimated_duration_ms: stats?.estimated_duration_ms ?? 0,
      estimated_minutes: minutesFromMs(stats?.estimated_duration_ms ?? 0)
    };
  });

  const topTracks = topTracksRaw.items.map((track, index) => ({
    rank: index + 1,
    name: track.name,
    artists: track.artists.map((a) => a.name),
    duration_ms: track.duration_ms,
    duration_minutes: minutesFromMs(track.duration_ms || 0)
  }));

  const recentlyPlayed = recentRaw.items.map((item, index) => ({
    rank: index + 1,
    track: item.track?.name || "Unknown",
    artists: (item.track?.artists || []).map((a) => a.name),
    played_at: item.played_at
  }));

  const rawPayload = {
    generated_at: new Date().toISOString(),
    time_range: timeRange,
    limit,
    api_calls: [artistsResult.call, tracksResult.call, recentResult.call],
    top_artists: topArtistsRaw,
    top_tracks: topTracksRaw,
    recently_played: recentRaw
  };

  let outputPath = null;
  if (saveRaw) {
    outputPath = path.resolve(process.cwd(), "spotify-api-output.json");
    await fs.writeFile(outputPath, JSON.stringify(rawPayload, null, 2), "utf8");
  }

  return {
    label: rangeLabel(timeRange),
    timeRange,
    limit,
    apiCalls: rawPayload.api_calls,
    topArtists,
    topTracks,
    recentlyPlayed,
    rawPayload,
    outputPath
  };
}
