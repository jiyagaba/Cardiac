
const mongoose = require("mongoose");

const predictionSchema = new mongoose.Schema(
    {
        patient: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Patient",
            required: true
        },

        predictedRisk: {
            type: String,
            enum: ["Low", "Medium", "High"],
            required: true
        },

        riskProbability: {
            type: Number,
            min: 0,
            max: 100,
            required: true
        },

        riskLabel: {
            type: String,
            enum: ["Normal", "At-risk"],
            default: "At-risk"
        },

        details: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },

        modelName: {
            type: String,
            default: "Federated Multimodal Model"
        },

        modalitiesUsed: [{
            type: String,
            enum: ["ECG", "Metadata", "Audio"]
        }],

        explanation: {
            type: String,
            default: ""
        },

        generalizedFeedback: {
            type: String,
            default: ""
        },

        feedbackType: {
            type: String,
            default: "generalized-model-output"
        },

        modelVersion: {
            type: String,
            default: "1.0"
        },

        generatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        status: {
            type: String,
            enum: ["Completed", "Failed"],
            default: "Completed"
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("Prediction", predictionSchema);
