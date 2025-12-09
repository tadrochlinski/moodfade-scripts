const fs = require("fs");
const path = require("path");

function loadJSON(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function compare() {
  const tracksPath = path.join(__dirname, "json/tracks.json");
  const tracksCheckPath = path.join(__dirname, "json/trackscheck.json");

  console.log("📂 Wczytywanie plików...");
  const tracks = loadJSON(tracksPath);
  const tracksCheck = loadJSON(tracksCheckPath);

  const trackKeys = Object.keys(tracks);
  const checkKeys = Object.keys(tracksCheck);

  console.log(`\n📊 Liczba rekordów:`);
  console.log(`tracks.json:       ${trackKeys.length}`);
  console.log(`trackscheck.json:  ${checkKeys.length}`);

  const missing = trackKeys.filter((k) => !checkKeys.includes(k));
  const extra = checkKeys.filter((k) => !trackKeys.includes(k));

  const different = [];

  for (const key of trackKeys) {
    if (checkKeys.includes(key)) {
      if (!deepEqual(tracks[key], tracksCheck[key])) {
        different.push({
          id: key,
          original: tracks[key],
          fromFirestore: tracksCheck[key],
        });
      }
    }
  }

  const report = {
    summary: {
      total_tracks_json: trackKeys.length,
      total_trackscheck_json: checkKeys.length,
      missing_in_trackscheck: missing.length,
      extra_in_trackscheck: extra.length,
      different_records: different.length,
    },
    missing,
    extra,
    different,
  };

  fs.writeFileSync(
    path.join(__dirname, "diff-report.json"),
    JSON.stringify(report, null, 2)
  );

  console.log("\n📄 Wynik analizy zapisany do diff-report.json");
  console.log(`➖ Brakuje w trackscheck: ${missing.length}`);
  console.log(`➕ Nadmiar w trackscheck: ${extra.length}`);
  console.log(`🔄 Różnią się treścią: ${different.length}`);
  console.log("\n✨ Gotowe!");
}

compare();
