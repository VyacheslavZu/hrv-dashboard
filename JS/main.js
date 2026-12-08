/* ==========================================================
   Cardio Dashboard — Main Engine
   ========================================================== */

/* ---------- Configuration ---------- */
/* Prediction Load, Breath Coupling, Recovery Speed, and Upright Tolerance
   are shelved for this redesign (see derelict/extra-wheels.html and
   JS/derelict-wheels.js) — only the 3 headline wheels remain active on
   the Dashboard (each with its own big dial). */
const ALL_GAUGE_IDS = ['gauge-rr','gauge-tilt','gauge-coherence'];

/* Wheels-library-only wheels: fixed 0-100 gauges with no Dashboard dial. */
const EXTRA_WHEEL_IDS = ['gauge-hr-load','gauge-recovery-reserve','gauge-resonance','gauge-peak-sharpness'];

const gaugeState = {};
ALL_GAUGE_IDS.concat(EXTRA_WHEEL_IDS).forEach(function(id){ gaugeState[id] = []; });

/* ---------- Gauge Arc Geometry ----------
   Shared by every gauge's arc-bg path ("M 17 94 A 45 45 0 1 1 103 94") so
   segment/tick coordinates always land exactly on that same circle. */
const ARC_CENTER = { x: 60, y: 80.7335 };
const ARC_RADIUS = 45;
const ARC_HALF = 180 - Math.asin(43 / 45) * 180 / Math.PI; /* ≈107.05° */
const SVG_NS = 'http://www.w3.org/2000/svg';

function arcPoint(frac, radius){
    var theta = (frac * 2 * ARC_HALF - ARC_HALF) * Math.PI / 180;
    return { x: ARC_CENTER.x + radius * Math.sin(theta), y: ARC_CENTER.y - radius * Math.cos(theta) };
}

function arcSegmentPath(fracA, fracB){
    var p1 = arcPoint(fracA, ARC_RADIUS), p2 = arcPoint(fracB, ARC_RADIUS);
    var spanDeg = (fracB - fracA) * 2 * ARC_HALF;
    var largeArc = spanDeg > 180 ? 1 : 0;
    return 'M ' + p1.x.toFixed(2) + ' ' + p1.y.toFixed(2) +
           ' A ' + ARC_RADIUS + ' ' + ARC_RADIUS + ' 0 ' + largeArc + ' 1 ' +
           p2.x.toFixed(2) + ' ' + p2.y.toFixed(2);
}

/* Segment boundaries mirror getPositionColor()'s own thresholds exactly
   (0.35/0.65 for every gauge) so the static arc bands always agree with
   the live needle/value color, and so the middle band sits visually
   centered under the needle's resting position (an even split like
   0.3/0.6 doesn't — its midpoint is 0.45, not 0.5). */
function segmentBounds(gaugeId){
    return [0.35, 0.65];
}

function buildGaugeArc(box){
    var gaugeId = box.dataset.gaugeId;
    var segGroup = box.querySelector('.arc-segments');
    var tickGroup = box.querySelector('.tick-marks');

    if (segGroup) {
        var bounds = [0].concat(segmentBounds(gaugeId)).concat([1]);
        for (var i = 0; i < bounds.length - 1; i++) {
            var midFrac = (bounds[i] + bounds[i + 1]) / 2;
            var path = document.createElementNS(SVG_NS, 'path');
            path.setAttribute('d', arcSegmentPath(bounds[i], bounds[i + 1]));
            path.setAttribute('fill', 'none');
            path.setAttribute('stroke', getPositionColor(gaugeId, midFrac));
            path.setAttribute('stroke-width', '14');
            path.setAttribute('stroke-linecap', 'butt');
            path.classList.add('gauge-segment');
            segGroup.appendChild(path);
        }
    }

    if (tickGroup) {
        [0, .25, .5, .75, 1].forEach(function(f){
            var inner = arcPoint(f, 44), outer = arcPoint(f, 54);
            var line = document.createElementNS(SVG_NS, 'line');
            line.setAttribute('x1', inner.x.toFixed(2));
            line.setAttribute('y1', inner.y.toFixed(2));
            line.setAttribute('x2', outer.x.toFixed(2));
            line.setAttribute('y2', outer.y.toFixed(2));
            line.setAttribute('stroke-width', '2');
            line.setAttribute('stroke-linecap', 'butt');
            tickGroup.appendChild(line);
        });
    }
}

function initGaugeArcs(){
    document.querySelectorAll('.box[data-gauge-id]').forEach(buildGaugeArc);
}

/* ---------- Helpers ---------- */
function fmt(v){ return Number.isInteger(v) ? String(v) : v.toFixed(1); }

function hexAlpha(hex, a){
    var r=parseInt(hex.slice(1,3),16), g=parseInt(hex.slice(3,5),16), b=parseInt(hex.slice(5,7),16);
    return 'rgba('+r+','+g+','+b+','+a+')';
}

function getPositionColor(gaugeId, pct){
    if(gaugeId==='gauge-tilt'){
        return pct<.35?'#ea580c':pct>.65?'#0ea5e9':'#94a3b8';
    }
    var highColors = {
        'gauge-rr':'#16a34a','gauge-coherence':'#7c3aed','gauge-prediction':'#2563eb',
        'gauge-breath':'#0d9488','gauge-recovery':'#059669','gauge-upright':'#4f46e5',
        /* Colors below reused from hrv_dashboard_demo.py's own WHEEL_DEFINITIONS
           (RED/GREEN/PURPLE/CYAN) for the same wheels, for visual continuity. */
        'gauge-hr-load':'#ff5a67','gauge-recovery-reserve':'#77e66e',
        'gauge-resonance':'#8d74ff','gauge-peak-sharpness':'#25d7ff'
    };
    if(pct<.35) return '#ef4444';
    if(pct<.65) return '#eab308';
    return highColors[gaugeId]||'#16a34a';
}

/* ---------- View Navigation ----------
   Replaces the old 3-page carousel (goToPage/pages-track/page-dots) with a
   sidebar-driven view switcher: one <section class="view"> per destination,
   shown/hidden together instead of scrolled between. */
