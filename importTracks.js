const admin = require("firebase-admin");
const fs = require("fs");

const serviceAccount = require("./serviceAccount.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

const filePath = "json/tracks.json";
const rawData = fs.readFileSync(filePath, "utf8");
const tracks = JSON.parse(rawData);

async function importTracks() {
  let batch = db.batch(); 
  const collectionRef = db.collection("tracks");

  let opCount = 0;
  let total = 0;

  for (const [id, data] of Object.entries(tracks)) {
    const docRef = collectionRef.doc(id);
    batch.set(docRef, data);
    opCount++;
    total++;

    if (opCount === 450) {
      await batch.commit();
      console.log(`Zapisano ${total} rekordów...`);

      batch = db.batch();
      opCount = 0;
    }
  }

  if (opCount > 0) {
    await batch.commit();
  }

  console.log(`Import zakończony! Zaimportowano ${total} utworów.`);
}

importTracks().catch((err) => {
  console.error("Błąd importu:", err);
});
