require("dotenv").config();
const fs = require("fs");
const path = require("path");
const fetch = require("node-fetch");

const SLEEP_MS = 3000;
const TOKEN_REFRESH_MS = 30 * 60 * 1000;

let spotifyToken = null;
let lastTokenTime = 0;

const ENGLISH_WORDS = [
  "love", "night", "heart", "fire", "time", "dream", "home", "light",
  "back", "again", "broken", "baby", "life", "alone", "fall", "stay",
  "run", "feel", "you", "me", "us", "way", "good", "bad", "dark"
];

const YEAR_RANGES = [
  "1970-1979",
  "1980-1989",
  "1990-1999",
  "2000-2009",
  "2010-2019",
  "2020-2024",
];

const GENRES = [
  "pop", "rock", "indie", "alternative", "hip-hop", "rap",
  "electronic", "dance", "house", "trance", "metal", "punk",
  "r-n-b", "soul"
];

const PLAYLIST_IDS = [
  "37i9dQZF1DXcBWIGoYBM5M", 
  "37i9dQZF1DX0XUsuxWHRQd",
  "37i9dQZF1DX1ngEVM0lKrb",
  "37i9dQZF1DWWEJlAGA9gs0",
  "37i9dQZF1DXcF6B6QPhFDv",
  "37i9dQZF1DX1rVvRgjX59F",
  "37i9dQZF1DXarRysLJmuju",
  "37i9dQZF1DX2A29LI7xHn1",
  "37i9dQZF1DX4dyzvuaRJ0n", 
  "37i9dQZF1DX4sWSpwq3LiO", 
  "37i9dQZF1DWZeKCadgRdKQ", 
  "37i9dQZF1DX2pSTOxoPbx9", 
  "37i9dQZF1DX6aaLsdw6GFC", 
  "37i9dQZF1DX7qK8ma5wgG1",
];

const POP_MIN = 20;
const POP_MAX = 90;


function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}


async function getSpotifyToken() {
  console.log("🔐 Pobieram nowy token Spotify…");

  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization:
        "Basic " +
        Buffer.from(
          process.env.SPOTIFY_CLIENT_ID +
            ":" +
            process.env.SPOTIFY_CLIENT_SECRET
        ).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });

  if (!res.ok) {
    console.error("❌ Nie udało się pobrać tokenu Spotify:", res.status);
    throw new Error("Spotify token error");
  }

  const data = await res.json();
  spotifyToken = data.access_token;
  lastTokenTime = Date.now();

  console.log("✔ Token odświeżony");
  return spotifyToken;
}

async function ensureFreshToken() {
  const now = Date.now();
  if (!spotifyToken || now - lastTokenTime > TOKEN_REFRESH_MS) {
    await getSpotifyToken();
  }
}


function isStrictAscii(str) {
  return /^[\x20-\x7E]*$/.test(str);
}

function shouldRejectTrack(track) {
  const t = track.title ?? "";
  const a = track.author ?? "";
  return !isStrictAscii(t) || !isStrictAscii(a);
}


function trackKey(track) {
  return `${track.title.toLowerCase()}-${track.author.toLowerCase()}`;
}

function pickRandom(array) {
  if (!array || array.length === 0) return null;
  const idx = Math.floor(Math.random() * array.length);
  return array[idx];
}

function mapSpotifyTrackToEntry(spotifyTrack) {
  return {
    title: spotifyTrack.name,
    author: spotifyTrack.artists.map((a) => a.name).join(", "),
    mood_category: "",
    popularity: spotifyTrack.popularity ?? null,
  };
}


function randomQuery() {
  const letters = "abcdefghijklmnopqrstuvwxyz";
  const roll = Math.random();

  if (roll < 0.4) {
    return letters[Math.floor(Math.random() * letters.length)];
  } else if (roll < 0.7) {
    const a = letters[Math.floor(Math.random() * letters.length)];
    const b = letters[Math.floor(Math.random() * letters.length)];
    return a + b;
  } else if (roll < 0.9) {
    const a = letters[Math.floor(Math.random() * letters.length)];
    const b = letters[Math.floor(Math.random() * letters.length)];
    const c = letters[Math.floor(Math.random() * letters.length)];
    return a + b + c;
  } else {
    return pickRandom(ENGLISH_WORDS);
  }
}

