"""NumPy/SciPy audio features shared by training and inference."""

import numpy as np
from scipy.fft import dct
from scipy.io import wavfile

AUDIO_FEATURE_VERSION = "scipy-v1"


def extract_audio_features(file_path: str) -> np.ndarray:
    """Return 27 features: 13 MFCC-like, 12 chroma, ZCR, and centroid.

    This implementation avoids librosa/Numba so it also works where Windows
    Application Control blocks Numba's native extension DLLs.
    """
    sample_rate, audio = wavfile.read(file_path)
    if sample_rate <= 0 or audio.size == 0:
        raise ValueError("Audio file is empty or has an invalid sample rate")

    if audio.ndim == 2:
        audio = audio.astype(np.float64).mean(axis=1)
    elif audio.ndim != 1:
        raise ValueError(f"Expected mono or stereo WAV, got shape {audio.shape}")

    if np.issubdtype(audio.dtype, np.integer):
        limits = np.iinfo(audio.dtype)
        audio = audio.astype(np.float64) / max(abs(limits.min), limits.max)
    else:
        audio = audio.astype(np.float64)

    audio = np.nan_to_num(audio, nan=0.0, posinf=0.0, neginf=0.0)
    if not np.any(audio):
        raise ValueError("Audio contains only zero-valued samples")

    n_fft = 2048
    hop_length = 512
    padded = np.pad(audio, (n_fft // 2, n_fft // 2))
    frames = np.lib.stride_tricks.sliding_window_view(padded, n_fft)[::hop_length]
    window = np.hanning(n_fft)
    spectrum = np.fft.rfft(frames * window, axis=1).T
    magnitude = np.abs(spectrum)
    power = magnitude ** 2
    frequencies = np.fft.rfftfreq(n_fft, d=1.0 / sample_rate)

    # 40 triangular mel filters, followed by an orthonormal DCT.
    mel_max = 2595.0 * np.log10(1.0 + (sample_rate / 2.0) / 700.0)
    mel_points = np.linspace(0.0, mel_max, 42)
    hz_points = 700.0 * (10.0 ** (mel_points / 2595.0) - 1.0)
    mel_filters = np.zeros((40, len(frequencies)), dtype=np.float64)
    for index in range(40):
        left, center, right = hz_points[index:index + 3]
        mel_filters[index] = np.maximum(
            0.0,
            np.minimum(
                (frequencies - left) / max(center - left, 1e-12),
                (right - frequencies) / max(right - center, 1e-12),
            ),
        )

    mel_energy = mel_filters @ power
    mfcc = dct(np.log(np.maximum(mel_energy, 1e-10)), type=2, axis=0, norm="ortho")[:13]
    mfcc_features = mfcc.mean(axis=1)

    # Aggregate FFT magnitudes by nearest equal-tempered pitch class.
    valid = frequencies > 0
    midi_notes = np.rint(69.0 + 12.0 * np.log2(frequencies[valid] / 440.0)).astype(int)
    chroma = np.zeros((12, magnitude.shape[1]), dtype=np.float64)
    for pitch_class in range(12):
        chroma[pitch_class] = magnitude[valid][midi_notes % 12 == pitch_class].sum(axis=0)
    chroma_totals = chroma.sum(axis=0, keepdims=True)
    chroma = np.divide(chroma, chroma_totals, out=np.zeros_like(chroma), where=chroma_totals > 0)
    chroma_features = chroma.mean(axis=1)

    zcr = np.mean(np.mean(frames[:, 1:] * frames[:, :-1] < 0, axis=1))
    magnitude_totals = magnitude.sum(axis=0)
    centroids = np.divide(
        frequencies @ magnitude,
        magnitude_totals,
        out=np.zeros_like(magnitude_totals),
        where=magnitude_totals > 0,
    )

    features = np.concatenate((mfcc_features, chroma_features, [zcr, centroids.mean()]))
    if features.shape != (27,) or not np.isfinite(features).all():
        raise ValueError(f"Feature extraction returned invalid values with shape {features.shape}")
    return features
