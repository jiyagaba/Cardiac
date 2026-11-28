const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");
const mongoose = require("mongoose");
const { GridFSBucket } = require("mongodb");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const datasetRoot = path.resolve(
    __dirname,
    "../../AI_Service/datasets/Heartbeats"
);
const datasetParent = path.dirname(datasetRoot);
const bucketName = "heartbeat_dataset";

async function listFiles(directory) {
    const entries = await fs.promises.readdir(directory, { withFileTypes: true });
    const nested = await Promise.all(entries.map(async (entry) => {
        const fullPath = path.join(directory, entry.name);
        return entry.isDirectory() ? listFiles(fullPath) : [fullPath];
    }));
    return nested.flat();
}

async function hashFile(filePath) {
    const hash = crypto.createHash("sha256");
    for await (const chunk of fs.createReadStream(filePath)) hash.update(chunk);
    return hash.digest("hex");
}

async function uploadFile(bucket, filePath) {
    const relativePath = path.relative(datasetParent, filePath).split(path.sep).join("/");
    const sha256 = await hashFile(filePath);
    const previous = await bucket.find({ filename: relativePath })
        .sort({ uploadDate: -1 })
        .toArray();

    if (previous.length && previous[0].metadata?.sha256 === sha256) {
        // Keep one copy if an earlier interrupted/manual run left duplicates.
        await Promise.all(previous.slice(1).map((file) => bucket.delete(file._id)));
        return { status: "unchanged", bytes: 0 };
    }

    const upload = bucket.openUploadStream(relativePath, {
        metadata: {
            dataset: "Heartbeats",
            relativePath,
            sha256,
            originalSize: (await fs.promises.stat(filePath)).size
        }
    });

    await pipeline(fs.createReadStream(filePath), upload);
    await Promise.all(previous.map((file) => bucket.delete(file._id)));

    return {
        status: previous.length ? "replaced" : "uploaded",
        bytes: (await fs.promises.stat(filePath)).size
    };
}

async function main() {
    if (!process.env.MONGO_URI) throw new Error("MONGO_URI is missing from Backend/.env");
    if (!fs.existsSync(datasetRoot)) throw new Error(`Dataset folder not found: ${datasetRoot}`);

    const filePaths = await listFiles(datasetRoot);
    if (!filePaths.length) throw new Error("The Heartbeats folder contains no files.");

    await mongoose.connect(process.env.MONGO_URI);
    const bucket = new GridFSBucket(mongoose.connection.db, { bucketName });

    let uploaded = 0;
    let replaced = 0;
    let unchanged = 0;
    let uploadedBytes = 0;

    for (let index = 0; index < filePaths.length; index += 1) {
        const result = await uploadFile(bucket, filePaths[index]);
        if (result.status === "uploaded") uploaded += 1;
        if (result.status === "replaced") replaced += 1;
        if (result.status === "unchanged") unchanged += 1;
        uploadedBytes += result.bytes;

        const completed = index + 1;
        if (completed % 50 === 0 || completed === filePaths.length) {
            console.log(`Processed ${completed}/${filePaths.length} files...`);
        }
    }

    console.log(`Dataset folder: ${path.basename(datasetRoot)}`);
    console.log(`GridFS bucket: ${bucketName} (collections: ${bucketName}.files and ${bucketName}.chunks)`);
    console.log(`Uploaded: ${uploaded}; replaced: ${replaced}; already current: ${unchanged}.`);
    console.log(`Bytes uploaded this run: ${uploadedBytes}.`);
}

main()
    .catch((error) => {
        console.error("Heartbeats folder upload failed:", error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
