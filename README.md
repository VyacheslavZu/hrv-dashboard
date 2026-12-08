# HRV Cardio Dashboard

A web dashboard prototype for **heart rate variability (HRV)** analysis. Load a file of R-R intervals (the times between heartbeats) and the dashboard shows animated dials, a power spectrum chart and summary statistics for the recording.

Built as a freelance project (June – September 2026) for a private client, a physician. The client provided a desktop mockup and the core HRV math. I designed and built the web interface and connected it to the backend.

> **Status:** prototype. Status thresholds ("Bad / Neutral / Good") are illustrative placeholders, not clinically validated values. This is not a medical device.

**Live demo: [vyacheslavzu.github.io/hrv-dashboard](https://vyacheslavzu.github.io/hrv-dashboard/)**. The online version runs in demo mode on synthetic data, with no server needed.

![Spectral strip: a clear 0.1 Hz peak during slow paced breathing, classified as "Happy"](screenshots/spectral-strip-coherent.jpg)

<details>
<summary>More screenshots</summary>

**Dashboard:** three HRV dials for a "stress" recording.
![Dashboard](screenshots/dashboard.jpg)

**Spectral strip, stress recording:** a scattered spectrum with no clear peak, classified as "Frustrated". Compare with the paced breathing recording above.
![Spectral strip, stress](screenshots/spectral-strip-stress.jpg)

**Wheels:** all metrics, including additional 0–100 scale wheels.
![Wheels view](screenshots/wheels.jpg)

**Detail window:** a plain-language explanation of each metric.
![Detail window](screenshots/detail-window.jpg)

**Sidebar:** navigation, theme, info and data loading.
![Sidebar](screenshots/sidebar.jpg)

</details>

*All screenshots show synthetic demo data, not a real person.*

---

## Features

- **Three main HRV dials:** animated SVG gauges with color-coded segments, a moving needle and status labels.
  - **R-R Flexibility:** overall beat-to-beat variability (based on lnRMSSD)
  - **Autonomic Tilt:** sympathetic vs. parasympathetic balance (split orange/blue scale)
  - **Coherence:** how regular the heart rhythm oscillation is
- **Spectral strip:** an SVG chart of the user's power spectrum, drawn as a smooth Catmull-Rom curve against reference patterns. The rhythm state is classified by peak frequency (near 0.1 Hz) and peak sharpness (Q-factor).
- **File upload in the browser:** reads a plain-text IBI file and splits the recording into time windows of about 2 minutes. Each window and the full recording are sent to the backend in parallel, so every gauge shows both a range and a whole-session value.
- **Session statistics:** beat count, duration, mean heart rate, lnRMSSD, LF/MF/HF band power.
- **Single-page app with 8 sections** (Dashboard, Wheels, Systems, Trends, History, Reports, Insights, Settings) and sidebar navigation. Some sections are placeholders for later stages.
- **Detail windows:** click any dial or tile to open an explanation of the metric.
- **Light / dark theme**, responsive layout (CSS Grid, collapses to one column on narrow screens).
- **Demo mode:** three synthetic recordings (slow paced breathing, resting baseline, stress) that work without the backend. Their results were precomputed by the project's own Python code, so they match what the live server returns for the same files.
- **One-click Windows launcher:** `Launch Dashboard.bat` installs the `uv` package manager if needed, sets up Python dependencies, starts the backend and opens the dashboard.

## Tech stack

| Part | Technologies |
|---|---|
| Frontend | HTML5, CSS3 (custom properties, Grid, media queries), vanilla JavaScript (ES6), inline SVG. No frameworks, no build step |
| Backend | Python 3.14, FastAPI, NumPy, SciPy (Welch power spectral density) |
| Tooling | uv, Windows batch scripting |
| Development | AI-assisted with Claude Code (Anthropic) |

## How it works

```
IBI .txt file ──► browser (JS/hrv.js)
                   │  parse lines, split into ~120 s windows
                   ▼
              POST /process  (FastAPI, Python/web.py)
                   │  Welch PSD, LF/MF/HF power, lnRMSSD,
                   │  coherence score, peak frequency & sharpness
                   ▼
              JSON response ──► gauges, spectral strip, stats (JS/main.js)
```

### Input format

A plain-text file with one inter-beat interval per line, in milliseconds:

```
812
798
845
...
```

## Running locally

**Quick look, no setup:** open `index.html` in a browser and pick a recording under **Demo Recordings** in the sidebar. You can also add `?demo` to the URL to load one automatically (`?demo=resting` or `?demo=stressed` for a specific one).

**Full version with your own files, Windows:** double-click `Launch Dashboard.bat`.

**Manually (any OS):**

```bash
# 1. Start the backend (requires uv: https://docs.astral.sh/uv/)
cd Python
uv sync
uv run fastapi dev web.py      # serves on http://localhost:8000

# 2. Open index.html in a browser and load an IBI file
#    (test files are in samples/)
```

## Demo data

`tools/make_demo_data.py` generates the demo recordings: synthetic heartbeat intervals built from a few slow waves plus noise, not from any real person. It runs them through `Python/processing` and writes:

- `JS/demo-data.js`: precomputed results used by demo mode
- `samples/*.txt`: the same recordings as plain IBI files, for testing the real upload with the backend

```bash
pip install numpy scipy
python tools/make_demo_data.py
```

## Project structure

```
├── index.html              # App layout: sidebar, 8 views, dials, modals
├── JS/
│   ├── main.js             # Gauge rendering, navigation, theme, spectral strip, stats
│   ├── hrv.js              # File upload, parsing, windowing, backend calls, demo mode
│   ├── demo-data.js        # Generated demo recordings + precomputed results
│   └── derelict-wheels.js  # Shelved extra metrics (kept for a later stage)
├── samples/                # Synthetic IBI files for testing
├── screenshots/            # Images used in this README
├── tools/make_demo_data.py # Generates demo data and samples
├── Styles/styles.css       # Theme variables, layout, gauge styles
├── derelict/               # Shelved extra-wheels page
├── Python/
│   ├── web.py              # FastAPI server: POST /process
│   ├── processing/         # HRV math: PSD, band power, lnRMSSD, coherence, peak metrics
│   └── main.py             # Command-line debug tool
└── Launch Dashboard.bat    # One-click launcher for Windows
```

## My role

- **Frontend (all of it):** layout, navigation, SVG gauges and spectral chart, theme system, file upload and parsing, backend integration, statistics display.
- **Backend:** extended the client's FastAPI server for the web interface (CORS, returning spectrum data to the browser). Partially developed and adapted the HRV calculations (peak frequency and peak sharpness) so their output fits the interface.
- **Launcher script** for non-technical users.
- **Demo mode** and the synthetic data generator for this portfolio version.

The core HRV processing code was provided by the client.

## Roadmap

- [x] Demo mode with synthetic sample data, so the dashboard can be viewed online without the backend
- [x] Publish the demo on GitHub Pages
- [x] Screenshots in this README
- [ ] Trends / History views using stored sessions
- [ ] Clinically reviewed status thresholds

## License

- **Python backend** (`Python/`): public domain, see [`Python/UNLICENSE`](Python/UNLICENSE).
- **Frontend:** © 2026 Vyacheslav Zubarev.