const VIEWS = ['dashboard','wheels','systems','trends','history','reports','insights','settings'];
var currentView = 'dashboard';

function setView(view){
    if(VIEWS.indexOf(view)===-1) return;
    currentView = view;
    VIEWS.forEach(function(v){
        var section = document.getElementById('view-'+v);
        if(section) section.classList.toggle('hidden', v!==view);
    });
    document.querySelectorAll('.nav-item').forEach(function(btn){
        btn.classList.toggle('active', btn.dataset.view===view);
    });
    updateHintBanner();
}

/* The hint banner only makes sense on the Dashboard (it points at the
   gauges/spectral strip), and must also stay hidden while an overlay is
   open, matching the overlay open/close behavior below. */
function updateHintBanner(){
    var detailOpen = !document.getElementById('detail-overlay').classList.contains('hidden');
    var infoOpen   = !document.getElementById('info-overlay').classList.contains('hidden');
    document.getElementById('hint-banner').classList.toggle('hidden', detailOpen || infoOpen || currentView!=='dashboard');
}

/* ---------- Theme ---------- */
function toggleTheme(){
    var root=document.documentElement;
    var isLight=root.getAttribute('data-theme')==='light';
    root.setAttribute('data-theme', isLight?'dark':'light');
    document.querySelector('.theme-icon').textContent = isLight?'☀':'☾';
    ALL_GAUGE_IDS.forEach(renderGauge);
}

/* ---------- Public API ---------- */
function feedValue(gaugeId, value){
    gaugeState[gaugeId].push(value);
    renderGauge(gaugeId);
    /* renderWheelTile() is called unconditionally here (not from inside
       renderGauge) because library-only wheels — the 4 "extra" 0-100
       wheels — have a Wheels-tile but no Dashboard dial, so renderGauge()
       returns early for them before it would ever reach that call. */
    renderWheelTile(gaugeId);
}

/* Clears every gauge's history. Called before drawing a new recording so
   its min/max range is not mixed with the previous recording's values. */
function resetGauges(){
    Object.keys(gaugeState).forEach(function(id){ gaugeState[id] = []; });
}

/* ---------- Gauge Rendering ---------- */
function renderGauge(gaugeId){
    var values=gaugeState[gaugeId];
    var el=document.getElementById(gaugeId);
    if(!el) return;
    var valText=el.querySelector('.val-main');
    var needle=el.querySelector('.needle');
    var status=el.querySelector('.status-text');
    var statusBox=el.querySelector('.status-box');
    var minLabel=el.querySelector('.label-min');
    var maxLabel=el.querySelector('.label-max');

    var current=values.length>0?values[values.length-1]:null;
    var min=values.length>0?Math.min.apply(null,values):0;
    var max=values.length>0?Math.max.apply(null,values):0;
    var hasRange=values.length>=2&&min!==max;

    valText.textContent = current!==null?fmt(current):'—';
    el.classList.toggle('no-data', !hasRange);

    if(!hasRange){
        valText.style.fill='var(--muted)';
        status.style.color='var(--muted)';
        statusBox.style.background='';
        statusBox.style.borderColor='';
        needle.style.transform='rotate(0deg)';
        minLabel.textContent='';
        maxLabel.textContent='';
        status.textContent=current!==null?'Initial reading':'No data';
        return;
    }

    var pct=(current-min)/(max-min);
    var rotation=pct*2*ARC_HALF-ARC_HALF;
    var color=getPositionColor(gaugeId,pct);

    valText.style.fill=color;
    status.style.color=color;
    statusBox.style.background=hexAlpha(color,.12);
    statusBox.style.borderColor=hexAlpha(color,.25);
    needle.style.transform='rotate('+rotation+'deg)';
    minLabel.textContent=fmt(min);
    maxLabel.textContent=fmt(max);
    status.textContent=pct<.25?'Low':pct>.75?'High':'Mid-range';
}

