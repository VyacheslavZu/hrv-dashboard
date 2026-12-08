/* ==========================================================
   HRV Processing Client  (JS/hrv.js)
   ----------------------------------------------------------
   All signal processing is delegated to the Python FastAPI
   backend (Python/web.py).  Start it with:

       cd Python
       uv run fastapi dev web.py

   This file is responsible only for:
     1.  Parsing the raw .txt file into IBI value strings
     2.  Splitting into time windows for gauge range establishment
     3.  POSTing each window + the full file to /process
     4.  Feeding the JSON responses into the dashboard gauges
         and the spectral strip

   ── API contract ───────────────────────────────────────────
   POST http://localhost:8000/process
   Body: multipart/form-data, field "file" — plain text,
         one IBI value in milliseconds per line.
   Response JSON:
     {
       "results":        { "lf": float, "hf": float, "mf": float },
       "ln_rmssd":        float,
       "cs":              float,
       "peak_freq":       float,        // dominant frequency, whole HRV band (Hz)
       "peak_sharpness":  float | null, // Q-factor of that peak; null if unmeasurable
       "psd":             [float[], float[]] // [freqs, psd] — one-sided bins (Hz), power (s²/Hz)
     }

   ── Additional computed value not yet visualised ───────────
   results.mf — Mid-frequency band power (0.10–0.15 Hz).
   This is the MF / transition-zone band between LF (0.04–0.10)
   and HF (0.15–0.40).  The Python backend always computes it;
   currently consumed by the spectral strip frequency range but
   has no dedicated gauge.  A future "MF Load" wheel could
   live alongside the existing Prediction Load and Breath
   Coupling gauges.

   ── Gauge mapping ──────────────────────────────────────────
   gauge-rr        ← ln_rmssd
   gauge-tilt      ← hf / (hf + lf)
   gauge-coherence ← cs

   Prediction Load, Breath Coupling, Recovery Speed, and Upright
   Tolerance are shelved for this redesign — see
   JS/derelict-wheels.js for their feed lines (hf × 1e6, lf × 1e6,
   windowed ln_rmssd — none needed posture-tagged data except
   Upright Tolerance, which was never wired to real data).
   ========================================================== */

