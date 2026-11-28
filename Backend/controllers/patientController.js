
const Patient = require("../models/Patient");
const crypto = require("crypto");

// CREATE PATIENT
const createPatient = async (req, res) => {
    try {
        const { age, gender, bloodPressure, cholesterol, glucose } = req.body;

        // Validate required fields
        if (!age || !gender) {
            return res.status(400).json({
                success: false,
                message: "Age and gender are required."
            });
        }

        if (Number(age) < 1 || Number(age) > 120) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid age."
            });
        }

        // Generate unique patient ID
        const patientId = "PAT-" + crypto.randomUUID()
            .split("-")[0]
            .toUpperCase();

        const patient = await Patient.create({
            patientId,
            age: Number(age),
            gender,
            bloodPressure: bloodPressure || null,
            cholesterol: cholesterol ?? null,
            glucose: glucose ?? null,
            createdBy: req.user._id
        });

        return res.status(201).json({
            success: true,
            message: "Patient assessment saved successfully.",
            patient
        });

    } catch (error) {
        console.error("Create Patient Error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to save patient assessment."
        });
    }
};


// GET PATIENTS
const getPatients = async (req, res) => {
    try {
        // Admin can view all patients.
        // Other roles can view records they created.
        const filter = req.user.role === "Admin"
            ? {}
            : { createdBy: req.user._id };

        const patients = await Patient.find(filter)
            .sort({ createdAt: -1 })
            .populate("createdBy", "fullName email");

        return res.status(200).json({
            success: true,
            count: patients.length,
            patients
        });

    } catch (error) {
        console.error("Get Patients Error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch patient records."
        });
    }
};


module.exports = {
    createPatient,
    getPatients
};