async function methodSearchBasic() {
  await ensureFreshToken();

  const query = randomQuery();
  const offset = Math.floor(Math.random() * 1000);

  const url = `https://api.spotify.com/v1/search?q=${encodeURIComponent(
    query
  )}&type=track&limit=50&offset=${offset}`;

  console.log(`🔎 [M1 SEARCH] query="${query}" offset=${offset}`);

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${spotifyToken}` },
  });

  if (!res.ok) {
    console.log("❌ [M1] Błąd API:", res.status);
    return null;
  }

  const data = await res.json();
  const items = data.tracks?.items || [];
  if (items.length === 0) {
    console.log(`❗ [M1] Pusto dla "${query}"`);
    return null;
  }

  const picked = pickRandom(items);
  return mapSpotifyTrackToEntry(picked);
}


async function methodArtistTopTracks() {
  await ensureFreshToken();

  const query = pickRandom(ENGLISH_WORDS) || "love";
  const url = `https://api.spotify.com/v1/search?q=${encodeURIComponent(
    query
  )}&type=artist&limit=20`;

  console.log(`🧑‍🎤 [M3 ARTIST] query="${query}"`);

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${spotifyToken}` },
  });

  if (!res.ok) {
    console.log("❌ [M3] Błąd API search artist:", res.status);
    return null;
  }

  const data = await res.json();
  const artists = data.artists?.items || [];
  if (!artists.length) {
    console.log("❗ [M3] Brak artystów dla", query);
    return null;
  }

  const artist = pickRandom(artists);
  const artistId = artist.id;

  const topUrl = `https://api.spotify.com/v1/artists/${artistId}/top-tracks?market=US`;

  const topRes = await fetch(topUrl, {
    headers: { Authorization: `Bearer ${spotifyToken}` },
  });

  if (!topRes.ok) {
    console.log("❌ [M3] Błąd API top-tracks:", topRes.status);
    return null;
  }

  const topData = await topRes.json();
  const tracks = topData.tracks || [];
  if (!tracks.length) {
    console.log("❗ [M3] Brak top tracks dla artysty:", artist.name);
    return null;
  }

  console.log(`🧑‍🎤 [M3] Artysta: ${artist.name}`);
  const picked = pickRandom(tracks);
  return mapSpotifyTrackToEntry(picked);
}

async function methodAlbumTrack() {
  await ensureFreshToken();

  const query = pickRandom(ENGLISH_WORDS) || "night";
  const offset = Math.floor(Math.random() * 200);

  const url = `https://api.spotify.com/v1/search?q=${encodeURIComponent(
    query
  )}&type=album&limit=20&offset=${offset}`;

  console.log(`💿 [M4 ALBUM] query="${query}" offset=${offset}`);

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${spotifyToken}` },
  });

  if (!res.ok) {
    console.log("❌ [M4] Błąd API search album:", res.status);
    return null;
  }

  const data = await res.json();
  const albums = data.albums?.items || [];
  if (!albums.length) {
    console.log("❗ [M4] Brak albumów dla:", query);
    return null;
  }

  const album = pickRandom(albums);
  const albumId = album.id;

  const tracksUrl = `https://api.spotify.com/v1/albums/${albumId}/tracks?limit=50`;
  const tracksRes = await fetch(tracksUrl, {
    headers: { Authorization: `Bearer ${spotifyToken}` },
  });

  if (!tracksRes.ok) {
    console.log("❌ [M4] Błąd API album tracks:", tracksRes.status);
    return null;
  }

  const tracksData = await tracksRes.json();
  const tracks = tracksData.items || [];
  if (!tracks.length) {
    console.log("❗ [M4] Brak tracków na albumie:", album.name);
    return null;
  }

  console.log(`💿 [M4] Album: ${album.name}`);
  const pickedSpotifyTrack = pickRandom(tracks);
  const fullTrackRes = await fetch(
    `https://api.spotify.com/v1/tracks/${pickedSpotifyTrack.id}`,
    {
      headers: { Authorization: `Bearer ${spotifyToken}` },
    }
  );

  if (!fullTrackRes.ok) {
    console.log("❌ [M4] Błąd API track details:", fullTrackRes.status);
    return null;
  }

  const fullTrack = await fullTrackRes.json();
  return mapSpotifyTrackToEntry(fullTrack);
}

