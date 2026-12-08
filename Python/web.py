from pathlib import Path

from fastapi import FastAPI, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from processing import load_hrv_data, compute_welch_psd, compute_hrv_power, compute_ln_rmssd, compute_coherence_score, compute_peak_frequency, compute_peak_sharpness, BANDS

app = FastAPI()

# Allow the browser to call this server from any origin (file://, a dev
# server on a different port, etc.).  Without this header the browser
# blocks the response before JS can read it.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)

@app.get('/')
async def index():
    return FileResponse(Path(__file__).parent / 'index.html')

def _load_hrv_data_bytes(b: bytes) -> list[float]:
    return [
        (float(line.strip()) / 1000.0) for line in b.decode('utf-8').splitlines()
    ]

@app.post('/process')
async def process(file: UploadFile):
    data = await file.read()
    ibis = _load_hrv_data_bytes(data)
    freqs_psd, psd = compute_welch_psd(ibis)
    results = compute_hrv_power(freqs_psd, psd, BANDS)
    ln_rmssd = compute_ln_rmssd(ibis)
    cs = compute_coherence_score(freqs_psd, psd)
    peak_freq = compute_peak_frequency(freqs_psd, psd)
    peak_sharpness = compute_peak_sharpness(freqs_psd, psd)

    return {
        'results':        results,
        'ln_rmssd':       ln_rmssd,
        'cs':             cs,
        'peak_freq':      peak_freq,
        'peak_sharpness': peak_sharpness,
        # [freqs, psd] lets the JS spectral strip draw the YOU curve without
        # re-running any signal processing in the browser.
        'psd': [freqs_psd.tolist(), psd.tolist()],
    }
