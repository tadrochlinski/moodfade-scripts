require("dotenv").config();
const admin = require("firebase-admin");
const fs = require("fs");
const path = require("path");

const serviceAccount = require("./serviceAccount.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

async function exportTracks() {
  try {
    const outputDir = path.join(__dirname, "json");

    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir);
    }

    console.log("⏳ Pobieram dokumenty z kolekcji 'tracks'...");

    const snapshot = await db.collection("tracks").get();

    const data = {};
    snapshot.forEach((doc) => {
      data[doc.id] = doc.data();
    });

    const filePath = path.join(outputDir, "trackscheck.json");

    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));

    console.log(
      `✅ Eksport zakończony! Zapisano plik: json/tracks.json (liczba dokumentów: ${snapshot.size})`
    );

  } catch (error) {
    console.error("❌ Wystąpił błąd podczas eksportu:", error);
  }
}

exportTracks();
