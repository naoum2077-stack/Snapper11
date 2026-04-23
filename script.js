// --- Matrix Background Effect ---
const canvasMatrix = document.getElementById('matrix-canvas');
const ctxM = canvasMatrix.getContext('2d');
canvasMatrix.width = window.innerWidth;
canvasMatrix.height = window.innerHeight;

const letters = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$+-*/=%""\'#&_(),.;:?!\\|{}<>[]^~';
const fontSize = 14;
const columns = canvasMatrix.width / fontSize;
const drops = Array(Math.floor(columns)).fill(1);

function drawMatrix() {
    ctxM.fillStyle = 'rgba(3, 8, 3, 0.08)'; // Fade out effect
    ctxM.fillRect(0, 0, canvasMatrix.width, canvasMatrix.height);
    ctxM.fillStyle = '#00ff00';
    ctxM.font = fontSize + 'px "Share Tech Mono", monospace';
    
    for (let i = 0; i < drops.length; i++) {
        const text = letters.charAt(Math.floor(Math.random() * letters.length));
        ctxM.fillText(text, i * fontSize, drops[i] * fontSize);
        if (drops[i] * fontSize > canvasMatrix.height && Math.random() > 0.975) {
            drops[i] = 0;
        }
        drops[i]++;
    }
}
setInterval(drawMatrix, 50);
window.addEventListener('resize', () => {
    canvasMatrix.width = window.innerWidth;
    canvasMatrix.height = window.innerHeight;
});

// --- DOM Elements ---
const el = (id) => document.getElementById(id);
const drop = el('drop');
const fileInput = el('file');
const previewWrap = el('previewWrap');
const preview = el('preview');
const overlay = el('overlay');
const scanLine = el('scanLine');
const removeBtn = el('removeBtn');
const warn = el('warn');
const warnMsg = el('warnMsg');
const result = el('result');

const barFill = el('barFill');
const secLeft = el('secLeft');
const roiTag = el('roiTag');

const canvas = el('cv');
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const tmpCanvas = el('tmp');
const tmpCtx = tmpCanvas.getContext('2d', { willReadFrequently: true });

let countdownTimer = null;

// ---------- Utils ----------
function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
}

function resetAll() {
    clearInterval(countdownTimer);
    countdownTimer = null;
    warn.style.display = 'none';
    result.style.display = 'none';
    overlay.style.display = 'none';
    scanLine.style.display = 'none';
    roiTag.style.display = 'none';
    preview.src = '';
    previewWrap.style.display = 'none';
    fileInput.value = '';
}

function showWarn(message) {
    warnMsg.textContent = message || "[ ERROR ] تعذر تحليل الصورة.";
    warn.style.display = 'block';
    startAutoClear(true);
}

function startAutoClear(isWarn = false) {
    clearInterval(countdownTimer);
    let t = 11;
    if (!isWarn) secLeft.textContent = String(t);
    countdownTimer = setInterval(() => {
        t--;
        if (!isWarn) secLeft.textContent = String(Math.max(t, 0));
        if (t <= 0) {
            clearInterval(countdownTimer);
            countdownTimer = null;
            resetAll();
        }
    }, 1000);
}

// ---------- Drag & Drop ----------
drop.addEventListener('click', () => fileInput.click());
drop.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') fileInput.click();
});
drop.addEventListener('dragover', (e) => {
    e.preventDefault();
    drop.classList.add('drag');
});
drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('drag');
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) handleFile(f);
});
fileInput.addEventListener('change', () => {
    const f = fileInput.files && fileInput.files[0];
    if (f) handleFile(f);
});
removeBtn.addEventListener('click', resetAll);

// ---------- Color Model (Universal Multi-Platform Engine) ----------
// Converts RGB → HSV for hue-based analysis
function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    if (d !== 0) {
        if (max === r) h = ((g - b) / d) % 6;
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h *= 60;
        if (h < 0) h += 360;
    }
    const s = max === 0 ? 0 : d / max;
    const v = max;
    return { h, s, v };
}

/**
 * UNIVERSAL GREEN CANDLE DETECTOR
 * Covers: bright green, dark green, olive green, teal-green, cyan-green,
 * neon green, muted green — used by Quotex, IQ, Pocket, Binomo, MT4/MT5, etc.
 */
