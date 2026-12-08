/* ==========================================================
   Shelved wheels — Prediction Load, Breath Coupling,
   Recovery Speed, Upright Tolerance
   ----------------------------------------------------------
   These 4 of the original 7 dashboard wheels were dropped from
   the hrv_dashboard_demo.py-based redesign (which only carries
   forward RR Flexibility, Autonomic Tilt, and Coherence as the
   3 headline dials). They are NOT deleted — kept here so they
   can be reintroduced later without re-deriving their copy.

   This file is a reference fragment only — it is NOT <script>
   loaded by index.html and has no effect on the live app.

   To bring one of these wheels back:
     1. Restore its markup from derelict/extra-wheels.html into
        index.html's gauge grid.
     2. Add its id back to ALL_GAUGE_IDS in JS/main.js, and copy
        its DETAIL_DATA entry below back into JS/main.js's
        DETAIL_DATA object.
     3. Restore its feed line into JS/hrv.js:
          feedResponseToGauges(data):
            feedValue('gauge-breath',     hf * 1e6);
            feedValue('gauge-prediction', lf * 1e6);
          processFile(lines) — after windowResults.forEach(feedResponseToGauges):
            windowResults.forEach(function (r) {
                feedValue('gauge-recovery', r.ln_rmssd);
            });
        (gauge-upright was never wired to real data — it needs
        posture-tagged recordings the pipeline doesn't produce
        yet; see its DETAIL_DATA entry below for the intended
        framing.)
   ========================================================== */

var DERELICT_DETAIL_DATA = {
    'gauge-prediction': {
        title:'Wheel 4 — Prediction Load',
        question:'How hard is the system working to predict, correct, and compensate?',
        mathTitle:'LF + VLF pattern / Prediction-load composite',
        mathDesc:'Low and very-low frequency patterns that relate to the system\'s predictive and corrective load.',
        compare:['Mid-frequency to slow-frequency ratio','Band dominance','Before and after treatment or challenge'],
        higher:'Fewer unnecessary corrections.',
        whyTitle:'Why It Matters',
        why:'These bands can offer clues about correction burden, compensatory load, and longer-tail strain.',
        plain:['Fewer correction programs are running.','The body does not have to guess as hard.','Sensing and predictions line up more closely.'],
        improvement:['Less tonic low and mid-frequency burden','Better balance with breath regulation','Clearer parasympathetic recovery'],
        interpretation:'This wheel uses low- and mid-frequency patterns as a clue to ask about how hard the body is working to reconcile expectation with reality.',
        footer:'Wheel 4 is a teaching wheel. It is meant to make prediction, compensation, and adaptation easier for patients to understand.'
    },
    'gauge-breath': {
        title:'Wheel 5 — Breath Coupling',
        question:'Can breathing steer the brakes?',
        mathTitle:'RSA strength / Breath-linked HRV response',
        mathDesc:'How strongly the heart rhythm rises and falls in time with breath.',
        compare:['Spontaneous breathing vs slow nasal breathing','Before vs after challenge','Breath-linked waveform strength'],
        higher:'Breath can actually move the system.',
        whyTitle:'Why It Matters',
        why:'Shows whether breath is truly entering the autonomic system.',
        plain:['Slow breathing creates a real shift.','Inhale and exhale start steering the rhythm.','Breathing becomes a usable tool.'],
        improvement:['Clearer respiratory sinus arrhythmia','Steadier rise and fall','Better access to voluntary calming'],
        interpretation:'This wheel asks whether breath can act like a steering wheel for the nervous system.',
        footer:'If breath coupling improves, the patient gains a practical tool they can use outside the office.'
    },
    'gauge-recovery': {
        title:'Wheel 6 — Recovery Speed',
        question:'How quickly can the system come back?',
        mathTitle:'HR + HRV recovery slope',
        mathDesc:'How quickly heart rate and HRV return toward baseline after a challenge.',
        compare:['Baseline','Challenge','Time-to-return'],
        higher:'Faster return to baseline. Better reset.',
        whyTitle:'Why It Matters',
        why:'Measures how fast the body exits activation.',
        plain:['Activation does not linger as long.','The off-switch works better.','Recovery becomes more efficient.'],
        improvement:['Shorter recovery time','Less post-challenge drag'],
        interpretation:'This wheel asks how well the system can reset after it has been pushed.',
        footer:'Wheel 6 is one of the simplest patient stories: faster reset usually feels like better brakes.'
    },
    'gauge-upright': {
        title:'Wheel 7 — Upright Tolerance',
        question:'How well does the body handle being upright?',
        mathTitle:'Standing delta from prone / seated',
        mathDesc:'How much the body changes when moving from lying to standing.',
        compare:['Supine state vs upright state','Tilt response','HRV drop'],
        higher:'Higher tolerance. Gravity is handled better.',
        whyTitle:'Why It Matters',
        why:'Shows hidden load that only appears when the patient is upright.',
        plain:['The body spends less energy upright.','The heart rate does not spike as dramatically.','Upright life becomes easier to tolerate.'],
        improvement:['Smaller HR spike','Less HRV drop','Better orthostatic handling'],
        interpretation:'This wheel asks how expensive upright posture is for the nervous system.',
        footer:'Many patients look better lying down than standing. Wheel 7 helps make that difference visible.'
    },
};