/* ---------- Detail Overlay Data ---------- */
var DETAIL_DATA = {
    'gauge-rr': {
        title:'Wheel 1 — R-R Flexibility',
        question:'How available are your brakes right now?',
        mathTitle:'RMSSD / lnRMSSD',
        mathDesc:'Beat-to-beat variability index of short-term vagal flexibility.',
        compare:['Resting state','Standing state','Pre-treatment vs post-treatment'],
        higher:'More beat-to-beat flexibility. More usable braking capacity.',
        whyTitle:'Why It Matters',
        why:'Tracks how much real short-term adaptability is available.',
        plain:['The heart rhythm can bend.','The body has more room to downshift.','Stress does not trap you as easily.'],
        improvement:['Less collapse with standing','Stronger recovery after challenge','Easier challenge tolerance'],
        interpretation:'This wheel asks whether the resting system still has flexible brakes available in the moment.',
        footer:'Wheel 1 is the foundation wheel. If flexibility is low, the rest of the system often has to compensate.'
    },
    'gauge-tilt': {
        title:'Wheel 2 — Autonomic Tilt',
        question:'Is the body leaning toward threat or recovery?',
        mathTitle:'PNS composite – SNS composite',
        mathDesc:'Balance between parasympathetic (nervous system calm) and sympathetic signals.',
        compare:['Resting state','Standing state','Pre-treatment vs post-treatment'],
        higher:'Better access to recovery. Less threat-dominant load.',
        whyTitle:'Why It Matters',
        why:'Shows the direction of your autonomic system: leaning toward threat/effort or recovery/regulation.',
        plain:['The system is not stuck in fight-or-flight.','Recovery is easier to access.','Calm does not require collapse.'],
        improvement:['Less sympathetic dominance','More flexible regulation','Easier recovery after challenge'],
        interpretation:'The wheel asks about the direction of the autonomic system: leaning toward threat/effort or recovery/regulation.',
        footer:'Wheel 2 shows direction, not laziness. The goal is not sedation — it is easier access to regulation.'
    },
    'gauge-coherence': {
        title:'Wheel 3 — Coherence',
        question:'Can the system organize around a cleaner rhythm?',
        mathTitle:'Coherence / Spectral Concentration Score',
        mathDesc:'How concentrated and consistent the dominant physiological rhythm is.',
        compare:['Breathing-linked rhythm','Pattern maintenance','Pattern stability across the session'],
        higher:'Cleaner patterning. Better organization. Less scatter.',
        whyTitle:'Why It Matters',
        why:'Whether the system can settle into an organized regulatory rhythm.',
        plain:['The system is less noisy.','The rhythm finds a cleaner groove.','Regulation becomes easier to hold.'],
        improvement:['Smoother pattern','Longer coherent rhythm','Less chaotic fluctuation'],
        interpretation:'This wheel asks whether the system can settle into an organized regulatory rhythm.',
        footer:'Coherence is not a moral score. It is a clue about how coordinated the system feels from the inside.'
    },
    'gauge-hr-load': {
        title:'Wheel 4 — Heart Rate Load',
        question:'How hard is the system running at rest?',
        mathTitle:'Mean Heart Rate',
        mathDesc:'Average beats per minute across the recording.',
        compare:['Resting state','Standing state','Before vs after treatment'],
        higher:'Lower is generally easier on the system; this wheel reads high when resting effort is high.',
        whyTitle:'Why It Matters',
        why:'A higher resting heart rate can mean the body is spending more energy just to maintain baseline.',
        plain:['The engine is idling faster than it needs to.','More fuel is being spent at rest.','There may be room to bring the baseline down.'],
        improvement:['Lower resting heart rate over time','Less effort spent on baseline maintenance'],
        interpretation:'This wheel asks how much resting effort the system is already spending before anything else is asked of it.',
        footer:'Wheel 4 is a simple baseline check: how hard is the engine idling before the day even starts?'
    },
    'gauge-recovery-reserve': {
        title:'Wheel 5 — Recovery Reserve',
        question:'Is there recovery capacity available today?',
        mathTitle:'R-R Flexibility + Coherence, averaged',
        mathDesc:'A combined read of this session\'s R-R Flexibility and Coherence wheels.',
        compare:['Resting state','Standing state','Before vs after treatment'],
        higher:'More recovery physiology available before adding more load.',
        whyTitle:'Why It Matters',
        why:'Asks whether the body has real access to recovery physiology right now, not just on paper.',
        plain:['There is real reserve to draw on.','Recovery is not just theoretical today.','The system can afford to be asked for more.'],
        improvement:['More available reserve session to session','Faster return of capacity after a hard day'],
        interpretation:'This wheel asks whether today is a day the system can actually spend some recovery capacity, or whether that capacity is already thin.',
        footer:'Wheel 5 is a bridge wheel — it leans on Wheels 1 and 3 rather than introducing a new signal.'
    },
    'gauge-resonance': {
        title:'Wheel 6 — Resonance Frequency',
        question:'Where is the best organizing rhythm?',
        mathTitle:'Distance from ~0.10 Hz',
        mathDesc:'How close the dominant HRV rhythm sits to the resonance frequency.',
        compare:['Spontaneous breathing vs paced breathing','Before vs after a coherence-training session'],
        higher:'Closer to the resonance zone. Breath, baroreflex, and heart rhythm are more likely to line up.',
        whyTitle:'Why It Matters',
        why:'Identifies whether the system is organizing near the frequency where breath and heart rhythm can reinforce each other.',
        plain:['The system is close to its sweet spot.','Breath has a real chance to steer the rhythm here.','This is the zone worth training toward.'],
        improvement:['Peak frequency drifting closer to ~0.10 Hz','More time spent organized near resonance'],
        interpretation:'This wheel asks whether the dominant rhythm is sitting near the frequency most likely to make breath-based training effective.',
        footer:'Wheel 6 pairs naturally with paced-breathing practice — it is the target the practice is aiming at.'
    },
    'gauge-peak-sharpness': {
        title:'Wheel 7 — Peak Sharpness',
        question:'Is the rhythm sharp or smeared?',
        mathTitle:'Peak Q-factor',
        mathDesc:'The dominant rhythm\'s Q-factor: how narrow and well-defined its peak is.',
        compare:['Spontaneous breathing vs paced breathing','Pattern stability across the session'],
        higher:'A sharper, more narrowly-defined peak — one clear organizing rhythm rather than several competing ones.',
        whyTitle:'Why It Matters',
        why:'A sharp peak suggests one organizing rhythm; a broad, smeared peak suggests effort is spread across competing patterns.',
        plain:['The rhythm has one clear voice, not several arguing.','Effort is not being split across competing patterns.','The pattern is easier for the body to lock onto.'],
        improvement:['A narrower, more defined peak over time','Less energy spread across competing rhythms'],
        interpretation:'This wheel asks whether the system has organized around a single clear rhythm or is still spreading effort across several.',
        footer:'Wheel 7 is closely related to Coherence — it looks at the same peak from the angle of shape rather than strength.'
    },
    /* The original wheels 4-7 (Prediction Load, Breath Coupling, Recovery
       Speed, Upright Tolerance) are shelved for this redesign — their
       DETAIL_DATA entries live in JS/derelict-wheels.js, not loaded by
       index.html. */
};

