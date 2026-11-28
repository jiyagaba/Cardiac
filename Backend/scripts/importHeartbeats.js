const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const csvPath = path.resolve(
    __dirname,
    "../../AI_Service/datasets/Heartbeats/combined.csv"
);
const collectionName = "heartbeats";
const validLabels = new Set(["normal", "murmur", "extrahls", "extrastole"]);

// Parse one CSV row, including quoted fields and escaped quotes.
function parseCsvLine(line) {
    const fields = [];
    let field = "";
    let inQuotes = false;

    for (let index = 0; index < line.length; index += 1) {
        const char = line[index];

        if (char === '"' && inQuotes && line[index + 1] === '"') {
            field += '"';
            index += 1;
        } else if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === "," && !inQuotes) {
            fields.push(field.trim());
            field = "";
        } else {
            field += char;
        }
    }

    fields.push(field.trim());
    return fields;
}

function readRows() {
    if (!fs.existsSync(csvPath)) {
        throw new Error(`Dataset file not found: ${csvPath}`);
    }

    const lines = fs.readFileSync(csvPath, "utf8")
        .replace(/^\uFEFF/, "")
        .split(/\r?\n/)
        .filter((line) => line.trim() !== "");

    if (lines.length < 2) throw new Error("CSV has no data rows.");

    const headers = parseCsvLine(lines[0]).map((header) => header.toLowerCase());
    const required = ["fname", "label", "sublabel"];
    if (required.some((header) => !headers.includes(header))) {
        throw new Error(`CSV must contain these columns: ${required.join(", ")}`);
    }

    const indexes = Object.fromEntries(required.map((header) => [header, headers.indexOf(header)]));
    const operations = [];
    const invalidRows = [];

    for (let index = 1; index < lines.length; index += 1) {
        const fields = parseCsvLine(lines[index]);
        const fname = fields[indexes.fname];
        const label = fields[indexes.label]?.toLowerCase();
        const sublabel = Number(fields[indexes.sublabel]);

        if (!fname || !validLabels.has(label) || ![0, 1].includes(sublabel)) {
            invalidRows.push(index + 1);
            continue;
        }

        const record = { fname, label, sublabel };
        operations.push({
            updateOne: {
                filter: { fname },
                update: { $set: record },
                upsert: true
            }
        });
    }

    if (invalidRows.length) {
        throw new Error(`Invalid data in CSV row(s): ${invalidRows.slice(0, 10).join(", ")}${invalidRows.length > 10 ? "…" : ""}`);
    }

    return operations;
}

async function importHeartbeats() {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is missing from Backend/.env");
    }

    const operations = readRows();
    await mongoose.connect(process.env.MONGO_URI);

    const collection = mongoose.connection.db.collection(collectionName);
    await collection.createIndex({ fname: 1 }, { unique: true });

    let inserted = 0;
    let updated = 0;

    for (let start = 0; start < operations.length; start += 500) {
        const result = await collection.bulkWrite(operations.slice(start, start + 500), {
            ordered: false
        });
        inserted += result.upsertedCount;
        updated += result.modifiedCount;
    }

    console.log(`Imported ${operations.length} rows into ${collectionName}.`);
    console.log(`Inserted: ${inserted}; updated: ${updated}; unchanged: ${operations.length - inserted - updated}.`);
}

importHeartbeats()
    .catch((error) => {
        console.error("Heartbeat dataset import failed:", error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
