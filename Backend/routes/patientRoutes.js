
const express = require("express");

const router = express.Router();

const {
    createPatient,
    getPatients
} = require("../controllers/patientController");

const { protect } = require("../middleware/authMiddleware");

// Save a new patient assessment
router.post("/", protect, createPatient);

// Get patient records
router.get("/", protect, getPatients);

module.exports = router;