async function methodYearRangeSearch() {
  await ensureFreshToken();

  const range = pickRandom(YEAR_RANGES) || "2000-2009";
  const word = pickRandom(ENGLISH_WORDS) || "love";

  const q = `${word} year:${range}`;
  const offset = Math.floor(Math.random() * 500);
  const url = `https://api.spotify.com/v1/search?q=${encodeURIComponent(
    q
  )}&type=track&limit=50&offset=${offset}`;

  console.log(`📅 [M6 YEAR] q="${q}" offset=${offset}`);

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${spotifyToken}` },
  });

  if (!res.ok) {
    console.log("❌ [M6] Błąd API search:", res.status);
    return null;
  }

  const data = await res.json();
  const items = data.tracks?.items || [];
  if (!items.length) {
    console.log("❗ [M6] Pusto dla q:", q);
    return null;
  }

  const picked = pickRandom(items);
  return mapSpotifyTrackToEntry(picked);
}

async function methodPopularityFilteredSearch() {
  await ensureFreshToken();

  const word = pickRandom(ENGLISH_WORDS) || "time";
  const offset = Math.floor(Math.random() * 1000);
  const url = `https://api.spotify.com/v1/search?q=${encodeURIComponent(
    word
  )}&type=track&limit=50&offset=${offset}`;

  console.log(`📈 [M7 POP] word="${word}" offset=${offset}`);

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${spotifyToken}` },
  });

  if (!res.ok) {
    console.log("❌ [M7] Błąd API search:", res.status);
    return null;
  }

  const data = await res.json();
  const items = data.tracks?.items || [];

  const filtered = items.filter((t) => {
    const p = t.popularity ?? 0;
    return p >= POP_MIN && p <= POP_MAX;
  });

  if (!filtered.length) {
    console.log("❗ [M7] Brak tracków w zakresie popularności");
    return null;
  }

  const picked = pickRandom(filtered);
  return mapSpotifyTrackToEntry(picked);
}

const METHODS = [
  { name: "M1_SEARCH_BASIC", fn: methodSearchBasic },
  { name: "M3_ARTIST_TOP", fn: methodArtistTopTracks },
  { name: "M4_ALBUM_TRACK", fn: methodAlbumTrack },
  { name: "M6_YEAR_RANGE", fn: methodYearRangeSearch },
  { name: "M7_POP_FILTER", fn: methodPopularityFilteredSearch },
];

async function fetchRandomTrackTurbo() {
  const method = pickRandom(METHODS);
  if (!method) return null;

  console.log(`\n🚀 Używam metody: ${method.name}`);

  try {
    return await method.fn();
  } catch (err) {
    console.error(`💥 Błąd w metodzie ${method.name}:`, err.message || err);
    return null;
  }
}

function loadJson(filepath) {
  if (!fs.existsSync(filepath)) return {};
  try {
    return JSON.parse(fs.readFileSync(filepath, "utf8"));
  } catch (err) {
    console.error(`❌ Błąd parsowania ${filepath}:`, err.message || err);
    return {};
  }
}

function saveJson(filepath, obj) {
  try {
    fs.writeFileSync(filepath, JSON.stringify(obj, null, 2));
  } catch (err) {
    console.error(`❌ Błąd zapisu ${filepath}:`, err.message || err);
  }
}


async function main() {
  const dir = path.join(__dirname, "json");

  const tracksPath = path.join(dir, "tracks.json");
  const newTracksPath = path.join(dir, "newTracks.json");

  const mainTracks = loadJson(tracksPath);
  const newTracks = loadJson(newTracksPath);

  const existing = new Set();

  for (const t of Object.values(mainTracks)) {
    if (t && t.title && t.author) {
      existing.add(trackKey(t));
    }
  }
  for (const t of Object.values(newTracks)) {
    if (t && t.title && t.author) {
      existing.add(trackKey(t));
    }
  }

  console.log(`📚 Załadowano ${existing.size} istniejących utworów.`);

  if (!spotifyToken) {
    try {
      await getSpotifyToken();
    } catch (err) {
      console.error("💥 Krytyczny błąd pobrania tokenu na starcie:", err.message || err);
      return;
    }
  }

  while (true) {
    try {
      const track = await fetchRandomTrackTurbo();

      if (!track) {
        console.log("⚠️ Nie udało się pobrać utworu, próba za 3s…");
        await sleep(SLEEP_MS);
        continue;
      }

      if (shouldRejectTrack(track)) {
        console.log(
          `🚫 Odrzucono (nie-angielskie / nie-ASCII): ${track.title} — ${track.author}`
        );
        await sleep(SLEEP_MS);
        continue;
      }

      const key = trackKey(track);

      if (existing.has(key)) {
        console.log(`⛔ Duplikat: ${track.title} — ${track.author}`);
      } else {
        console.log(
          `✔ NOWY: ${track.title} — ${track.author} (popularity: ${
            track.popularity ?? "?"
          })`
        );

        newTracks[key] = track;
        saveJson(newTracksPath, newTracks);
        existing.add(key);

        console.log("💾 Zapisano w newTracks.json");
      }
    } catch (err) {
      console.error("💥 Błąd w głównej pętli:", err.message || err);
    }

    console.log(`⏳ Czekam ${SLEEP_MS / 1000}s…`);
    await sleep(SLEEP_MS);
  }
}

main();
