import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import OpenAI from "openai";

dotenv.config();

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

if (!process.env.OPENAI_API_KEY) {
  console.error("❌ Brak OPENAI_API_KEY w .env");
  process.exit(1);
}

const moodOptions = [
  "Positive & Uplifting",
  "Romantic & Sensual",
  "Energetic & Intense",
  "Calm & Reflective",
  "Melancholic & Dark",
  "Unconventional & Playful",
];


const LOG_DIR = "./logs";
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

const logFileName = `classification-log-${new Date()
  .toISOString()
  .replace(/[:.]/g, "-")}.log`;
const logFilePath = path.join(LOG_DIR, logFileName);

const logStream = fs.createWriteStream(logFilePath, { flags: "a" });

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}\n`;
  process.stdout.write(line);
  logStream.write(line);
}

function logError(message, error) {
  const errMsg =
    error && error.stack
      ? `${message} | ${error.stack}`
      : `${message} | ${error}`;
  const line = `[${new Date().toISOString()}] ❌ ${errMsg}\n`;
  process.stderr.write(line);
  logStream.write(line);
}

function sleep(ms) {
  return new Promise((res) => setTimeout(res, ms));
}

function generateId() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let id = "z";
  for (let i = 0; i < 19; i++) {
    id += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return id;
}

async function classifySong(song, attempt = 1) {
  const maxAttempts = 3;

  const prompt = `
Podaj gatunek (genre) i mood_category dla tego utworu.
Mood wybierz TYLKO z listy: ${moodOptions.join(", ")}.
Zwróć poprawny JSON.

Tytuł: ${song.title}
Autor: ${song.author}
`;

  log(
    `➡️ [classifySong] Próba ${attempt}/${maxAttempts} | "${song.title}" – "${song.author}"`
  );
  log(`[classifySong] Prompt:\n${prompt}`);

  try {
    const response = await client.chat.completions.create({
      model: "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: prompt }],
    });

    log(
      `[classifySong] Surowa odpowiedź OpenAI:\n${JSON.stringify(
        response,
        null,
        2
      )}`
    );

    if (response.usage) {
      log(
        `[classifySong] usage | prompt_tokens=${response.usage.prompt_tokens}, completion_tokens=${response.usage.completion_tokens}, total_tokens=${response.usage.total_tokens}`
      );
    }

    const content = response.choices?.[0]?.message?.content;
    log(`[classifySong] Otrzymany content:\n${content}`);

    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch (parseErr) {
      logError(
        `[classifySong] Błąd JSON.parse dla utworu "${song.title}"`,
        parseErr
      );
      throw parseErr;
    }

    if (!parsed.genre || !parsed.mood_category) {
      log(
        `[classifySong] OSTRZEŻENIE: brak genre lub mood_category w odpowiedzi dla "${song.title}". Parsed: ${JSON.stringify(
          parsed
        )}`
      );
    }

    return parsed;
  } catch (err) {
    logError(
      `[classifySong] Błąd podczas klasyfikacji utworu "${song.title}" – próba ${attempt}`,
      err
    );

    if (attempt < maxAttempts) {
      const delay = 1000 * attempt;
      log(
        `[classifySong] Retry za ${delay} ms dla "${song.title}" (próba ${
          attempt + 1
        }/${maxAttempts})`
      );
      await sleep(delay);
      return classifySong(song, attempt + 1);
    }

    log(
      `[classifySong] ❌ Ostateczna porażka po ${maxAttempts} próbach dla "${song.title}"`
    );
    throw err;
  }
}

async function main() {
  const startTime = Date.now();
  log("==================================================");
  log("🚀 START skryptu classifyAndMergeTracks");
  log(`Log file: ${logFilePath}`);
  log("==================================================");

  log("📂 Wczytywanie pliku ./json/newTracks.json");
  const newTracks = JSON.parse(fs.readFileSync("./json/newTracks.json", "utf8"));
  log("📂 Wczytywanie pliku ./json/tracks.json");
  const tracks = JSON.parse(fs.readFileSync("./json/tracks.json", "utf8"));

  const newKeys = Object.keys(newTracks);
  const total = newKeys.length;

  log(`ℹ️ Liczba nowych utworów do przetworzenia: ${total}`);
  log(
    `ℹ️ Obecna liczba wpisów w tracks.json: ${Object.keys(tracks).length}`
  );

  let index = 1;
  const SAVE_EVERY = 50; 
  for (const key of newKeys) {
    const loopStart = Date.now();
    const song = newTracks[key];

    log(
      `\n--------------------------------------------------\n[${index}/${total}] Start przetwarzania klucza="${key}" | "${song.title}" – "${song.author}"`
    );

    const id = generateId();
    log(`[${index}/${total}] Wygenerowane ID: ${id}`);

    try {
      const result = await classifySong(song);

      tracks[id] = {
        title: song.title,
        mood_category: result.mood_category,
        author: song.author,
        genre: result.genre,
      };

      log(
        `[${index}/${total}] ✅ Zapisano wynik | mood: "${result.mood_category}", genre: "${result.genre}"`
      );
    } catch (err) {
      logError(
        `[${index}/${total}] ❌ Nie udało się przetworzyć utworu "${song.title}" – pomijam`,
        err
      );
    }

    const loopEnd = Date.now();
    const elapsedForTrack = (loopEnd - loopStart) / 1000;
    const totalElapsed = (loopEnd - startTime) / 1000;
    const avgPerTrack = totalElapsed / index;
    const remaining = total - index;
    const etaSeconds = remaining * avgPerTrack;

    log(
      `[${index}/${total}] Czas dla tego utworu: ${elapsedForTrack.toFixed(
        2
      )}s | Średnio na utwór: ${avgPerTrack.toFixed(
        2
      )}s | Szacowany czas do końca: ~${etaSeconds.toFixed(1)}s (~${(
        etaSeconds / 60
      ).toFixed(1)} min)`
    );

    if (index % SAVE_EVERY === 0) {
      log(
        `💾 Auto-save: zapisuję częściowo zaktualizowany ./json/tracks.json (po ${index} utworach)`
      );
      fs.writeFileSync(
        "./json/tracks.json",
        JSON.stringify(tracks, null, 2),
        "utf8"
      );
    }

    index++;

    await sleep(250);
  }

  log("💾 Finalny zapis ./json/tracks.json");
  fs.writeFileSync(
    "./json/tracks.json",
    JSON.stringify(tracks, null, 2),
    "utf8"
  );

  const endTime = Date.now();
  const totalSeconds = (endTime - startTime) / 1000;
  log("==================================================");
  log(
    `✨ GOTOWE! Wszystkie utwory przetworzone. Łączny czas: ${totalSeconds.toFixed(
      2
    )}s (~${(totalSeconds / 60).toFixed(1)} min)`
  );
  log(
    `📄 Ostateczna liczba wpisów w tracks.json: ${Object.keys(tracks).length}`
  );
  log("==================================================");

  logStream.end();
}

main().catch((err) => {
  logError("❌ Błąd krytyczny w main()", err);
  logStream.end();
  process.exit(1);
});
