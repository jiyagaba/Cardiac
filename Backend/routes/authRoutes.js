
const express = require("express");

const router = express.Router();

const {
    registerUser,
    verifyOTP,
    resendOTP,
    loginUser,
    getMe
} = require("../controllers/authController");

const { protect } = require("../middleware/authMiddleware");

// Register user and send OTP
router.post("/register", registerUser);

// Verify email OTP
router.post("/verify-otp", verifyOTP);

// Resend OTP
router.post("/resend-otp", resendOTP);

// Login user
router.post("/login", loginUser);

// Get logged-in user (protected)
router.get("/me", protect, getMe);

module.exports = router;