(function () {
    'use strict';

    /* ── Backend endpoint ── */
    var API_URL = 'http://localhost:8000/process';


    /* ======================================================
       SECTION 1 — IBI file parsing
       ====================================================== */

    /*
     * parseLines(text)
     *   Converts raw file text into an array of IBI value strings.
     *   Values are kept as the original integer strings (not divided
     *   by 1000) so they can be re-serialised and POSTed directly to
     *   the backend, which performs its own ms → s conversion.
     */
    function parseLines(text) {
        return text
            .split('\n')
            .map(function (l) { return l.trim(); })
            .filter(function (l) { return l.length > 0 && /^\d+(\.\d+)?$/.test(l); });
    }


    /* ======================================================
       SECTION 2 — Window splitting
       ====================================================== */

    /*
     * splitIntoWindows(lines, nWindows)
     *   Divides the IBI string array into nWindows non-overlapping
     *   beat-count slices.  Each slice is a plain JS array of
     *   IBI value strings suitable for posting to the backend.
     */
    function splitIntoWindows(lines, nWindows) {
        var windows = [], size = Math.floor(lines.length / nWindows);
        for (var w = 0; w < nWindows; w++) {
            var start = w * size;
            var end   = (w === nWindows - 1) ? lines.length : start + size;
            windows.push(lines.slice(start, end));
        }
        return windows;
    }


    /* ======================================================
       SECTION 3 — Backend communication
       ====================================================== */

    /*
     * fetchMetrics(lines)
     *   POSTs an array of IBI value strings to the backend as a
     *   plain-text file upload.  Returns a Promise resolving to the
     *   parsed JSON response object.
     */
    function fetchMetrics(lines) {
        var blob = new Blob([lines.join('\n')], { type: 'text/plain' });
        var fd   = new FormData();
        fd.append('file', blob, 'window.txt');
        return fetch(API_URL, { method: 'POST', body: fd })
            .then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.json();
            });
    }


    /* ======================================================
       SECTION 4 — Gauge feeding
       ====================================================== */

    /*
     * feedResponseToGauges(data)
     *   Maps one backend response to the 3 active gauges.
     */
    function feedResponseToGauges(data) {
        var hf  = data.results.hf;
        var lf  = data.results.lf;
        var sum = hf + lf;

        feedValue('gauge-rr',        data.ln_rmssd);
        feedValue('gauge-tilt',      sum > 0 ? hf / sum : 0.5);
        feedValue('gauge-coherence', data.cs);

        /* data.results.mf (mid-frequency band 0.10–0.15 Hz) is computed
           by the backend but has no dedicated gauge — noted above. */
    }


    /* ======================================================
       SECTION 5 — Full-file processing pipeline
       ====================================================== */

    /*
     * processFile(lines)
     *   Main entry point called once per loaded IBI file.
     *   Fires N+1 parallel POST requests (N windows + 1 full file).
     *   Window results feed all five primary gauges (giving N data
     *   points per gauge so the arc and needle render correctly).
     *   The full-file result supplies the PSD arrays for the
     *   spectral strip and the aggregate metrics for the status bar.
     *
     *   Why N parallel requests instead of one?
     *   —————————————————————————————————————————
     *   The gauge rendering system needs at least 2 distinct values
     *   per gauge to establish a min/max range and draw the arc.
     *   Sending each window separately gives N data points per gauge
     *   from a single file load.
     */
    function processFile(lines, fileName) {
        /* Compute total duration from raw ms values */
        var totalMs = lines.reduce(function (s, l) { return s + parseInt(l, 10); }, 0);
        var totalS  = totalMs / 1000;

        /* Target ~120 s per window; clamp 2..8.
           tools/make_demo_data.py mirrors this rule — keep them in sync. */
        var nWindows = Math.max(2, Math.min(8, Math.floor(totalS / 120)));
        var windows  = splitIntoWindows(lines, nWindows);

        /* Fire all requests in parallel */
        var allPromises = windows.map(fetchMetrics).concat([fetchMetrics(lines)]);

        return Promise.all(allPromises).then(function (allResults) {
            return renderResults(lines, fileName,
                                 allResults.slice(0, nWindows), allResults[nWindows]);
        });
    }

    /*
     * renderResults(lines, fileName, windowResults, fullData)
     *   Draws one recording on the dashboard. Shared by the live backend
     *   path (processFile) and demo mode (loadDemo), which passes
     *   precomputed responses of exactly the same shape.
     */
    function renderResults(lines, fileName, windowResults, fullData) {
        var totalMs  = lines.reduce(function (s, l) { return s + parseInt(l, 10); }, 0);
        var totalS   = totalMs / 1000;
        var nWindows = windowResults.length;

        /* Start every gauge from scratch, so a new recording's range is
           not mixed with the previous one's. */
        if (typeof resetGauges === 'function') resetGauges();

        /* Feed each window to the 3 active gauges — these values only
           establish the min/max range so the arc can render; they are
           not the session's headline reading. */
        windowResults.forEach(feedResponseToGauges);

        /* Feed the full-file aggregate last so each gauge's "current"
           needle reflects the whole-session value (matching the desktop
           GUI and the status text below), not just the last window. */
        feedResponseToGauges(fullData);

        /* Update the spectral strip with the full-recording PSD.
           fullData.psd is [freqs[], psd[]] — see API contract above. */
        if (fullData.psd && fullData.psd.length === 2 &&
                typeof updateSpectralStrip === 'function') {
            updateSpectralStrip(
                fullData.psd[0], fullData.psd[1], fullData.cs,
                fullData.peak_freq, fullData.peak_sharpness
            );
        }

        var info = {
            beatCount: lines.length,
            duration:  Math.round(totalS),
            nWindows:  nWindows,
            lnRmssd:   fullData.ln_rmssd,
            coherence: fullData.cs,
        };

        /* Chip row / gauge stat rows / summary cards — all formatting
           of numbers already computed above, no new math. */
        if (typeof updateDashboardStats === 'function') {
            updateDashboardStats(fullData, info, fileName);
        }

        if (typeof updateExtraWheels === 'function') {
            var meanHrBpm = totalS > 0 ? 60000 / (totalMs / lines.length) : null;
            updateExtraWheels(fullData, meanHrBpm);
        }

        return info;
    }

    function statusLine(name, info) {
        return name +
            ' — ' + info.beatCount + ' beats, ' + info.duration + ' s' +
            ' | ' + info.nWindows  + ' windows'  +
            ' | lnRMSSD=' + info.lnRmssd.toFixed(2) +
            ', CS='       + info.coherence.toFixed(2);
    }


    /* ======================================================
       SECTION 5b — Demo mode
       ----------------------------------------------------------
       JS/demo-data.js (generated by tools/make_demo_data.py)
       holds synthetic recordings with backend responses already
       computed by the real Python code, so the dashboard can be
       shown without the server — e.g. on GitHub Pages.
       ====================================================== */

    function setDemoUi(activeId) {
        document.querySelectorAll('.sidebar-demo-btn').forEach(function (btn) {
            btn.classList.toggle('active', btn.dataset.demo === activeId);
        });
        var badge = document.getElementById('demo-badge');
        if (badge) badge.classList.toggle('hidden', !activeId);
    }

    function loadDemo(id) {
        var demos = window.DEMO_RECORDINGS || [];
        var demo  = demos.filter(function (d) { return d.id === id; })[0];
        if (!demo) return;

        var lines = demo.ibis.map(String);
        var info  = renderResults(lines, demo.fileName, demo.windows, demo.full);

        var statusEl = document.getElementById('hrv-load-status');
        if (statusEl) statusEl.textContent = 'Demo: ' + statusLine(demo.name, info);
        setDemoUi(id);
    }

    /* Auto-load a demo when the page is hosted (GitHub Pages etc.) or
       opened with ?demo in the URL. Opened locally as a file or from the
       local server, the dashboard waits for the user's own file instead. */
    function shouldAutoDemo() {
        if (/[?&]demo\b/.test(location.search)) return true;
        var local = ['localhost', '127.0.0.1', ''];
        return /^https?:$/.test(location.protocol) && local.indexOf(location.hostname) === -1;
    }

    function initDemo() {
        var list  = document.getElementById('hrv-demo-list');
        var demos = window.DEMO_RECORDINGS || [];
        if (!list || demos.length === 0) return;

        demos.forEach(function (d) {
            var btn = document.createElement('button');
            btn.className    = 'sidebar-demo-btn';
            btn.dataset.demo = d.id;
            btn.title        = d.description;
            btn.textContent  = d.name;
            btn.addEventListener('click', function () { loadDemo(d.id); });
            list.appendChild(btn);
        });

        /* ?demo=resting picks a specific recording; otherwise the first. */
        if (shouldAutoDemo()) {
            var m = /[?&]demo=([\w-]+)/.exec(location.search);
            var wanted = m && demos.some(function (d) { return d.id === m[1]; }) ? m[1] : demos[0].id;
            loadDemo(wanted);
        }
    }

    window.loadDemoRecording = loadDemo;


    /* ======================================================
       SECTION 6 — File upload UI wiring
       ====================================================== */

    function initFileUpload() {
        var fileInput = document.getElementById('hrv-file-input');
        var statusEl  = document.getElementById('hrv-load-status');
        if (!fileInput || !statusEl) return;

        fileInput.addEventListener('change', function () {
            var file = fileInput.files[0];
            if (!file) return;

            statusEl.textContent = 'Reading file…';

            var reader = new FileReader();

            reader.onload = function (e) {
                var lines = parseLines(e.target.result);

                if (lines.length < 2) {
                    statusEl.textContent = 'Error: fewer than 2 IBI values found.';
                    return;
                }

                statusEl.textContent = 'Sending to Python backend… (' + lines.length + ' beats)';

                processFile(lines, file.name)
                    .then(function (info) {
                        statusEl.textContent = statusLine(file.name, info);
                        fileInput.value = '';
                        setDemoUi(null);
                    })
                    .catch(function (err) {
                        statusEl.textContent =
                            'Backend error: ' + err.message +
                            ' — is the server running? ' +
                            '(cd Python && uv run fastapi dev web.py) ' +
                            'Without it, use a demo recording below.';
                        fileInput.value = '';
                    });
            };

            reader.onerror = function () {
                statusEl.textContent = 'Could not read file.';
            };

            reader.readAsText(file);
        });
    }

    window.addEventListener('DOMContentLoaded', function () {
        initFileUpload();
        initDemo();
    });

})();
