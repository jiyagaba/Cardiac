
import React, { useState } from "react";
import "../styles/VerifyEmail.css";
import API from "../services/api";

function VerifyEmail({ email, onBack }) {

    const [otp, setOtp] = useState("");
    const [loading, setLoading] = useState(false);
    const [resendLoading, setResendLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    // VERIFY OTP
    const handleVerify = async (e) => {
        e.preventDefault();

        setError("");
        setSuccess("");

        if (!/^\d{6}$/.test(otp)) {
            setError("Please enter a valid 6-digit OTP.");
            return;
        }

        setLoading(true);

        try {
            const response = await API.post("/auth/verify-otp", {
                email,
                otp
            });

            setSuccess(response.data.message);

            alert("Email verified successfully!");

            onBack();

        } catch (err) {
            setError(
                err.response?.data?.message ||
                "OTP verification failed."
            );
        } finally {
            setLoading(false);
        }
    };

    // RESEND OTP
    const handleResend = async () => {

        setError("");
        setSuccess("");
        setResendLoading(true);

        try {
            const response = await API.post("/auth/resend-otp", {
                email
            });

            setSuccess(response.data.message);
            setOtp("");

        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Unable to resend OTP."
            );
        } finally {
            setResendLoading(false);
        }
    };

    return (
        <div className="verify-page">

            <div className="verify-card">

                <div className="email-icon">✉</div>

                <h2>Verify your email</h2>

                <p>
                    We've sent a 6-digit verification code to:
                </p>

                <strong>{email}</strong>

                <form onSubmit={handleVerify}>

                    <label>Enter verification code</label>

                    <input
                        type="text"
                        placeholder="Enter 6-digit OTP"
                        maxLength={6}
                        value={otp}
                        onChange={(e) =>
                            setOtp(
                                e.target.value.replace(/\D/g, "")
                            )
                        }
                        required
                    />

                    {error && (
                        <p className="verify-error">
                            {error}
                        </p>
                    )}

                    {success && (
                        <p className="verify-success">
                            {success}
                        </p>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                    >
                        {loading ? "Verifying..." : "Verify Email"}
                    </button>

                </form>

                <div className="resend-section">

                    Didn't receive the code?

                    <button
                        type="button"
                        onClick={handleResend}
                        disabled={resendLoading}
                    >
                        {resendLoading ? "Sending..." : "Resend OTP"}
                    </button>

                </div>

                <button
                    className="back-button"
                    type="button"
                    onClick={onBack}
                >
                    Back to Signup
                </button>

            </div>

        </div>
    );
}

export default VerifyEmail;