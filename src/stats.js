import { fetchSpotifyStats } from "./spotify.js";

const VALID_RANGES = new Set(["short_term", "medium_term", "long_term"]);
const USE_COLOR = Boolean(process.stdout.isTTY && process.env.NO_COLOR !== "1");
const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
  magenta: "\x1b[35m"
};

function style(text, ...codes) {
  if (!USE_COLOR) return text;
  return `${codes.join("")}${text}${ANSI.reset}`;
}

function parseArgs(argv) {
  let timeRange = "medium_term";
  let limit = 10;
  let thisYearMode = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === "--this-year") {
      thisYearMode = true;
      timeRange = "long_term";
      continue;
    }

    if (arg === "--range") {
      const next = argv[i + 1];
      if (!next || !VALID_RANGES.has(next)) {
        throw new Error("Invalid --range value. Use: short_term, medium_term, or long_term.");
      }
      timeRange = next;
      i += 1;
      continue;
    }

    if (arg === "--limit") {
      const next = Number(argv[i + 1]);
      if (!Number.isInteger(next) || next < 1 || next > 50) {
        throw new Error("Invalid --limit value. Use an integer from 1 to 50.");
      }
      limit = next;
      i += 1;
    }
  }

  return { timeRange, limit, thisYearMode };
}

function printSection(title, color, items) {
  const heading = style(title, ANSI.bold, color);
  console.log(heading);
  console.log(style("-".repeat(title.length), ANSI.dim));
  items.forEach((line) => console.log(line));
}

function formatArtist(artist) {
  const rank = style(`${String(artist.rank).padStart(2, " ")}.`, ANSI.yellow, ANSI.bold);
  const name = style(artist.name, ANSI.bold);
  const trackLabel = artist.track_count === 1 ? "top track" : "top tracks";
  const meta = style(`(${artist.track_count} ${trackLabel})`, ANSI.dim);
  return `${rank} ${name} ${meta}`;
}

function formatTrack(track) {
  const rank = style(`${String(track.rank).padStart(2, " ")}.`, ANSI.yellow, ANSI.bold);
  const title = style(track.name, ANSI.bold);
  const by = style("by", ANSI.dim);
  const meta = style(`(${track.duration_minutes} min)`, ANSI.dim);
  return `${rank} ${title} ${by} ${track.artists.join(", ")} ${meta}`;
}

function formatRecent(item) {
  const rank = style(`${String(item.rank).padStart(2, " ")}.`, ANSI.yellow, ANSI.bold);
  const title = style(item.track, ANSI.bold);
  const by = style("by", ANSI.dim);
  const played = style(`(played ${new Date(item.played_at).toLocaleString()})`, ANSI.dim);
  return `${rank} ${title} ${by} ${item.artists.join(", ")} ${played}`;
}

function logApiRequest(call) {
  const paramText = Object.keys(call.params).length > 0 ? JSON.stringify(call.params) : "{}";
  console.log(style(`[api] ${call.method} ${call.path} params=${paramText}`, ANSI.dim));
}

function logApiResponse(call) {
  const color = call.status >= 400 ? ANSI.red : ANSI.dim;
  console.log(style(`[api] ${call.path} status=${call.status}`, color));
}

async function main() {
  try {
    const { timeRange, limit, thisYearMode } = parseArgs(process.argv.slice(2));
    const stats = await fetchSpotifyStats({
      timeRange,
      limit,
      saveRaw: true,
      onRequest: logApiRequest,
      onResponse: logApiResponse
    });

    console.log("");
    if (thisYearMode) {
      console.log(style("Spotify API note: exact calendar-year tops are not available.", ANSI.magenta));
      console.log(style("Showing closest available range (long_term).", ANSI.dim));
      console.log("");
    }

    printSection(
      `Top Artists (${stats.label})`,
      ANSI.green,
      stats.topArtists.map((artist) => formatArtist(artist))
    );
    console.log("");
    printSection(
      `Top Tracks (${stats.label})`,
      ANSI.cyan,
      stats.topTracks.map((track) => formatTrack(track))
    );
    console.log("");
    printSection(
      "Recently Played",
      ANSI.magenta,
      stats.recentlyPlayed.map((item) => formatRecent(item))
    );
    console.log("");
    console.log(style(`Raw API output saved to ${stats.outputPath}`, ANSI.dim));
    console.log("");
  } catch (error) {
    console.error(style(error.message, ANSI.red, ANSI.bold));
    process.exit(1);
  }
}

main();
