import numpy as np
from scipy.signal import welch
from collections import namedtuple

__all__ = [
    'BandDefinition',
    'BANDS',
    'Fs',
    'COHERENCE_RANGE',
    'ANALYSIS_RANGE',
    'cumulative_time',
    'uniform_grid',
    'compute_welch_psd',
    'compute_hrv_power',
    'compute_ln_rmssd',
    'find_dominant_peak',
    'compute_peak_frequency',
    'compute_peak_sharpness',
    'compute_coherence_score',
    'load_hrv_data',
]

BandDefinition = namedtuple('BandDefinition', ['min', 'max'])

# HRV frequency bands (min inclusive, max exclusive).
# Note that the MF band is a bit coarse relative to the frequency resolution.
# This can be solved with a longer HRV recording.
BANDS = {
    'lf': BandDefinition(min=0.04, max=0.10),
    'mf': BandDefinition(min=0.10, max=0.15),
    'hf': BandDefinition(min=0.15, max=0.40),
}

# Target resampling rate (Hz) for the evenly spaced signal.
Fs = 4.0

# Frequency range (Hz, both inclusive) within which the dominant HRV peak is
# located for coherence analysis.
COHERENCE_RANGE = (0.04, 0.26)

# The whole HRV band, spanning every band in BANDS. This is the range searched
# for the overall highest-power frequency.
ANALYSIS_RANGE = (
    min(band.min for band in BANDS.values()),
    max(band.max for band in BANDS.values()),
)

# Load HRV data from a file.
# The file should contain a list of beat-to-beat intervals in milliseconds.
# These values are converted to seconds.
def load_hrv_data(path: str) -> list[float]:
    with open(path, 'r') as fp:
        return [
            (float(line.strip()) / 1000.0) for line in fp.readlines()
        ]

# Turn beat-to-beat intervals into beat timestamps.
# Example: [0.5, 1.0, 1.5] -> [0.5, 1.5, 3.0]
def cumulative_time(ibis: list[float]) -> list[float]:
    cumulative = 0
    array = []
    
    for ibi in ibis:
        cumulative += ibi
        array.append(cumulative)
    
    return array

# Build an evenly spaced time grid at `fs` Hz.
def uniform_grid(ibis: list[float], fs: float) -> list[float]:
    dt = 1.0 / fs

    return np.arange(ibis[0], ibis[-1], dt)

# Compute the PSD (Power Spectral Density) of the various frequencies in the given sampled IBI signal (samples are in in seconds).
# Returns: (freqs_psd, psd)
def compute_welch_psd(data: list[float]) -> tuple[np.ndarray, np.ndarray]:
    # Convert intervals to timestamps measured from time zero.
    cumulative = cumulative_time(data)

    # Resample onto a uniform timeline so PSD estimation is valid.
    grid = uniform_grid(cumulative, Fs)
    # Interpolate interval values onto that timeline, to get a uniformly spaced IBI signal.
    ibi_uniform = np.interp(grid, cumulative, data)

    # Center the IBI signal around zero, to remove the trend from the signal.
    # I don't believe this is necessary with the detrend='constant' argument to welch, but it doesn't hurt either.
    ibi_mean = np.mean(ibi_uniform)
    ibi_centered = ibi_uniform - ibi_mean

    # Compute the power spectral density of the IBI signal using Welch's method.
    # nperseg is capped at the signal length (scipy would otherwise just shrink
    # it and warn), and noverlap follows it so short windows/recordings don't
    # end up with noverlap >= nperseg, which scipy raises on.
    nperseg = min(256, len(ibi_centered))
    noverlap = nperseg // 2

    return welch(
        ibi_centered,
        fs=Fs,
        window='hann',
        nperseg=nperseg,
        noverlap=noverlap,
        detrend='constant',
        scaling='density'
    )

# Compute HRV band power (LF, MF, HF) from the given precomputed PSD.
# The bands argument is a dict of names to BandDefinition objects, which can be used to adjust the bands used to compute the power.
# The return value is a dict of names (same as the names in the input bands dict) to the power in that band.
def compute_hrv_power(freqs_psd: np.ndarray, psd: np.ndarray, bands: dict[str, BandDefinition]) -> dict[str, np.float64]:
    band_values = {}

    for name, defs in bands.items():
        # Create a mask for the frequencies in this band.
        mask = (freqs_psd >= defs.min) & (freqs_psd < defs.max)
        # Integrate the PSD over this band, to get the power in this band:
        # That is, what's the area under the PSD curve for this band?
        band_values[name] = np.trapezoid(psd[mask], freqs_psd[mask])

    return band_values

# Compute the lnRMSSD of the given IBI sample list. The input IBI samples are in seconds.
# The output lnRMSSD is in milliseconds, because that's how it's usually handled.
def compute_ln_rmssd(ibis: list[float]) -> float:
    ibi_ms = np.array(ibis, dtype=float) * 1000.0
    diffs = np.diff(ibi_ms)
    sq_diffs = diffs ** 2
    sq_mean = np.mean(sq_diffs)
    rmssd = np.sqrt(sq_mean)
    ln_rmnssd = np.log(rmssd)

    return float(ln_rmnssd)

