"""
Generate the demo-mode data for the dashboard.

Creates synthetic (computer-generated, not from any real person) IBI recordings,
runs them through the same HRV processing code the backend uses
(Python/processing), and writes:

  - JS/demo-data.js   precomputed backend responses, so the dashboard works
                      without the Python server (e.g. on GitHub Pages)
  - samples/*.txt     the same synthetic recordings as plain IBI files, for
                      testing the real upload flow with the backend running

The windowing below mirrors processFile() in JS/hrv.js exactly, so demo mode
shows the same numbers the live backend would return for these files.

Run from the project root:
    python tools/make_demo_data.py
"""

import json
import math
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "Python"))

from processing import (  # noqa: E402
    BANDS,
    compute_coherence_score,
    compute_hrv_power,
    compute_ln_rmssd,
    compute_peak_frequency,
    compute_peak_sharpness,
    compute_welch_psd,
)

DURATION_S = 600  # 10 minutes -> 5 analysis windows in the dashboard

# Each recording is a sum of slow oscillations around a mean beat interval:
#   resonance ~0.1 Hz (slow paced breathing), LF wave, respiratory (HF) wave,
#   a slow random drift and beat-to-beat noise. All values in milliseconds.
RECORDINGS = [
    {
        "id": "coherent",
        "name": "Slow paced breathing",
        "description": "Breathing at about 6 breaths/min: a strong, regular 0.1 Hz rhythm.",
        "seed": 22,
        "mean": 860, "mean_end": 950, "res": (0.100, 85), "trend": (0.25, 1.0),
        "lf": (0.07, 0), "hf": (0.25, 14), "drift": 1, "noise": 8,
    },
    {
        "id": "resting",
        "name": "Resting baseline",
        "description": "Calm sitting with normal breathing: mixed rhythms, moderate variability.",
        "seed": 22,
        "mean": 850, "mean_end": 870, "res": (0.100, 25), "trend": (0.4, 1.0),
        "lf": (0.085, 14), "hf": (0.20, 18), "drift": 1, "noise": 22,
    },
    {
        "id": "stressed",
        "name": "Stress / low recovery",
        "description": "Faster heart rate, low variability, scattered rhythm without a clear peak.",
        "seed": 22,
        "mean": 640, "mean_end": 670, "res": (0.100, 0),
        "lf": (0.06, 0), "hf": (0.30, 2), "drift": 1.5, "noise": 3,
        "spread": (0.03, 0.15, 12, 4),
    },
]
# Parameters were tuned so the three recordings land in clearly different
# states: coherent > resting > stressed on lnRMSSD and coherence, and the
# spectral strip shows a different state for each.


def synth_ibis(r):
    rng = np.random.default_rng(r["seed"])
    phases = rng.uniform(0, 2 * math.pi, 3)
    # Optional broadband component: many small waves spread over a frequency
    # range, i.e. variability with no single clean rhythm.
    lo, hi, n, amp = r.get("spread", (0.04, 0.09, 0, 0))
    spread = [(rng.uniform(lo, hi), rng.uniform(0, 2 * math.pi)) for _ in range(n)]
    # Change over the session, so the dashboard's per-window ranges are not
    # flat: "trend" scales the resonance wave from start to end factor,
    # "mean_end" lets the mean interval drift (heart rate settling or rising).
    k0, k1 = r.get("trend", (1.0, 1.0))
    mean0, mean1 = r["mean"], r.get("mean_end", r["mean"])
    t, drift, out = 0.0, 0.0, []
    while t < DURATION_S:
        x = t / DURATION_S
        k = k0 + (k1 - k0) * x
        drift = 0.98 * drift + rng.normal(0, r["drift"])
        ibi = (
            mean0 + (mean1 - mean0) * x
            + k * r["res"][1] * math.sin(2 * math.pi * r["res"][0] * t + phases[0])
            + r["lf"][1] * math.sin(2 * math.pi * r["lf"][0] * t + phases[1])
            + r["hf"][1] * math.sin(2 * math.pi * r["hf"][0] * t + phases[2])
            + sum(amp * math.sin(2 * math.pi * f * t + p) for f, p in spread)
            + drift
            + rng.normal(0, r["noise"])
        )
        ibi = int(round(max(300, min(1800, ibi))))
        out.append(ibi)
        t += ibi / 1000.0
    return out


def process(ibis_ms):
    """Same output shape as POST /process in Python/web.py."""
    ibis = [v / 1000.0 for v in ibis_ms]
    freqs, psd = compute_welch_psd(ibis)
    sharp = compute_peak_sharpness(freqs, psd)
    return {
        "results": {k: float(v) for k, v in compute_hrv_power(freqs, psd, BANDS).items()},
        "ln_rmssd": compute_ln_rmssd(ibis),
        "cs": float(compute_coherence_score(freqs, psd)),
        "peak_freq": compute_peak_frequency(freqs, psd),
        "peak_sharpness": sharp,
        "psd": [freqs.tolist(), psd.tolist()],
    }


def split_windows(ibis_ms):
    """Mirror of processFile() + splitIntoWindows() in JS/hrv.js."""
    total_s = sum(ibis_ms) / 1000.0
    n = max(2, min(8, math.floor(total_s / 120)))
    size = len(ibis_ms) // n
    return [ibis_ms[w * size:(len(ibis_ms) if w == n - 1 else (w + 1) * size)] for w in range(n)]


def round_floats(obj, sig=6):
    if isinstance(obj, float):
        return float(f"{obj:.{sig}g}")
    if isinstance(obj, list):
        return [round_floats(v, sig) for v in obj]
    if isinstance(obj, dict):
        return {k: round_floats(v, sig) for k, v in obj.items()}
    return obj


def main():
    samples_dir = ROOT / "samples"
    samples_dir.mkdir(exist_ok=True)
    demos = []

    for r in RECORDINGS:
        ibis = synth_ibis(r)
        (samples_dir / f"demo-{r['id']}.txt").write_text("\n".join(map(str, ibis)) + "\n")
        demos.append(round_floats({
            "id": r["id"],
            "name": r["name"],
            "description": r["description"],
            "fileName": f"demo-{r['id']}.txt",
            "ibis": ibis,
            "windows": [process(w) for w in split_windows(ibis)],
            "full": process(ibis),
        }))
        full = demos[-1]["full"]
        print(f"{r['id']:>9}: {len(ibis)} beats, lnRMSSD={full['ln_rmssd']:.2f}, "
              f"CS={full['cs']:.2f}, peak={full['peak_freq']:.3f} Hz, Q={full['peak_sharpness']}")

    js = (
        "/* Generated by tools/make_demo_data.py: do not edit by hand.\n"
        "   Synthetic IBI recordings (not real patient data) with precomputed\n"
        "   backend responses, used by demo mode in JS/hrv.js. */\n"
        "window.DEMO_RECORDINGS = " + json.dumps(demos, separators=(",", ":")) + ";\n"
    )
    (ROOT / "JS" / "demo-data.js").write_text(js, encoding="utf-8")
    print("wrote JS/demo-data.js and samples/")


if __name__ == "__main__":
    main()
