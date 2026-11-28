
const mongoose = require("mongoose");

const patientSchema = new mongoose.Schema(
    {
        patientId: {
            type: String,
            unique: true,
            required: true
        },

        age: {
            type: Number,
            required: false,
            min: 1,
            max: 120
        },

        gender: {
            type: String,
            enum: ["Male", "Female", "Other"],
            required: false
        },

        bloodPressure: {
            type: String,
            default: null
        },

        cholesterol: {
            type: Number,
            default: null
        },

        glucose: {
            type: Number,
            default: null
        },

        clinicalFeatures: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        status: {
            type: String,
            enum: ["Pending", "Processed", "Failed"],
            default: "Pending"
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("Patient", patientSchema);
