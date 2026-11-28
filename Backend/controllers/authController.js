
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { sendOtpEmail } = require("../services/emailService");

// Generate secure 6-digit OTP
const generateOTP = () => {
    return crypto.randomInt(100000, 1000000).toString();
};

// Hash OTP before saving
const hashOTP = (otp) => {
    return crypto
        .createHash("sha256")
        .update(otp)
        .digest("hex");
};

// REGISTER USER AND SEND OTP
const registerUser = async (req, res) => {
    try {
        const { fullName, email, password, role } = req.body;

        if (!fullName || !email || !password || !role) {
            return res.status(400).json({
                success: false,
                message: "All fields are required."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: "Password must contain at least 8 characters."
            });
        }

        const allowedRoles = ["Admin", "Clinician", "Viewer"];

        if (!allowedRoles.includes(role)) {
            return res.status(400).json({
                success: false,
                message: "Invalid role selected."
            });
        }

        // Check whether email already exists
        let user = await User.findOne({
            email: normalizedEmail
        });

        if (user && user.isEmailVerified) {
            return res.status(409).json({
                success: false,
                message: "This email is already registered."
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);
        const otp = generateOTP();

        if (!user) {
            user = new User({
                fullName,
                email: normalizedEmail,
                password: hashedPassword,
                role
            });
        } else {
            // Update existing unverified registration
            user.fullName = fullName;
            user.password = hashedPassword;
            user.role = role;
        }

        user.otpHash = hashOTP(otp);
        user.otpExpiry = new Date(Date.now() + 5 * 60 * 1000);
        user.otpAttempts = 0;
        user.otpLastSentAt = new Date();

        await user.save();

        try {
            await sendOtpEmail(normalizedEmail, otp);
        } catch (emailError) {
            // Remove OTP if email delivery fails
            user.otpHash = null;
            user.otpExpiry = null;
            user.otpLastSentAt = null;

            await user.save();

            throw emailError;
        }

        return res.status(200).json({
            success: true,
            message: "OTP sent successfully to your email."
        });

    } catch (error) {
        console.error("Registration error:", error.message);

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "Email is already registered."
            });
        }

        return res.status(500).json({
            success: false,
            message: "Unable to register. Please try again."
        });
    }
};


// VERIFY EMAIL OTP
const verifyOTP = async (req, res) => {
    try {
        const { email, otp } = req.body;

        if (!email || !otp) {
            return res.status(400).json({
                success: false,
                message: "Email and OTP are required."
            });
        }

        if (!/^\d{6}$/.test(otp)) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid 6-digit OTP."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const user = await User.findOne({
            email: normalizedEmail
        });

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "Registration not found. Please sign up again."
            });
        }

        if (user.isEmailVerified) {
            return res.status(400).json({
                success: false,
                message: "Email is already verified."
            });
        }

        if (!user.otpHash || !user.otpExpiry) {
            return res.status(400).json({
                success: false,
                message: "No active OTP. Please request a new OTP."
            });
        }

        if (Date.now() > user.otpExpiry.getTime()) {
            user.otpHash = null;
            user.otpExpiry = null;
            user.otpAttempts = 0;

            await user.save();

            return res.status(400).json({
                success: false,
                message: "OTP expired. Please request a new OTP."
            });
        }

        if (user.otpAttempts >= 5) {
            user.otpHash = null;
            user.otpExpiry = null;

            await user.save();

            return res.status(429).json({
                success: false,
                message: "Too many incorrect attempts. Please request a new OTP."
            });
        }

        if (hashOTP(otp) !== user.otpHash) {
            user.otpAttempts += 1;
            await user.save();

            return res.status(400).json({
                success: false,
                message: "Incorrect OTP.",
                attemptsRemaining: 5 - user.otpAttempts
            });
        }

        // Activate verified account
        user.isEmailVerified = true;
        user.otpHash = null;
        user.otpExpiry = null;
        user.otpAttempts = 0;
        user.otpLastSentAt = null;

        await user.save();

        return res.status(200).json({
            success: true,
            message: "Email verified successfully!",
            user: {
                id: user._id,
                fullName: user.fullName,
                email: user.email,
                role: user.role,
                isEmailVerified: user.isEmailVerified
            }
        });

    } catch (error) {
        console.error("OTP verification error:", error.message);

        return res.status(500).json({
            success: false,
            message: "OTP verification failed."
        });
    }
};


// RESEND OTP
const resendOTP = async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                success: false,
                message: "Email is required."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const user = await User.findOne({
            email: normalizedEmail
        });

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "Registration not found. Please sign up again."
            });
        }

        if (user.isEmailVerified) {
            return res.status(400).json({
                success: false,
                message: "Email is already verified."
            });
        }

        if (user.otpLastSentAt &&
            Date.now() - user.otpLastSentAt.getTime() < 60000) {

            return res.status(429).json({
                success: false,
                message: "Please wait 60 seconds before requesting another OTP."
            });
        }

        const otp = generateOTP();

        // Send email first
        await sendOtpEmail(normalizedEmail, otp);

        // Save new OTP details
        user.otpHash = hashOTP(otp);
        user.otpExpiry = new Date(Date.now() + 5 * 60 * 1000);
        user.otpAttempts = 0;
        user.otpLastSentAt = new Date();

        await user.save();

        return res.status(200).json({
            success: true,
            message: "A new OTP has been sent to your email."
        });

    } catch (error) {
        console.error("Resend OTP error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to resend OTP."
        });
    }
};

// LOGIN USER USING JWT
const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body;

        // Validate input
        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Find user in MongoDB
        const user = await User.findOne({
            email: normalizedEmail
        });

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        // Check email verification
        if (!user.isEmailVerified) {
            return res.status(403).json({
                success: false,
                message: "Please verify your email before logging in."
            });
        }

        // Compare password with hashed password
        const isPasswordValid = await bcrypt.compare(
            password,
            user.password
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        // Generate JWT token
        const token = jwt.sign(
            {
                id: user._id,
                email: user.email,
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: process.env.JWT_EXPIRES_IN || "1d"
            }
        );

        // Send successful response
        return res.status(200).json({
            success: true,
            message: "Login successful!",
            token,

            user: {
                id: user._id,
                fullName: user.fullName,
                email: user.email,
                role: user.role,
                isEmailVerified: user.isEmailVerified
            }
        });

    } catch (error) {
        console.error("Login error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Login failed. Please try again."
        });
    }
};
// Get currently logged-in user
const getMe = async (req, res) => {
    try {
        res.status(200).json({
            success: true,
            user: {
                id: req.user._id,
                fullName: req.user.fullName,
                email: req.user.email,
                role: req.user.role,
                isEmailVerified: req.user.isEmailVerified
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Unable to fetch user details."
        });
    }
};

module.exports = {
    registerUser,
    verifyOTP,
    resendOTP,
    loginUser,
    getMe
};