# Find the highest-power frequency of the PSD within the given range
# (defaults to the whole HRV band).
# Returns: (peak_idx, peak_freq, peak_power)
def find_dominant_peak(
    freqs_psd: np.ndarray,
    psd: np.ndarray,
    freq_range: tuple[float, float] = ANALYSIS_RANGE,
) -> tuple[int, float, float]:
    lo, hi = freq_range
    # Indices of the in-range bins, so the winner can be mapped back to a
    # position in the full PSD.
    in_range = np.flatnonzero((freqs_psd >= lo) & (freqs_psd <= hi))
    peak_idx = int(in_range[np.argmax(psd[in_range])])

    return peak_idx, float(freqs_psd[peak_idx]), float(psd[peak_idx])

# Convenience wrapper that returns just the position (frequency, in Hz) of the
# highest peak. This is the value the frontend consumes.
def compute_peak_frequency(freqs_psd: np.ndarray, psd: np.ndarray) -> float:
    _, peak_freq, _ = find_dominant_peak(freqs_psd, psd)

    return peak_freq

# Walk outward from the peak (step of -1 or +1) until the PSD falls to or below
# the half-power level, then linearly interpolate the exact crossing frequency.
# The PSD bins are coarse relative to peak width, so interpolating rather than
# snapping to a bin edge matters a lot here.
# Returns None if the PSD never drops that low before running off the end.
def _half_power_crossing(
    freqs_psd: np.ndarray,
    psd: np.ndarray,
    peak_idx: int,
    half_power: float,
    step: int,
) -> float | None:
    i = peak_idx

    while 0 <= i + step < len(psd):
        j = i + step

        if psd[j] <= half_power:
            f_hi, p_hi = freqs_psd[i], psd[i]
            f_lo, p_lo = freqs_psd[j], psd[j]

            if p_hi == p_lo:
                return float(f_lo)

            frac = (p_hi - half_power) / (p_hi - p_lo)

            return float(f_hi + frac * (f_lo - f_hi))

        i = j

    return None

# Compute the sharpness of the highest peak as its Q-factor:
#
#   Q = f0 / (f2 - f1)
#
# where f0 is the peak (centre) frequency and f2 - f1 is the -3dB bandwidth.
# A -3dB drop in power is exactly a drop to half power, so the bandwidth is
# measured between the points where the PSD falls to half of its peak value.
# A higher Q means a narrower, sharper peak.
#
# Returns None when the bandwidth is not measurable, which happens if the PSD
# never falls to half power on one side of the peak (for example when the peak
# sits on the shoulder of even stronger low-frequency content).
def compute_peak_sharpness(freqs_psd: np.ndarray, psd: np.ndarray) -> float | None:
    peak_idx, peak_freq, peak_power = find_dominant_peak(freqs_psd, psd)

    if peak_power <= 0:
        return None

    half_power = peak_power / 2.0

    f1 = _half_power_crossing(freqs_psd, psd, peak_idx, half_power, -1)
    f2 = _half_power_crossing(freqs_psd, psd, peak_idx, half_power, +1)

    if f1 is None or f2 is None:
        return None

    bandwidth = f2 - f1

    if bandwidth <= 0:
        return None

    return peak_freq / bandwidth

def compute_coherence_score(freqs_psd: np.ndarray, psd: np.ndarray):
    def band_power(freqs, psd, mask):
        f = freqs[mask]
        p = psd[mask]

        if len(f) < 2:
            return np.sum(p) # fallback in case there's too few frequency bins.
        else:
            return np.trapezoid(p, f)
    # Restrict PSD to the range 0.04-0.26Hz
    coh_mask = (freqs_psd >= COHERENCE_RANGE[0]) & (freqs_psd <= COHERENCE_RANGE[1])

    # Find the dominant peak in that range
    _, peak_freq, peak_power = find_dominant_peak(freqs_psd, psd, COHERENCE_RANGE)

    # take a small window/band around the peak
    window_width = 0.015
    peak_window_mask = (
        (freqs_psd >= peak_freq - window_width) &
        (freqs_psd <= peak_freq + window_width)
    )


    print("Peak window bins:", np.sum(peak_window_mask))
    print("Peak window freqs:", freqs_psd[peak_window_mask])
    # integrate power in that window
    peak_power_band = band_power(
        freqs_psd, psd, peak_window_mask
    )

    # compute power outside the peak
    outside_mask = coh_mask & (~peak_window_mask)
    outside_power = band_power(
        freqs_psd, psd, outside_mask
    )

    # compuite coherence ratio and coherence score
    cr = peak_power_band / outside_power
    cs = np.log(cr + 1)

    return cs
