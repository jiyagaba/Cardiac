
const jwt = require("jsonwebtoken");
const User = require("../models/User");

// Verify logged-in user
const protect = async (req, res, next) => {
    try {
        let token;

        if (
            req.headers.authorization &&
            req.headers.authorization.startsWith("Bearer ")
        ) {
            token = req.headers.authorization.split(" ")[1];
        }

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Access denied. Please login first."
            });
        }

        // Verify JWT
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        // Find user in MongoDB
        const user = await User.findById(decoded.id)
            .select("-password -otpHash");

        if (!user || !user.isEmailVerified) {
            return res.status(401).json({
                success: false,
                message: "Invalid or unverified user."
            });
        }

        req.user = user;

        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired login session."
        });
    }
};

// Check user roles
const authorizeRoles = (...roles) => {
    return (req, res, next) => {

        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to access this page."
            });
        }

        next();
    };
};

module.exports = {
    protect,
    authorizeRoles
};