const express = require("express");
const router = express.Router();
const { protect, authorizeRoles } = require("../middleware/authMiddleware");
const {
    getTrainingStatus,
    getTrainingMetrics,
    startTraining
} = require("../controllers/trainingController");

router.use(protect);
router.get("/status", getTrainingStatus);
router.get("/metrics", getTrainingMetrics);
router.post("/start", authorizeRoles("Admin"), startTraining);

module.exports = router;
