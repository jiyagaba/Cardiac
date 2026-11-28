
const nodemailer = require("nodemailer");

// Gmail transporter configuration
const transporter = nodemailer.createTransport({
    service: "gmail",

    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// Function to send OTP email
const sendOtpEmail = async (email, otp) => {

    try {
        const mailOptions = {
            from: `"FL Cardiac Dashboard" <${process.env.EMAIL_USER}>`,
            to: email,
            subject: "Email Verification - FL Cardiac Dashboard",

            html: `
                <div style="font-family: Arial; padding: 25px; background: #f3f5fa;">
                    <div style="max-width: 500px; margin: auto; background: white; padding: 30px; border-radius: 12px;">

                        <h2 style="color: #2477b8;">
                            FL Cardiac Dashboard
                        </h2>

                        <h3>Email Verification</h3>

                        <p>
                            Thank you for registering with FL Cardiac Dashboard.
                        </p>

                        <p>Your verification code is:</p>

                        <h1 style="letter-spacing: 8px; color: #2477b8;">
                            ${otp}
                        </h1>

                        <p>This OTP is valid for 5 minutes.</p>

                        <p style="color: #777; font-size: 12px;">
                            If you did not request this verification,
                            please ignore this email.
                        </p>

                    </div>
                </div>
            `
        };

        const info = await transporter.sendMail(mailOptions);

        console.log("OTP email sent:", info.messageId);

        return true;

    } catch (error) {
        console.error("Email sending error:", error.message);
        throw new Error("Unable to send verification email");
    }
};

module.exports = { sendOtpEmail };