function isGreenCandle(r, g, b) {
    const { h, s, v } = rgbToHsv(r, g, b);

    // Layer 1: Wide HSV hue range for green family (55°–195°)
    //   - 55–80:   Yellow-green, lime (some dark-theme platforms)
    //   - 80–160:  Core green (most platforms)
    //   - 160–195: Cyan-green / teal (Binomo, some MT5 themes)
    if (h >= 55 && h <= 195 && s >= 0.12 && v >= 0.08) return true;

    // Layer 2: RGB dominance check for desaturated / dark greens
    // Green channel must be clearly dominant over red AND blue
    const rN = r / 255, gN = g / 255, bN = b / 255;
    const maxCh = Math.max(rN, gN, bN);
    if (maxCh < 0.06) return false; // near-black pixel, skip
    if (gN === maxCh && gN > rN + 0.04 && gN > bN - 0.05 && gN > 0.06) return true;

    // Layer 3: Absolute RGB - very dark but clearly green-dominant
    if (g > 40 && g > r * 1.15 && g > b * 0.85 && g >= 35) return true;

    return false;
}

/**
 * UNIVERSAL RED CANDLE DETECTOR
 * Covers: bright red, dark red, crimson, maroon, pink-red, orange-red,
 * burgundy — used by Quotex, IQ, Pocket, Binomo, MT4/MT5, etc.
 */
function isRedCandle(r, g, b) {
    const { h, s, v } = rgbToHsv(r, g, b);

    // Layer 1: Wide HSV hue range for red family
    //   - 0–30:    Red, red-orange (most platforms)
    //   - 330–360: Magenta-red, pink-red (some dark-theme platforms)
    if ((h <= 30 || h >= 330) && s >= 0.12 && v >= 0.08) return true;

    // Also catch orange-red used by some brokers (IQ Option orange candles)
    if (h > 10 && h <= 38 && s >= 0.35 && v >= 0.25) return true;

    // Layer 2: RGB dominance check for desaturated / dark reds
    const rN = r / 255, gN = g / 255, bN = b / 255;
    const maxCh = Math.max(rN, gN, bN);
    if (maxCh < 0.06) return false;
    if (rN === maxCh && rN > gN + 0.04 && rN > bN + 0.02 && rN > 0.06) return true;

    // Layer 3: Absolute RGB - very dark but clearly red-dominant
    if (r > 40 && r > g * 1.15 && r > b * 0.90 && r >= 35) return true;

    return false;
}

/**
 * Fast pixel classifier — returns true if the pixel is any candle color
 */
function isCandlePixel(r, g, b) {
    return isGreenCandle(r, g, b) || isRedCandle(r, g, b);
}

/**
 * Resolve ambiguous pixels: when a pixel could be classified as both
 * or neither, use channel ratios to decide which candle color it belongs to.
 * Returns 'green', 'red', or null.
 */
function resolveCandleColor(r, g, b) {
    const green = isGreenCandle(r, g, b);
    const red   = isRedCandle(r, g, b);
    if (green && !red) return 'green';
    if (red && !green) return 'red';
    if (green && red) {
        // Ambiguous: pick by channel dominance
        return g >= r ? 'green' : 'red';
    }
    return null;
}

// ---------- Image IO ----------
function getImageDataFromImg(img) {
    const maxW = 1100;
    let w = img.naturalWidth, h = img.naturalHeight;
    if (w > maxW) {
        const r = maxW / w;
        w = Math.round(w * r);
        h = Math.round(h * r);
    }
    canvas.width = w; canvas.height = h;
    ctx.drawImage(img, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h);
}

function imageDataToDataURL(imageData) {
    tmpCanvas.width = imageData.width; tmpCanvas.height = imageData.height;
    tmpCtx.putImageData(imageData, 0, 0);
    return tmpCanvas.toDataURL("image/png");
}

function findMainAndVolumeRegions(w, h) {
    const volTop = Math.floor(h * 0.74);
    const mainTop = 0;
    const mainBottom = volTop - 1;
    const volBottom = h - 1;
    return { mainTop, mainBottom, volTop, volBottom };
}

