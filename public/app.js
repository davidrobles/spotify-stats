const rangeEl = document.querySelector("#range");
const limitEl = document.querySelector("#limit");
const thisYearEl = document.querySelector("#thisYear");
const loadBtn = document.querySelector("#loadBtn");
const refreshRawBtn = document.querySelector("#refreshRawBtn");
const statusEl = document.querySelector("#status");
const apiCallsEl = document.querySelector("#apiCalls");
const artistsTitleEl = document.querySelector("#artistsTitle");
const tracksTitleEl = document.querySelector("#tracksTitle");
const artistsListEl = document.querySelector("#artistsList");
const tracksListEl = document.querySelector("#tracksList");
const recentListEl = document.querySelector("#recentList");
const rawJsonEl = document.querySelector("#rawJson");

function setStatus(message, type = "info") {
  statusEl.className = `status ${type}`;
  statusEl.textContent = message;
}

function clearLists() {
  artistsListEl.innerHTML = "";
  tracksListEl.innerHTML = "";
  recentListEl.innerHTML = "";
}

function listItem(content) {
  const li = document.createElement("li");
  li.innerHTML = content;
  return li;
}

function buildQuery() {
  const params = new URLSearchParams();
  if (thisYearEl.checked) {
    params.set("thisYear", "1");
  } else {
    params.set("range", rangeEl.value);
  }
  params.set("limit", String(limitEl.value || "10"));
  return params.toString();
}

function renderApiCalls(apiCalls) {
  apiCallsEl.innerHTML = "<h2>API Calls</h2>";
  const wrapper = document.createElement("div");
  wrapper.className = "call-wrap";
  apiCalls.forEach((call) => {
    const card = document.createElement("div");
    card.className = "call";
    const params = JSON.stringify(call.params);
    card.innerHTML = `
      <div><strong>${call.method}</strong> ${call.path}</div>
      <div>params: <code>${params}</code></div>
      <div>status: <strong>${call.status}</strong></div>
    `;
    wrapper.appendChild(card);
  });
  apiCallsEl.appendChild(wrapper);
  apiCallsEl.classList.remove("hidden");
}

function renderStats(payload) {
  const { thisYear, stats } = payload;
  const label = stats.label;
  artistsTitleEl.textContent = `Top Artists (${label})`;
  tracksTitleEl.textContent = `Top Tracks (${label})`;

  clearLists();
  stats.topArtists.forEach((artist) => {
    const trackLabel = artist.track_count === 1 ? "top track" : "top tracks";
    artistsListEl.appendChild(
      listItem(
        `<span class="primary">${artist.name}</span> <span class="meta">(${artist.track_count} ${trackLabel})</span>`
      )
    );
  });

  stats.topTracks.forEach((track) => {
    tracksListEl.appendChild(
      listItem(
        `<span class="primary">${track.name}</span> <span class="meta">by ${track.artists.join(", ")} (${track.duration_minutes} min)</span>`
      )
    );
  });

  stats.recentlyPlayed.forEach((item) => {
    const playedAt = new Date(item.played_at).toLocaleString();
    recentListEl.appendChild(
      listItem(
        `<span class="primary">${item.track}</span> <span class="meta">by ${item.artists.join(", ")} (played ${playedAt})</span>`
      )
    );
  });

  renderApiCalls(stats.apiCalls);

  const yearNote = thisYear ? " Using long term as closest available year-like range." : "";
  setStatus(`Loaded stats.${yearNote} Raw output saved to ${stats.outputPath}`, "ok");
  rawJsonEl.textContent = JSON.stringify(stats.rawPayload, null, 2);
}

async function loadStats() {
  setStatus("Loading Spotify stats...", "loading");
  loadBtn.disabled = true;
  try {
    const query = buildQuery();
    const res = await fetch(`/api/stats?${query}`);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to fetch stats.");
    }
    renderStats(data);
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    loadBtn.disabled = false;
  }
}

async function refreshRaw() {
  try {
    const res = await fetch("/api/raw");
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Unable to load raw output.");
    }
    rawJsonEl.textContent = JSON.stringify(data, null, 2);
  } catch (error) {
    setStatus(error.message, "error");
  }
}

loadBtn.addEventListener("click", loadStats);
refreshRawBtn.addEventListener("click", refreshRaw);
thisYearEl.addEventListener("change", () => {
  rangeEl.disabled = thisYearEl.checked;
});

loadStats();