/* ---------- Detail Overlay ---------- */
function openDetail(id){
    var d = DETAIL_DATA[id];
    if(!d) return;

    var isChart = id.indexOf('chart-')===0;

    // Clone the visual (gauge SVG or chart SVG) — only wheels with a
    // Dashboard dial have one; library-only wheels fall back below.
    var sourceEl = document.getElementById(id);
    var svgEl = sourceEl ? (sourceEl.querySelector('.gauge-svg') || sourceEl.querySelector('.chart-svg')) : null;
    var svgClone = svgEl ? svgEl.cloneNode(true) : null;
    var svgClass = isChart ? 'chart-svg' : 'gauge-svg';

    var html = '<div class="detail-header">';

    // Left column: gauge visual (or fallback)
    html += '<div class="detail-gauge-col">';
    html += svgClone
        ? '<div id="detail-svg-slot" class="detail-svg-slot"></div>'
        : '<div id="detail-fallback-visual" class="detail-fallback-visual"></div>';
    html += '</div>';

    // Right column: math info
    html += '<div class="detail-info-col">';
    html += '<h2 class="detail-title">'+d.title+'</h2>';
    html += '<p class="detail-subtitle">'+d.question+'</p>';
    html += '<div class="detail-section"><h4>What the Math Is Looking At</h4>';
    html += '<p><strong>'+d.mathTitle+'</strong><br>'+d.mathDesc+'</p></div>';
    html += '<div class="detail-section"><h4>What We Compare</h4><ul>';
    d.compare.forEach(function(c){ html+='<li>'+c+'</li>'; });
    html += '</ul></div>';
    html += '<div class="detail-section"><h4>Higher Is Better</h4><p>'+d.higher+'</p></div>';
    html += '</div></div>';

    // Two-column details
    html += '<div class="detail-columns">';
    html += '<div class="detail-section"><h4>What This Means in Plain English</h4><ul>';
    d.plain.forEach(function(p){ html+='<li>'+p+'</li>'; });
    html += '</ul></div>';
    html += '<div class="detail-section"><h4>What Improvement Looks Like</h4><ul>';
    d.improvement.forEach(function(p){ html+='<li>'+p+'</li>'; });
    html += '</ul></div></div>';

    html += '<div class="detail-section"><h4>'+d.whyTitle+'</h4><p>'+d.why+'</p></div>';
    html += '<div class="detail-section"><h4>Interpretation</h4><p>'+d.interpretation+'</p></div>';
    html += '<div class="detail-footer">'+d.footer+'</div>';

    document.getElementById('detail-body').innerHTML = html;

    if(svgClone){
        var slot = document.getElementById('detail-svg-slot');
        if(slot) slot.appendChild(svgClone);
    } else {
        renderDetailFallbackVisual(id);
    }

    document.getElementById('detail-overlay').classList.remove('hidden');
    document.getElementById('info-btn').classList.add('hidden');
    updateHintBanner();
}

function closeDetail(){
    document.getElementById('detail-overlay').classList.add('hidden');
    document.getElementById('info-btn').classList.remove('hidden');
    updateHintBanner();
}

/* ---------- Info Overlay ---------- */
function openInfo(){
    document.getElementById('info-overlay').classList.remove('hidden');
    document.getElementById('info-btn').classList.add('hidden');
    updateHintBanner();
}
function closeInfo(){
    document.getElementById('info-overlay').classList.add('hidden');
    document.getElementById('info-btn').classList.remove('hidden');
    updateHintBanner();
}

/* ======================================================
   Spectral Strip — Ridgeline PSD Visualisation
   ----------------------------------------------------------
   Renders a stacked set of reference-state spectral curves
   (Angry → Peaceful) alongside the user's live PSD curve.

   SVG coordinate system  (viewBox "0 0 620 237"):
     X_LEFT=90  X_RIGHT=600  (chart width 510 px)
     Y_TOP=5    Y_BOTTOM=210 (chart height 205 px)
     AXIS_Y=224             (frequency axis rule)
     7 rows × ~29.3 px each (6 states + YOU)
     AMP=22 px              (max peak height per row)
     freq_to_x : f → 90 + (f−0.030)/(0.150−0.030) × 510

   Public surface (called from hrv.js):
     initSpectralStrip()                              — draw static elements at load
     updateSpectralStrip(f,p,cs,peakFreq,peakSharp)    — refresh YOU curve + stats
   ====================================================== */
