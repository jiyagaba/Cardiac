
const express = require("express");
const multer = require("multer");
const router = express.Router();

const {
    getPredictions,
    runPrediction
} = require("../controllers/predictionController");

const { protect, authorizeRoles } = require("../middleware/authMiddleware");

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 40 * 1024 * 1024, files: 2 }
});

// Get prediction history
router.get("/", protect, authorizeRoles("Admin", "Clinician", "Viewer"), getPredictions);
router.post(
    "/run",
    protect,
    authorizeRoles("Admin", "Clinician"),
    upload.fields([
        { name: "ecgFile", maxCount: 1 },
        { name: "audioFile", maxCount: 1 }
    ]),
    runPrediction
);

module.exports = router;