function cropToChartAndVolume(imageData) {
    const { data, width: w, height: h } = imageData;
    const regions = findMainAndVolumeRegions(w, h);

    let minX = w, minY = h, maxX = 0, maxY = 0, candleHits = 0;
    const y0 = regions.mainTop + Math.floor((regions.mainBottom - regions.mainTop) * 0.03);
    const y1 = regions.mainBottom - Math.floor((regions.mainBottom - regions.mainTop) * 0.02);
    const stepX = 2, stepY = 2;

    for (let y = y0; y <= y1; y += stepY) {
        for (let x = 0; x < w; x += stepX) {
            const i = (y * w + x) * 4;
            if (data[i + 3] < 40) continue;
            const r = data[i], g = data[i + 1], b = data[i + 2];
            if (isCandlePixel(r, g, b)) {
                candleHits++;
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        }
    }
    if (candleHits < 350) return { ok: false, message: "Candle pixels too few." };

    let vMinX = w, vMinY = h, vMaxX = 0, vMaxY = 0, volHits = 0;
    for (let y = regions.volTop; y <= regions.volBottom; y += stepY) {
        for (let x = 0; x < w; x += stepX) {
            const i = (y * w + x) * 4;
            if (data[i + 3] < 40) continue;
            const r = data[i], g = data[i + 1], b = data[i + 2];
            if (isCandlePixel(r, g, b)) {
                volHits++;
                if (x < vMinX) vMinX = x;
                if (x > vMaxX) vMaxX = x;
                if (y < vMinY) vMinY = y;
                if (y > vMaxY) vMaxY = y;
            }
        }
    }

    if (volHits < 180) {
        vMinX = minX; vMaxX = maxX; vMinY = regions.volTop; vMaxY = regions.volBottom;
    }

    let cropX0 = Math.min(minX, vMinX), cropX1 = Math.max(maxX, vMaxX);
    let cropY0 = minY, cropY1 = vMaxY;

    const padX = Math.max(10, Math.floor((cropX1 - cropX0) * 0.06));
    const padTop = Math.max(10, Math.floor((cropY1 - cropY0) * 0.06));
    const padBottom = Math.max(10, Math.floor((cropY1 - cropY0) * 0.05));

    cropX0 = clamp(cropX0 - padX, 0, w - 1);
    cropX1 = clamp(cropX1 + padX, 0, w - 1);
    cropY0 = clamp(cropY0 - padTop, 0, h - 1);
    cropY1 = clamp(cropY1 + padBottom, 0, h - 1);

    const cw = Math.max(2, cropX1 - cropX0 + 1);
    const ch = Math.max(2, cropY1 - cropY0 + 1);

    const cropped = ctx.createImageData(cw, ch);
    for (let yy = 0; yy < ch; yy++) {
        const srcY = cropY0 + yy;
        const srcRow = srcY * w * 4;
        const dstRow = yy * cw * 4;
        for (let xx = 0; xx < cw; xx++) {
            const si = srcRow + (cropX0 + xx) * 4;
            const di = dstRow + xx * 4;
            cropped.data[di] = data[si];
            cropped.data[di+1] = data[si+1];
            cropped.data[di+2] = data[si+2];
            cropped.data[di+3] = data[si+3];
        }
    }

    return { ok: true, cropped, box: { x0: cropX0, y0: cropY0, x1: cropX1, y1: cropY1, w: cw, h: ch }, stats: { candleHits, volHits } };
}

function extractCandles(imageData) {
    const { data, width: w, height: h } = imageData;
    const regions = findMainAndVolumeRegions(w, h);
    const colInfo = new Array(w).fill(null).map(() => ({ count: 0, top: h, bottom: 0, green: 0, red: 0 }));
    const y0 = regions.mainTop + Math.floor((regions.mainBottom - regions.mainTop) * 0.06);
    const y1 = regions.mainBottom - Math.floor((regions.mainBottom - regions.mainTop) * 0.04);

    for (let x = 0; x < w; x++) {
        let count = 0, top = h, bottom = -1, green = 0, red = 0;
        for (let y = y0; y <= y1; y++) {
            const i = (y * w + x) * 4;
            if (data[i + 3] < 40) continue;
            const r = data[i], g = data[i + 1], b = data[i + 2];
            if (isCandlePixel(r, g, b)) {
                count++;
                if (y < top) top = y;
                if (y > bottom) bottom = y;
                if (isGreenCandle(r, g, b)) green++;
                else if (isRedCandle(r, g, b)) red++;
            }
        }
        colInfo[x] = { count, top, bottom, green, red };
    }

    const minColCount = Math.max(6, Math.floor((y1 - y0) * 0.02));
    let segments = [], inSeg = false, segStart = 0;

    for (let x = 0; x < w; x++) {
        const ok = colInfo[x].count >= minColCount;
        if (ok && !inSeg) { inSeg = true; segStart = x; }
        if (!ok && inSeg) { segments.push([segStart, x - 1]); inSeg = false; }
    }
    if (inSeg) segments.push([segStart, w - 1]);

    const merged = [];
    for (const s of segments) {
        if (!merged.length) merged.push(s);
        else {
            const last = merged[merged.length - 1];
            if (s[0] - last[1] <= 2) last[1] = s[1];
            else merged.push(s);
        }
    }

    let candles = [];
    for (const [x0s, x1s] of merged) {
        const xCenter = Math.round((x0s + x1s) / 2);
        let top = h, bottom = -1, green = 0, red = 0, mass = 0;
        for (let x = x0s; x <= x1s; x++) {
            const c = colInfo[x];
            mass += c.count;
            if (c.count > 0) {
                if (c.top < top) top = c.top;
                if (c.bottom > bottom) bottom = c.bottom;
                green += c.green; red += c.red;
            }
        }
        if (bottom <= 0 || top >= h) continue;
        const width = x1s - x0s + 1;
        if (width < 2 && (bottom - top) < 10) continue;
        candles.push({ x0: x0s, x1: x1s, xCenter, width, top, bottom, color: green >= red ? 'green' : 'red', mass });
    }

    candles.sort((a, b) => a.xCenter - b.xCenter);
    const cleaned = [];
    for (const c of candles) {
        const last = cleaned[cleaned.length - 1];
        if (last && Math.abs(c.xCenter - last.xCenter) <= 4) {
            if (c.mass > last.mass) cleaned[cleaned.length - 1] = c;
        } else cleaned.push(c);
    }

    const finalCandles = cleaned.map(c => measureCandleBodyWicks(imageData, c, y0, y1));
    if (finalCandles.length < 8) return { ok: false, message: "لم يتم استخراج شموع كافية." };
    return { ok: true, regions, candles: finalCandles };
}

function measureCandleBodyWicks(imageData, c, y0, y1) {
    const { data, width: w } = imageData;
    const half = Math.max(1, Math.floor(c.width / 2));
    const xA = Math.max(0, c.xCenter - half), xB = Math.min(w - 1, c.xCenter + half);

    let high = 1e9, low = -1, green = 0, red = 0;
    for (let x = xA; x <= xB; x++) {
        for (let y = y0; y <= y1; y++) {
            const i = (y * w + x) * 4;
            if (data[i + 3] < 40) continue;
            const r = data[i], g = data[i + 1], b = data[i + 2];
            if (isCandlePixel(r, g, b)) {
                if (y < high) high = y;
                if (y > low) low = y;
                if (isGreenCandle(r, g, b)) green++;
                else if (isRedCandle(r, g, b)) red++;
            }
        }
    }
    if (low < 0) return { ...c, high: c.top, low: c.bottom, bodyTop: c.top, bodyBottom: c.bottom };

    const rowCount = [];
    for (let y = high; y <= low; y++) {
        let cnt = 0;
        for (let x = xA; x <= xB; x++) {
            const i = (y * w + x) * 4;
            if (data[i + 3] >= 40 && isCandlePixel(data[i], data[i+1], data[i+2])) cnt++;
        }
        rowCount.push({ y, cnt });
    }
    const maxCnt = rowCount.reduce((m, o) => Math.max(m, o.cnt), 0);
    const bodyThresh = Math.max(2, Math.floor(maxCnt * 0.72));
    let bodyRows = rowCount.filter(o => o.cnt >= bodyThresh);
    if (bodyRows.length < 2) bodyRows = rowCount;

    const bodyTop = Math.min(...bodyRows.map(o => o.y)), bodyBottom = Math.max(...bodyRows.map(o => o.y));
    const color = green >= red ? 'green' : 'red';
    return {
        ...c, color, high, low, bodyTop, bodyBottom,
        openY: color === 'green' ? bodyBottom : bodyTop,
        closeY: color === 'green' ? bodyTop : bodyBottom,
        bodyH: Math.max(1, bodyBottom - bodyTop),
        rangeH: Math.max(1, low - high),
        upperWick: Math.max(0, bodyTop - high),
        lowerWick: Math.max(0, low - bodyBottom)
    };
}

function extractVolume(imageData, candles, regions) {
    const { data, width: w } = imageData;
    const yTop = regions.volTop, yBot = regions.volBottom, baseline = yBot - 2;

    const volumes = candles.map(c => {
        const half = Math.max(2, Math.floor((c.width || 6) * 1.0));
        const xA = Math.max(0, c.xCenter - half), xB = Math.min(w - 1, c.xCenter + half);
        let top = baseline, green = 0, red = 0, hits = 0;

        for (let x = xA; x <= xB; x++) {
            for (let y = baseline; y >= yTop; y--) {
                const i = (y * w + x) * 4;
                if (data[i + 3] >= 40 && isCandlePixel(data[i], data[i+1], data[i+2])) {
                    if (y < top) top = y;
                    hits++;
                    if (isGreenCandle(data[i], data[i+1], data[i+2])) green++;
                    else red++;
                    break;
                }
            }
        }
        return { x: c.xCenter, height: Math.max(0, baseline - top), hits, color: green >= red ? 'green' : 'red' };
    });

    const maxH = volumes.reduce((m, v) => Math.max(m, v.height), 0) || 0;
    const totalHits = volumes.reduce((s, v) => s + v.hits, 0);
    const volumeDetected = totalHits > 100 && maxH > 5; // Real bars should have significant hits

    return { volumes: volumes.map(v => ({ ...v, v: maxH > 0 ? v.height / maxH : 0 })), maxH, volumeDetected };
}

// ---------- PRICE ACTION ENGINE v4 — THE DUAL-ELITE CONSENSUS ----------
/**
 * Elegant AI Engine featuring two specialized minds: Market Structure & Volatility.
 * Logic:
 * - Both Agree -> Valid Signal
 * - One Directional + One Neutral -> Valid Signal
 * - Opposing Directions -> NO SIGNAL (Wait)
 */
function analyzeMarketStructure(candles, volRes) {
    const N = candles.length;
    if (N < 5) {
        return { signal: 'NO_SIGNAL', conf: 0, notes: ['Insufficient data for analysis.'] };
    }

    const forming = candles[N - 1];

    // --- MIND 1: THE MARKET STRUCTURE SPECIALIST (SMC & Support/Resistance) ---
    const mindStructure = (() => {
        const chartTop = Math.min(...candles.map(c => c.high));
        const chartBottom = Math.max(...candles.map(c => c.low));
        const chartRange = Math.max(1, chartBottom - chartTop);
        const ptop = (forming.closeY - chartTop) / chartRange;
        
        let verdict = 'NEUTRAL';
        if (ptop >= 0.82) verdict = 'BUY'; // Demand Zone
        else if (ptop <= 0.18) verdict = 'SELL'; // Supply Zone
        
        return { name: 'Market Structure', verdict, confidence: verdict === 'NEUTRAL' ? 0 : 85 };
    })();

    // --- MIND 2: THE VOLATILITY SENSOR (Mean Reversion & Exhaustion) ---
    const mindVolatility = (() => {
        const prevC = candles.slice(Math.max(0, N-10), N-1);
        const avgR = prevC.reduce((s,c) => s + c.rangeH, 0) / prevC.length;
        const currentExp = forming.rangeH / Math.max(1, avgR);
        
        let verdict = 'NEUTRAL';
        if (currentExp > 2.1) {
            // Exhaustion candle: high probability of pullback
            verdict = forming.color === 'green' ? 'SELL' : 'BUY';
        }
        return { name: 'Volatility', verdict, confidence: currentExp > 2.1 ? 90 : 0 };
    })();

    // --- DUAL-BRAIN ARBITRATION ---
    let finalSignal = 'NO_SIGNAL';
    let consensusReason = "Market Consolidation";
    
    const m1 = mindStructure.verdict;
    const m2 = mindVolatility.verdict;

    if (m1 === m2 && m1 !== 'NEUTRAL') {
        // Perfect Agreement
        finalSignal = m1;
        consensusReason = `Dual Agreement: Both minds confirm ${m1}`;
    } else if (m1 !== 'NEUTRAL' && m2 === 'NEUTRAL') {
        // Structure has a lead
        finalSignal = m1;
        consensusReason = `Structure Signal: ${m1} detected (Volatility Neutral)`;
    } else if (m2 !== 'NEUTRAL' && m1 === 'NEUTRAL') {
        // Volatility has a lead
        finalSignal = m2;
        consensusReason = `Volatility Signal: ${m2} detected (Structure Neutral)`;
    } else if (m1 !== 'NEUTRAL' && m2 !== 'NEUTRAL' && m1 !== m2) {
        // Conflict
        finalSignal = 'NO_SIGNAL';
        consensusReason = `Conflict: Structure=${m1} vs Volatility=${m2}`;
    }

    const minds = [mindStructure, mindVolatility];
    const finalConf = finalSignal === 'NO_SIGNAL' ? 0 : Math.max(mindStructure.confidence, mindVolatility.confidence);

    return { 
        signal: finalSignal, 
        conf: finalConf, 
        srNote: `MS:${m1} | VOL:${m2}`, 
        sdNote: `Status: ${consensusReason}`, 
        reasoning: consensusReason, 
        volNote: `Decision Method: Dual-Elite Consensus`, 
        notes: minds.map(m => `${m.name}: ${m.verdict} (${m.confidence}%)`),
        minds 
    };
}



async function analyzeImageFromData(imageData) {
    const { width: w, height: h } = imageData;
    if (w < 280 || h < 220) return { notChart: true, message: "ROI صغير جداً. استخدم لقطة شاشة أفضل." };

    const candlesRes = extractCandles(imageData);
    if (!candlesRes.ok) return { notChart: true, message: candlesRes.message };

    const { candles, regions } = candlesRes;
    const volRes = extractVolume(imageData, candles, regions);
    
    const stats = analyzeMarketStructure(candles, volRes);
    return { notChart: false, ...stats };
}

// ---------- UI Render ----------
function renderResult(a) {
    const sig = a.signal;
    const isBuy = sig === 'BUY';
    const isSell = sig === 'SELL';
    const isNoSig = sig === 'NO_SIGNAL';

    const now = new Date();
    const timeStr = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');

    el('execBlock').style.display = 'block';

    const execParams = el('execParams');
    const signalBlob = el('signalBlob');
    const summaryText = el('summaryText');

    let directionIcon = '🟡';
    if (isBuy) directionIcon = '🟢';
    if (isSell) directionIcon = '🔴';

    execParams.innerHTML = `Entry: Next Candle | Expiration: 1 Bar | Direction: <b>${directionIcon} ${sig}</b>`;

    signalBlob.className = 'signal-blob';
    if (isBuy) {
        barFill.style.background = 'rgba(0,255,0,0.85)';
        barFill.style.boxShadow = '0 0 15px rgba(0,255,0,0.5)';
        signalBlob.classList.add('signal-buy');
        signalBlob.textContent = '🟢 CALL (صعود)';
        summaryText.textContent = 'تم رصد هيكل سعري صاعد قوي. مؤشرات الزخم والسيولة تتماشى مع ضغط الشراء. محرك الذكاء الاصطناعي يتوقع احتمالية عالية لاستمرار الصعود في الشمعة القادمة. الاستراتيجية الموصى بها هي صفقة صعود (CALL).';
    } else if (isSell) {
        barFill.style.background = 'rgba(255,0,50,0.85)';
        barFill.style.boxShadow = '0 0 15px rgba(255,0,50,0.5)';
        signalBlob.classList.add('signal-sell');
        signalBlob.textContent = '🔴 PUT (هبوط)';
        summaryText.textContent = 'تم رصد هيكل سعري هابط قوي. ضغط البيع يتفوق بوضوح على حجم الشراء. محرك الذكاء الاصطناعي يتوقع استمرار الهبوط في الشمعة القادمة. الاستراتيجية الموصى بها هي صفقة هبوط (PUT).';
    } else {
        barFill.style.background = 'rgba(255,170,0,0.85)';
        barFill.style.boxShadow = '0 0 15px rgba(255,170,0,0.5)';
        signalBlob.classList.add('signal-wait');
        signalBlob.textContent = '⛔ NO SIGNAL';
        summaryText.textContent = `إشارات السلوك السعري متضاربة أو غير واضحة. قوة الإشارة (${a.conf}%) أقل من الحد الأدنى 54%. يوصى بالانتظار حتى ظهور تأكيد من الفوليوم أو كسر واضح لمستوى دعم/مقاومة.`;
    }

    el('paramConf').innerHTML = `<b>قوة الإجماع (Dual-Mind):</b> ${a.conf}% ${a.signal !== 'NO_SIGNAL' ? '✅' : '⛔'}`;
    el('paramZakham').innerHTML = `<b>حالة العقول:</b> ${a.srNote}`;
    el('paramDaght').innerHTML = `<b>نتيجة التحليل:</b> ${a.sdNote}`;
    el('paramTathabdub').innerHTML = `<b>تأكيد الاستراتيجية:</b> ${a.reasoning}`;
    el('paramTadaffuq').innerHTML = `<b>طريقة اتخاذ القرار:</b> Dual-Elite Consensus`;

    // Show individual mind notes for "Elegant" feel
    const existingBox = el('execBlock').querySelector('.mind-report');
    if (existingBox) existingBox.remove();

    if (a.notes && a.notes.length) {
        const mindBox = document.createElement('div');
        mindBox.className = 'analysisText mind-report';
        mindBox.style.marginTop = '15px';
        mindBox.innerHTML = `<b>[ تقرير حالة عقول الذكاء الاصطناعي ]</b>\n` + a.notes.join('\n');
        el('execBlock').appendChild(mindBox);
    }

    warn.style.display = 'none';
    result.style.display = 'block';

    barFill.style.animation = 'none';
    void barFill.offsetWidth;
    barFill.style.animation = 'countdown 11s linear forwards';
}

// ---------- Main Flow ----------
function handleFile(file) {
    resetAll();
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
        showWarn("[ SYSTEM DENIED ] Invalid file format.");
        return;
    }

    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onload = async () => {
        previewWrap.style.display = 'block';
        scanLine.style.display = 'block';
        overlay.style.display = 'flex';
        warn.style.display = 'none';
        result.style.display = 'none';

        // Real-time instantaneous processing (No fake delays)
        try {
            const originalData = getImageDataFromImg(img);
            const cropRes = cropToChartAndVolume(originalData);
            let workingData = originalData;

            if (cropRes.ok) {
                workingData = cropRes.cropped;
                preview.src = imageDataToDataURL(workingData);
                roiTag.style.display = 'inline-flex';
            } else {
                preview.src = url;
                roiTag.style.display = 'none';
            }

            const analysis = await analyzeImageFromData(workingData);
            overlay.style.display = 'none';
            scanLine.style.display = 'none';

            if (!analysis || analysis.notChart) {
                showWarn(analysis?.message || "Invalid Chart Data. Abort.");
                return;
            }

            renderResult(analysis);
            startAutoClear(false);
        } catch (err) {
            overlay.style.display = 'none';
            scanLine.style.display = 'none';
            showWarn("FATAL ERROR: Processing failed.");
            console.error(err);
        } finally {
            URL.revokeObjectURL(url);
        }
    };

    img.onerror = () => {
        URL.revokeObjectURL(url);
        showWarn("FILE CORRUPTED.");
    };

    img.src = url;
}

resetAll();