var SS = (function () {
    'use strict';

    /* ── Geometry ── */
    var XL = 90, XR = 600, YT = 5;
    var REF_YB    = 170;               /* bottom of the 6 reference-state rows */
    var REF_ROW_H = (REF_YB - YT) / 6;/* ≈ 27.5 px per reference row          */
    var AMP       = 22;                /* max peak height (px, upward)          */
    var YOU_BASE  = 232;               /* YOU row baseline — extra gap below    */
    var AXIS_Y    = 260;               /* Hz axis rule                          */
    var F_MIN = 0.030, F_MAX = 0.150, N_PTS = 100;
    var SVG_NS = 'http://www.w3.org/2000/svg';

    /* Gamma > 1 applied to the YOU curve's normalised height before drawing.
       Smoothing the curve (see catmullRomPath) softens the peak's tip, so
       this restores some of that visual punch back — it only exaggerates
       display height (bounded to the same [0,1] → [0,AMP] range, since
       Math.pow(0,g)=0 and Math.pow(1,g)=1), it never touches the actual
       Peak Frequency/Sharpness/Coherence numbers shown alongside it, which
       are the real backend values. */
    var YOU_PEAK_GAMMA = 1.3;

    /* ── Coordinate helpers ── */
    function fx(f)   { return XL + (f - F_MIN) / (F_MAX - F_MIN) * (XR - XL); }
    /* base(i) is for the 6 reference states only (i = 0..5); YOU uses YOU_BASE */
    function base(i) { return YT + (i + 0.75) * REF_ROW_H; }

    /* ── Gaussian helper for reference shapes ── */
    function g(f, c, s) { var d = (f - c) / s; return Math.exp(-d * d); }

    /* ── Reference state definitions ──
       shape(f) → [0,1]  (0 = flat baseline, 1 = maximum peak height)
       Ordered top→bottom: most stressed → most coherent.              */
    var STATES = [
        { label: 'Angry',       color: '#ef4444',
          shape: function(f) { return 0.28; } },

        { label: 'Frustrated',  color: '#f97316',
          shape: function(f) { return 0.18 + 0.22 * g(f, 0.10, 0.055); } },

        { label: 'Body Stress', color: '#d4a017',
          shape: function(f) { return 0.12 + 0.43 * g(f, 0.10, 0.035); } },

        { label: 'Excited',     color: '#22d3ee',
          shape: function(f) { return 0.07 + 0.63 * g(f, 0.10, 0.022); } },

        { label: 'Happy',       color: '#4ade80',
          shape: function(f) { return 0.04 + 0.78 * g(f, 0.10, 0.014); } },

        { label: 'Peaceful',    color: '#60a5fa',
          shape: function(f) { return 0.01 + 0.95 * g(f, 0.10, 0.008); } },
    ];

    var EXPLANATIONS = {
        'Angry':       'Power spread evenly across all frequencies with no peak — the system shows little spectral organisation.',
        'Frustrated':  'A very broad, diffuse lump of power with minimal resonance. High scatter across frequency bands.',
        'Body Stress': 'A modest broad peak near the resonance zone. The system is efforting but energy is spread thin.',
        'Excited':     'A clear peak emerging near the resonance zone. The system is organising but some scatter remains.',
        'Happy':       'A prominent, well-defined peak at the resonance frequency. Good autonomic coherence.',
        'Peaceful':    'A sharp, concentrated peak at the resonance zone. Strong coherence — energy organised into one dominant rhythm.',
    };

    /* ── SVG element factory ── */
    function el(tag, attrs) {
        var e = document.createElementNS(SVG_NS, tag);
        for (var k in attrs) { if (attrs.hasOwnProperty(k)) e.setAttribute(k, attrs[k]); }
        return e;
    }

    /* ── Build polyline points for a row ──
       shapeOrArr: shape function f→[0,1], or a pre-computed [0,1] array. */
    function pts(shapeOrArr, rowIdx) {
        var out = [], isArr = Array.isArray(shapeOrArr);
        for (var n = 0; n < N_PTS; n++) {
            var f = F_MIN + n * (F_MAX - F_MIN) / (N_PTS - 1);
            var a = isArr ? shapeOrArr[n] : shapeOrArr(f);
            out.push(fx(f).toFixed(1) + ',' + (base(rowIdx) - (a || 0) * AMP).toFixed(1));
        }
        return out.join(' ');
    }

    /* ── Smooth curve through every point (Catmull-Rom → cubic Bezier) ──
       Used only for the YOU curve: at this stroke width, connecting the raw
       PSD bins with straight segments (a plain <polyline>) shows visibly
       sharp corners. This still passes through every data point exactly —
       it only rounds the corners between them, it doesn't smooth away any
       real feature of the data. pts: array of [x, y] pairs, length >= 2. */
    function catmullRomPath(points) {
        if (points.length < 3) {
            return 'M ' + points.map(function(p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' L ');
        }
        var d = 'M ' + points[0][0].toFixed(2) + ',' + points[0][1].toFixed(2);
        for (var i = 0; i < points.length - 1; i++) {
            var p0 = points[i === 0 ? i : i - 1];
            var p1 = points[i];
            var p2 = points[i + 1];
            var p3 = points[i + 2 < points.length ? i + 2 : i + 1];

            var c1x = p1[0] + (p2[0] - p0[0]) / 6;
            var c1y = p1[1] + (p2[1] - p0[1]) / 6;
            var c2x = p2[0] - (p3[0] - p1[0]) / 6;
            var c2y = p2[1] - (p3[1] - p1[1]) / 6;

            d += ' C ' + c1x.toFixed(2) + ',' + c1y.toFixed(2) + ' ' +
                 c2x.toFixed(2) + ',' + c2y.toFixed(2) + ' ' +
                 p2[0].toFixed(2) + ',' + p2[1].toFixed(2);
        }
        return d;
    }

    /* ── Linear interpolation (avoids depending on hrv.js internals) ── */
    function lerp(xs, ys, xOut) {
        var out = new Array(xOut.length);
        for (var i = 0; i < xOut.length; i++) {
            var x = xOut[i];
            if (x <= xs[0])             { out[i] = ys[0]; continue; }
            if (x >= xs[xs.length - 1]) { out[i] = ys[ys.length - 1]; continue; }
            var lo = 0, hi = xs.length - 1;
            while (hi - lo > 1) { var mid = (lo + hi) >>> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
            out[i] = ys[lo] + (x - xs[lo]) / (xs[hi] - xs[lo]) * (ys[hi] - ys[lo]);
        }
        return out;
    }

    /* ── State classifier — based on peak nearness to 0.10 Hz and Q-factor sharpness ──
       sharp is now the backend's Q-factor (peak frequency / half-power bandwidth,
       see processing.compute_peak_sharpness), not the old client-side peak-to-average
       ratio. Its thresholds were picked by running compute_peak_sharpness over every
       recording in IBI files/ (observed range ~0.4–3.9 across 10 measurable samples)
       and spacing cut points across that spread — there's no clinical reference for
       what Q-factor should count as "coherent", so treat this the same as the
       gauges' Bad/Neutral/Good thresholds: an illustrative placeholder, not a
       validated one. sharp is null when the backend couldn't measure a bandwidth. */
    function classify(peakF, sharp) {
        if (peakF == null || sharp == null || Math.abs(peakF - 0.10) >= 0.025 || sharp < 0.6) return 'Angry';
        if (sharp < 1.2) return 'Frustrated';
        if (sharp < 2.0) return 'Body Stress';
        if (sharp < 3.0) return 'Excited';
        if (sharp < 4.0) return 'Happy';
        return 'Peaceful';
    }

    /* ── renderBase() — static elements: curves, axes, labels ── */
    function renderBase() {
        var svg = document.getElementById('spectral-svg');
        if (!svg) return;
        svg.innerHTML = '';

        /* Resonance zone amber band (±0.006 Hz around 0.10 Hz) — spans full chart height */
        svg.appendChild(el('rect', {
            x: fx(0.094).toFixed(1), y: YT,
            width: (fx(0.106) - fx(0.094)).toFixed(1), height: AXIS_Y - YT,
            fill: 'rgba(251,191,36,0.07)', stroke: 'none'
        }));

        /* Resonance centre dashed line */
        svg.appendChild(el('line', {
            x1: fx(0.10).toFixed(1), y1: YT,
            x2: fx(0.10).toFixed(1), y2: AXIS_Y,
            stroke: 'rgba(251,191,36,0.50)',
            'stroke-width': '1.5', 'stroke-dasharray': '4 3'
        }));

        /* Six reference state rows */
        for (var i = 0; i < STATES.length; i++) {
            var s = STATES[i], b = base(i);

            /* Subtle baseline guide */
            svg.appendChild(el('line', {
                x1: XL, y1: b.toFixed(1), x2: XR, y2: b.toFixed(1),
                stroke: 'rgba(148,163,184,0.12)', 'stroke-width': '0.8'
            }));

            /* Reference curve */
            svg.appendChild(el('polyline', {
                points: pts(s.shape, i), fill: 'none', stroke: s.color,
                'stroke-width': '1.8', 'stroke-linejoin': 'round',
                'stroke-linecap': 'round', opacity: '0.72'
            }));

            /* State label (Y-axis left margin) */
            var lbl = el('text', {
                x: (XL - 6).toFixed(0), y: (b + 3.5).toFixed(1),
                'font-size': '8.5', 'text-anchor': 'end', fill: s.color, 'font-weight': '600'
            });
            lbl.style.fontFamily = 'inherit';
            lbl.textContent = s.label;
            svg.appendChild(lbl);
        }

        /* Dashed separator between the reference zone and the YOU row */
        svg.appendChild(el('line', {
            x1: XL, y1: REF_YB + 14, x2: XR, y2: REF_YB + 14,
            stroke: 'rgba(148,163,184,0.18)', 'stroke-width': '0.8', 'stroke-dasharray': '6 4'
        }));

        /* YOU current row — flat placeholder, updated by update() */
        var youB = YOU_BASE;
        svg.appendChild(el('line', {
            x1: XL, y1: youB.toFixed(1), x2: XR, y2: youB.toFixed(1),
            stroke: 'rgba(148,163,184,0.22)', 'stroke-width': '1'
        }));

        /* <path>, not <polyline> — update() draws the real curve as a
           smoothed spline (see catmullRomPath), which needs curve commands
           a polyline can't express. The placeholder here is just a flat
           line across the row before any file has been loaded. */
        svg.appendChild(el('path', {
            id: 'ss-you-line', d: 'M ' + XL.toFixed(1) + ',' + youB.toFixed(1) + ' L ' + XR.toFixed(1) + ',' + youB.toFixed(1),
            fill: 'none', stroke: '#fbbf24',
            'stroke-width': '2.8', 'stroke-linejoin': 'round', 'stroke-linecap': 'round'
        }));

        var youLbl = el('text', {
            x: (XL - 6).toFixed(0), y: (youB + 3.5).toFixed(1),
            'font-size': '8.5', 'text-anchor': 'end', fill: '#fbbf24', 'font-weight': '700'
        });
        youLbl.style.fontFamily = 'inherit';
        youLbl.textContent = 'YOU';
        svg.appendChild(youLbl);

        /* Frequency axis rule */
        svg.appendChild(el('line', {
            x1: XL, y1: AXIS_Y, x2: XR, y2: AXIS_Y,
            stroke: 'rgba(148,163,184,0.30)', 'stroke-width': '1'
        }));

        /* Axis ticks and Hz labels */
        var ticks = [
            { f: 0.04, txt: '0.04 Hz', rz: false },
            { f: 0.07, txt: '0.07 Hz', rz: false },
            { f: 0.10, txt: '~0.10 Hz',rz: true  },
            { f: 0.13, txt: '0.13 Hz', rz: false },
        ];
        for (var t = 0; t < ticks.length; t++) {
            var tk = ticks[t], tx = fx(tk.f).toFixed(1);
            svg.appendChild(el('line', {
                x1: tx, y1: AXIS_Y, x2: tx, y2: AXIS_Y + 4,
                stroke: tk.rz ? 'rgba(251,191,36,0.55)' : 'rgba(148,163,184,0.40)',
                'stroke-width': '1'
            }));
            var tlbl = el('text', {
                x: tx, y: AXIS_Y + 12, 'font-size': '7.5', 'text-anchor': 'middle',
                fill: tk.rz ? 'rgba(251,191,36,0.75)' : 'rgba(148,163,184,0.65)'
            });
            tlbl.style.fontFamily = 'inherit';
            tlbl.textContent = tk.txt;
            svg.appendChild(tlbl);
        }
    }

    /* ── update() — redraw YOU curve and refresh all stats ──
       peakFreq / peakSharpness are the backend-computed values
       (processing.compute_peak_frequency / compute_peak_sharpness) — the
       authoritative numbers shown in the stats panel. peakSharpness may be
       null when the peak's half-power bandwidth isn't measurable. */
    function update(freqs, psd, coherence, peakFreq, peakSharpness) {
        var svg = document.getElementById('spectral-svg');
        if (!svg) return;

        /* Extract PSD bins within [F_MIN, F_MAX] */
        var srcF = [], srcP = [];
        for (var k = 0; k < freqs.length; k++) {
            if (freqs[k] >= F_MIN - 1e-9 && freqs[k] <= F_MAX + 1e-9) {
                srcF.push(freqs[k]);
                srcP.push(psd[k]);
            }
        }
        if (srcF.length < 2) return;

        /* Build fine grid and interpolate */
        var grid = [];
        for (var n = 0; n < N_PTS; n++) grid.push(F_MIN + n * (F_MAX - F_MIN) / (N_PTS - 1));
        var interp = lerp(srcF, srcP, grid);

        /* Normalise to [0, 1] */
        var maxP = 0;
        for (var i = 0; i < interp.length; i++) if (interp[i] > maxP) maxP = interp[i];
        var norm = interp.map(function(v) { return maxP > 0 ? v / maxP : 0; });

        /* Update YOU curve — smoothed spline with a mild peak-emphasis
           gamma (see YOU_PEAK_GAMMA above); still passes through every
           interpolated data point, just with rounded corners instead of a
           straight-segment zigzag. */
        var youB = YOU_BASE, youPts = [];
        for (var j = 0; j < N_PTS; j++) {
            var shaped = Math.pow(norm[j], YOU_PEAK_GAMMA);
            youPts.push([fx(grid[j]), youB - shaped * AMP]);
        }
        var youLine = document.getElementById('ss-you-line');
        if (youLine) youLine.setAttribute('d', catmullRomPath(youPts));

        /* Classify and find matching colour — driven by the backend's
           peakFreq / peakSharpness (the same values shown in the stats
           panel below), so the state name/color and the displayed numbers
           always agree. */
        var stateName = classify(peakFreq, peakSharpness);
        var stateColor = 'var(--text)';
        for (var s = 0; s < STATES.length; s++) {
            if (STATES[s].label === stateName) { stateColor = STATES[s].color; break; }
        }

        /* Update left-panel stats */
        var elName  = document.getElementById('ss-state-name');
        var elFreq  = document.getElementById('ss-peak-freq');
        var elCoh   = document.getElementById('ss-coherence');
        var elSharp = document.getElementById('ss-sharpness');
        var elExpl  = document.getElementById('ss-explain-text');
        var elFill  = document.getElementById('ss-coherence-fill');

        if (elName)  { elName.textContent = stateName; elName.style.color = stateColor; }
        if (elFreq)  elFreq.textContent  = peakFreq.toFixed(3) + ' Hz';
        if (elCoh)   elCoh.textContent   = coherence.toFixed(2);
        if (elSharp) elSharp.textContent = (typeof peakSharpness === 'number')
            ? peakSharpness.toFixed(1) + '×' : '—';
        if (elExpl)  elExpl.textContent  = EXPLANATIONS[stateName] || '';
        if (elFill) {
            elFill.style.width      = Math.min(100, (coherence / 3.0) * 100).toFixed(0) + '%';
            elFill.style.background = stateColor !== 'var(--text)' ? stateColor : '#4ade80';
        }
    }

    return { renderBase: renderBase, update: update };
})();

/* Public wrappers — called by hrv.js */
function initSpectralStrip()               { SS.renderBase(); }
function updateSpectralStrip(freqs, psd, cs, peakFreq, peakSharpness) { SS.update(freqs, psd, cs, peakFreq, peakSharpness); }

/* ======================================================
   Wheels Library — grid of the 3 active wheels
   ----------------------------------------------------------
   Built from DETAIL_DATA so tile copy never drifts from the
   detail-overlay copy. Values/percentages reuse the same
   relative min/max the dashboard gauges use — no fabricated
   "/100" score.
   ====================================================== */
const WHEEL_LIBRARY_IDS = ['gauge-rr','gauge-tilt','gauge-coherence'];

function buildWheelTiles(){
    var grid = document.getElementById('wheel-tile-grid');
    if(!grid) return;
    grid.innerHTML = '';
    WHEEL_LIBRARY_IDS.forEach(function(gaugeId){
        var d = DETAIL_DATA[gaugeId];
        if(!d) return;
        var tile = document.createElement('div');
        tile.className = 'wheel-tile';
        tile.id = 'wheel-tile-' + gaugeId;
        tile.onclick = function(){ openDetail(gaugeId); };
        tile.innerHTML =
            '<div class="wheel-tile-head"><span class="wheel-tile-title">' +
            d.title.replace(/^Wheel \d+ — /, '') + '</span>' +
            '<span class="wheel-tile-value">—</span></div>' +
            '<p class="wheel-tile-question">' + d.question + '</p>' +
            '<div class="wheel-tile-track"><div class="wheel-tile-fill"></div></div>';
        grid.appendChild(tile);
    });
    WHEEL_LIBRARY_IDS.forEach(renderWheelTile);
}

function renderWheelTile(gaugeId){
    if(WHEEL_LIBRARY_IDS.indexOf(gaugeId)===-1) return;
    var tile = document.getElementById('wheel-tile-' + gaugeId);
    if(!tile) return;
    var values = gaugeState[gaugeId] || [];
    var current = values.length>0 ? values[values.length-1] : null;
    var min = values.length>0 ? Math.min.apply(null,values) : 0;
    var max = values.length>0 ? Math.max.apply(null,values) : 0;
    var hasRange = values.length>=2 && min!==max;
    var pct = hasRange ? (current-min)/(max-min) : 0;
    var color = hasRange ? getPositionColor(gaugeId, pct) : 'var(--muted)';

    var valEl = tile.querySelector('.wheel-tile-value');
    var fillEl = tile.querySelector('.wheel-tile-fill');
    if(valEl){ valEl.textContent = current!==null ? fmt(current) : '—'; valEl.style.color = color; }
    if(fillEl){ fillEl.style.width = hasRange ? (pct*100).toFixed(0)+'%' : '0%'; fillEl.style.background = color; }
}

function renderDetailFallbackVisual(gaugeId){
    var container = document.getElementById('detail-fallback-visual');
    if(!container) return;
    var values = gaugeState[gaugeId] || [];
    var current = values.length ? values[values.length - 1] : null;
    var hasRange = values.length >= 2 && Math.min.apply(null, values) !== Math.max.apply(null, values);
    var color = hasRange ? getPositionColor(gaugeId, current / 100) : 'var(--muted)';
    var raw = EXTRA_WHEEL_RAW[gaugeId];

    container.innerHTML =
        '<div class="detail-fallback-value" style="color:' + color + '">' + (current !== null ? fmt(current) : '—') + '</div>' +
        '<div class="detail-fallback-scale">out of 100</div>' +
        '<div class="detail-fallback-track"><div class="detail-fallback-fill" style="width:' + (current !== null ? current : 0) + '%;background:' + color + '"></div></div>' +
        (raw ? '<div class="detail-fallback-raw">Raw value: ' + raw + '</div>' : '');
}

/* ======================================================
   Extra Wheels
   ====================================================== */
function mapRange(value, inMin, inMax, outMin, outMax){
    var clamped = Math.max(inMin, Math.min(inMax, value));
    return outMin + (clamped - inMin) * (outMax - outMin) / (inMax - inMin);
}

var EXTRA_WHEEL_RAW = {};

function feedFixedScaleValue(gaugeId, value){
    if(gaugeState[gaugeId].length === 0) gaugeState[gaugeId].push(0, 100);
    feedValue(gaugeId, value);
}

function updateExtraWheels(fullData, meanHrBpm){
    var set = function(id, text){ var el = document.getElementById(id); if(el) el.textContent = text; };

    if(typeof meanHrBpm === 'number' && isFinite(meanHrBpm)){
        feedFixedScaleValue('gauge-hr-load', mapRange(meanHrBpm, 55, 95, 0, 100));
        EXTRA_WHEEL_RAW['gauge-hr-load'] = meanHrBpm.toFixed(0) + ' bpm';
        set('stat-hr-load-raw', meanHrBpm.toFixed(0) + ' bpm');
    }

    if(typeof fullData.peak_freq === 'number'){
        feedFixedScaleValue('gauge-resonance', 100 - mapRange(Math.abs(fullData.peak_freq - 0.10), 0, 0.035, 0, 100));
        EXTRA_WHEEL_RAW['gauge-resonance'] = fullData.peak_freq.toFixed(3) + ' Hz';
        set('stat-resonance-raw', fullData.peak_freq.toFixed(3) + ' Hz');
    }

    if(typeof fullData.peak_sharpness === 'number'){
        feedFixedScaleValue('gauge-peak-sharpness', mapRange(fullData.peak_sharpness, 1, 8, 0, 100));
        EXTRA_WHEEL_RAW['gauge-peak-sharpness'] = fullData.peak_sharpness.toFixed(1) + '×';
        set('stat-peak-sharpness-raw', fullData.peak_sharpness.toFixed(1) + '×');
    }

    var rrValues = gaugeState['gauge-rr'], cohValues = gaugeState['gauge-coherence'];
    if(rrValues.length >= 2 && cohValues.length >= 2){
        var rrCur = rrValues[rrValues.length - 1];
        var rrMin = Math.min.apply(null, rrValues), rrMax = Math.max.apply(null, rrValues);
        var cohCur = cohValues[cohValues.length - 1];
        var cohMin = Math.min.apply(null, cohValues), cohMax = Math.max.apply(null, cohValues);

        var combinedCur = (rrCur + cohCur) / 2;
        var combinedMin = (rrMin + cohMin) / 2;
        var combinedMax = (rrMax + cohMax) / 2;

        feedFixedScaleValue('gauge-recovery-reserve', combinedMin !== combinedMax ? mapRange(combinedCur, combinedMin, combinedMax, 0, 100) : 50);
        EXTRA_WHEEL_RAW['gauge-recovery-reserve'] = combinedCur.toFixed(2);
        set('stat-recovery-raw', combinedCur.toFixed(2));
    }
}

/* ======================================================
   Dashboard stats — chip row, gauge stat rows, summary cards
   ----------------------------------------------------------
   Populated once per processed file from the full-file backend
   response (fullData) and the file-level summary (info), both
   already computed by JS/hrv.js's processFile(). No new math —
   this only formats numbers that already exist.
   ====================================================== */
function formatDuration(totalSeconds){
    var m = Math.floor(totalSeconds / 60), s = totalSeconds % 60;
    return m > 0 ? (m + 'm ' + s + 's') : (s + 's');
}

function updateDashboardStats(fullData, info, fileName){
    var set = function(id, text){ var el = document.getElementById(id); if(el) el.textContent = text; };

    set('chip-duration', formatDuration(info.duration));
    set('chip-beats',    String(info.beatCount));
    set('chip-windows',  String(info.nWindows));
    set('chip-session',  fileName + ' — lnRMSSD=' + fullData.ln_rmssd.toFixed(2) + ', CS=' + fullData.cs.toFixed(2));

    set('stat-rr-lnrmssd', fullData.ln_rmssd.toFixed(2));
    set('stat-tilt-lf',    (fullData.results.lf * 1e6).toFixed(1) + ' µs²');
    set('stat-tilt-hf',    (fullData.results.hf * 1e6).toFixed(1) + ' µs²');
    set('stat-coherence-freq',  fullData.peak_freq.toFixed(3) + ' Hz');
    set('stat-coherence-sharp', typeof fullData.peak_sharpness === 'number' ? fullData.peak_sharpness.toFixed(1) + '×' : '—');

    set('sum-recording',     info.beatCount + ' beats');
    set('sum-recording-sub', formatDuration(info.duration) + ' · ' + info.nWindows + ' windows');
    set('sum-respiration',   (fullData.peak_freq * 60).toFixed(1) + ' /min');
    set('sum-resonance',     fullData.peak_freq.toFixed(3) + ' Hz');

    /* Reads the state name updateSpectralStrip() just wrote, so the
       summary card always agrees with the Spectral Strip panel. */
    var stateEl = document.getElementById('ss-state-name');
    set('sum-resonance-sub', (stateEl && stateEl.textContent !== '—') ? stateEl.textContent + ' state' : 'Individual target zone');
}

/* ---------- Init ---------- */
window.addEventListener('DOMContentLoaded', function(){
    initGaugeArcs();
    setView('dashboard');
    initSpectralStrip();
    buildWheelTiles();
});

/* ---------- Backend Integration ----------
 *
 * async function fetchReadings() {
 *     const res  = await fetch('/api/cardio/latest');
 *     const data = await res.json();
 *     feedValue('gauge-rr',        data.rrFlexibility);
 *     feedValue('gauge-tilt',      data.autonomicTilt);
 *     feedValue('gauge-coherence', data.coherence);
 * }
 *
 * window.addEventListener('DOMContentLoaded', fetchReadings);
 *
 * (Prediction Load / Breath Coupling / Recovery Speed / Upright Tolerance
 * are shelved — see JS/derelict-wheels.js for their feed lines.)
 * ----------------------------------------- */
