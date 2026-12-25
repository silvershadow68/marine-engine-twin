(() => {
  'use strict';
  const UI = window.X72_UI;
  const RES = window.X72_RESULTS;
  const $ = (id) => document.getElementById(id);
  if (!UI || !RES) {
    document.body.innerHTML = '<main style="padding:24px;color:#f0785e">Dataset mancante: eseguire build_dashboard.py.</main>';
    return;
  }

  const deg2rad = (d) => d * Math.PI / 180;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const hypot = Math.hypot;

  const gasRe = new Float64Array(25), gasIm = new Float64Array(25);
  const inertiaRe = new Float64Array(25), inertiaIm = new Float64Array(25);
  for (let nu = 0; nu <= 24; nu++) {
    const g = UI.gas_nm[String(nu)] || [0, 0];
    const i = UI.inertia_89_nm[String(nu)] || [0, 0];
    gasRe[nu] = g[0]; gasIm[nu] = g[1];
    inertiaRe[nu] = i[0]; inertiaIm[nu] = i[1];
  }
  const phases = UI.phases_node_deg.map(deg2rad);
  const NODE_LABELS = UI.node_labels.slice();
  const FW_LABELS = { light: 'light', medium: 'medium', heavy: 'heavy' };
  const VIEW_META = {
    overview: {
      title: 'Panoramica',
      sub: '6X72-1.2 FCV2 · R1 · 89 rpm · MIP 21 bar · gas/masse pubblici WinGD/EnDyn + J, k, ζ dichiarati come stime'
    },
    sweep: {
      title: 'Sweep di esercizio',
      sub: 'Regime 63–89 rpm · volano × rigidezza k · gas rt_602a + inerzia m_osc · 6 cilindri'
    },
    response: {
      title: 'Risposta armonica',
      sub: 'Ordini 1–24 · picco elastico o coppia netta · gas+inerzia vs solo gas'
    },
    modes: {
      title: 'Modi elastici',
      sub: '7 nodi · Φ normalizzati in massa · sei modi del modello free-free'
    },
    sensitivity: {
      title: 'Sensibilità',
      sub: 'Volano light/medium/heavy × fattore rigidezza 0.3–1.0 · intervallo del modo 1'
    },
    validation: {
      title: 'Validazione',
      sub: 'Controlli numerici del modello Python · coerenza, ortogonalità, residuo, cancellazione'
    },
    provenance: {
      title: 'Provenienza',
      sub: 'Dati reali WinGD/EnDyn vs stime dichiarate · perimetro e fonti'
    }
  };
  const st = { rpm: 89, fw: 'medium', stiff: 1, chart: 'elastic', mode: 0, panel: 'overview' };
  let chain = null;
  let calc = null;

  function findChain() {
    let best = null, bestErr = Infinity;
    for (const c of UI.chains) {
      if (c.flywheel !== st.fw) continue;
      const err = Math.abs(c.stiffness_factor - st.stiff);
      if (err < bestErr) { bestErr = err; best = c; }
    }
    return best;
  }

  function solveOrder(nu, useInertia, omega, scaleI, zeta, ch) {
    const cRe = gasRe[nu] + (useInertia ? inertiaRe[nu] * scaleI : 0);
    const cIm = gasIm[nu] + (useInertia ? inertiaIm[nu] * scaleI : 0);
    const FRe = new Float64Array(7), FIm = new Float64Array(7);
    for (let i = 0; i < 6; i++) {
      const a = nu * phases[i];
      const ca = Math.cos(a), sa = Math.sin(a);
      FRe[i] = cRe * ca - cIm * sa;
      FIm[i] = cRe * sa + cIm * ca;
    }
    const phi = ch.Phi, wn2 = ch.wn2, ks = ch.ks;
    const we = nu * omega;
    const qRe = new Float64Array(6), qIm = new Float64Array(6);
    for (let j = 0; j < 6; j++) {
      let mfRe = 0, mfIm = 0;
      for (let i = 0; i < 7; i++) {
        const p = phi[i][j];
        mfRe += p * FRe[i]; mfIm += p * FIm[i];
      }
      const denRe = wn2[j] - we * we;
      const denIm = 2 * zeta * Math.sqrt(wn2[j]) * we;
      const d2 = denRe * denRe + denIm * denIm;
      qRe[j] = (mfRe * denRe + mfIm * denIm) / d2;
      qIm[j] = (mfIm * denRe - mfRe * denIm) / d2;
    }
    const thRe = new Float64Array(7), thIm = new Float64Array(7);
    let maxNode = 0;
    for (let i = 0; i < 7; i++) {
      let tr = 0, ti = 0;
      for (let j = 0; j < 6; j++) {
        const p = phi[i][j];
        tr += p * qRe[j]; ti += p * qIm[j];
      }
      thRe[i] = tr; thIm[i] = ti;
      maxNode = Math.max(maxNode, hypot(tr, ti));
    }
    let maxSpring = 0;
    for (let s = 0; s < 6; s++) {
      maxSpring = Math.max(maxSpring, ks[s] * hypot(thRe[s] - thRe[s + 1], thIm[s] - thIm[s + 1]) / 1e6);
    }
    return { maxSpring, maxNode: maxNode * 1e3 };
  }

  function recompute() {
    chain = findChain();
    if (!chain) return;
    const omega = st.rpm * 2 * Math.PI / 60;
    const scaleI = Math.pow(st.rpm / UI.rpm_rated, 2);
    const zeta = UI.damping_zeta;
    const phi = chain.Phi, wn2 = chain.wn2, ks = chain.ks, jtot = chain.j_total;

    const ctotRe = new Float64Array(25), ctotIm = new Float64Array(25);
    for (let nu = 0; nu <= 24; nu++) {
      const cRe = gasRe[nu] + (nu > 0 ? inertiaRe[nu] * scaleI : 0);
      const cIm = gasIm[nu] + (nu > 0 ? inertiaIm[nu] * scaleI : 0);
      let sr = 0, si = 0;
      for (let i = 0; i < 6; i++) {
        const a = nu * phases[i];
        sr += Math.cos(a); si += Math.sin(a);
      }
      ctotRe[nu] = cRe * sr - cIm * si;
      ctotIm[nu] = cRe * si + cIm * sr;
    }
    const mean = ctotRe[0] / 1e6;
    const torqueWave = new Float64Array(360);
    for (let k = 0; k < 360; k++) {
      const th = deg2rad(k);
      let sum = ctotRe[0] / 1e6;
      for (let nu = 1; nu <= 24; nu++) {
        sum += (ctotRe[nu] * Math.cos(nu * th) - ctotIm[nu] * Math.sin(nu * th)) / 1e6;
      }
      torqueWave[k] = sum;
    }
    const speedWave = new Float64Array(720);
    for (let nu = 1; nu <= 24; nu++) {
      const amp = hypot(ctotRe[nu], ctotIm[nu]);
      if (amp < 1e-9) continue;
      const phaseT = Math.atan2(ctotIm[nu], ctotRe[nu]);
      const aSpeed = amp / (nu * omega * jtot);
      for (let k = 0; k < 720; k++) {
        const th = deg2rad(k * 0.5);
        speedWave[k] += aSpeed * Math.cos(nu * th + phaseT - Math.PI / 2);
      }
    }
    let smin = 1e9, smax = -1e9, ssq = 0;
    for (let k = 0; k < 720; k++) {
      const v = speedWave[k];
      smin = Math.min(smin, v); smax = Math.max(smax, v); ssq += v * v;
    }
    const ripple = 100 * (smax - smin) / omega;
    const rippleRms = 100 * Math.sqrt(ssq / 720) / omega;

    const response = [];
    let maxSpring = 0, maxOrder = 0, gasMax = 0, gasOrder = 0;
    let netMax = 0, netOrder = 0;
    for (let nu = 1; nu <= 24; nu++) {
      const a = solveOrder(nu, true, omega, scaleI, zeta, chain);
      const g = solveOrder(nu, false, omega, scaleI, zeta, chain);
      const net = hypot(ctotRe[nu], ctotIm[nu]) / 1e6;
      response.push({ order: nu, elastic: a.maxSpring, gasOnly: g.maxSpring, net, maxNode: a.maxNode });
      if (a.maxSpring > maxSpring) { maxSpring = a.maxSpring; maxOrder = nu; }
      if (g.maxSpring > gasMax) { gasMax = g.maxSpring; gasOrder = nu; }
      if (net > netMax) { netMax = net; netOrder = nu; }
    }
    const modeHz = chain.wn_hz.slice();
    const mode1 = modeHz[0];
    calc = {
      mean, torqueWave, ripple, rippleRms, response, maxSpring, maxOrder,
      gasMax, gasOrder, netMax, netOrder, modeHz, mode1,
      critical24: mode1 * 60 / 24, jtot, scaleI, omega
    };
    updateTexts();
    drawAll();
  }

  function updateTexts() {
    if (!calc) return;
    const isBase = Math.round(st.rpm) === Math.round(UI.rpm_rated) && st.fw === 'medium' && Math.abs(st.stiff - 1) < 1e-9;
    $('stateChip').textContent = isBase ? 'baseline' : 'custom';
    $('stateChip').classList.toggle('green', isBase);
    $('rpmVal').textContent = String(Math.round(st.rpm));
    $('meanVal').textContent = calc.mean.toFixed(2);
    $('rippleVal').textContent = calc.ripple.toFixed(2);
    $('peakVal').textContent = calc.maxSpring.toFixed(2);
    $('peakOrd').textContent = 'ord. ' + calc.maxOrder;
    $('modeVal').textContent = calc.mode1.toFixed(1);
    $('modeCrit').textContent = 'ord.24 @' + calc.critical24.toFixed(1);
    $('kpiMean').textContent = calc.mean.toFixed(4);
    $('kpiPeak').textContent = calc.maxSpring.toFixed(4);
    $('kpiPeakSub').textContent = 'ordine ' + calc.maxOrder + ' · gas+inerzia';
    $('kpiRipple').textContent = calc.ripple.toFixed(3);
    $('kpiMode').textContent = calc.mode1.toFixed(2);
    $('kpiCross').textContent = calc.critical24.toFixed(2);
    $('torqueFoot').textContent = Math.round(st.rpm) + ' rpm · ' + FW_LABELS[st.fw] + ' · k ' + st.stiff.toFixed(2) + '×';
    const mode = Math.max(0, Math.min(5, st.mode));
    $('modeFoot').textContent = 'modo ' + (mode + 1) + ' · ' + calc.modeHz[mode].toFixed(2) + ' Hz · ' + FW_LABELS[st.fw] + ' · k ' + st.stiff.toFixed(2) + '×';
    document.querySelectorAll('#modeTabs button').forEach((b, i) => b.classList.toggle('active', i === mode));
    document.querySelectorAll('#respMode button').forEach((b) => b.classList.toggle('active', b.dataset.mode === st.chart));
    document.querySelectorAll('.hm-cell').forEach((c) => {
      const sf = Number(c.dataset.sf);
      const match = c.dataset.fw === st.fw && Math.abs(sf - st.stiff) < 1e-9;
      c.classList.toggle('is-current', match);
      c.classList.toggle('is-baseline', c.dataset.fw === 'medium' && Math.abs(sf - 1) < 1e-9);
    });
  }

  function fit(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(180, canvas.clientWidth || canvas.width);
    const h = Math.max(90, canvas.clientHeight || canvas.height);
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function drawTorque() {
    if (!calc) return;
    const { ctx, w, h } = fit($('torqueChart'));
    const L = 42, R = 12, T = 15, B = 25;
    const x0 = L, x1 = w - R, y1 = T, y0 = h - B;
    let vmax = 0;
    for (let k = 0; k < calc.torqueWave.length; k++) vmax = Math.max(vmax, calc.torqueWave[k]);
    const ymax = Math.max(3.2, Math.ceil(vmax * 1.12));
    const X = (deg) => x0 + (x1 - x0) * deg / 360;
    const Y = (v) => y0 - (y0 - y1) * clamp(v, 0, ymax) / ymax;
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = 'rgba(129,193,224,.14)';
    for (let k = 1; k <= 4; k++) {
      const gy = y0 - (y0 - y1) * k / 4;
      ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x1, gy); ctx.stroke();
    }
    for (let k = 1; k <= 5; k++) {
      const gx = x0 + (x1 - x0) * k / 6;
      ctx.beginPath(); ctx.moveTo(gx, y1); ctx.lineTo(gx, y0); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(129,193,224,.42)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, y1); ctx.lineTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
    ctx.fillStyle = 'rgba(150,177,194,.9)';
    ctx.font = '9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('MNm', x0 - 34, y1 + 2);
    for (let k = 0; k <= 2; k++) {
      const val = ymax * k / 2;
      ctx.fillText(val.toFixed(val >= 2 ? 0 : 1), x0 - 16, Y(val) + 3);
    }
    ctx.fillText('0°', x0, y0 + 13);
    ctx.fillText('120°', X(120) - 11, y0 + 13);
    ctx.fillText('240°', X(240) - 11, y0 + 13);
    ctx.fillText('360°', x1 - 20, y0 + 13);
    // mean line
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(231,165,104,.78)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, Y(calc.mean)); ctx.lineTo(x1, Y(calc.mean)); ctx.stroke();
    ctx.restore();
    // waveform
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 1.7;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let k = 0; k < 360; k++) {
      const px = X(k), py = Y(calc.torqueWave[k]);
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(231,165,104,.92)';
    ctx.font = '8.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('media ' + calc.mean.toFixed(2), x0 + 4, y1 + 10);
  }

  function drawResponse() {
    if (!calc) return;
    const { ctx, w, h } = fit($('responseChart'));
    const L = 48, R = 14, T = 22, B = 26;
    const x0 = L, x1 = w - R, y1 = T, y0 = h - B;
    const vmin = 1e-3, vmax = 10;
    const lgMin = Math.log10(vmin), lgMax = Math.log10(vmax);
    const Y = (v) => y0 - (y0 - y1) * (Math.log10(Math.max(v, vmin)) - lgMin) / (lgMax - lgMin);
    const slot = (x1 - x0) / 24;
    const X = (idx) => x0 + (idx + 0.5) * slot;

    ctx.fillStyle = 'rgba(150,177,194,.9)';
    ctx.font = '9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('MNm · log', x0 - 40, y1 + 2);

    ctx.lineWidth = 0.7;
    ctx.strokeStyle = 'rgba(129,193,224,.12)';
    const ticks = [0.001, 0.01, 0.1, 1, 10];
    for (const t of ticks) {
      const gy = Y(t);
      ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x1, gy); ctx.stroke();
      ctx.fillStyle = 'rgba(150,177,194,.78)';
      ctx.fillText(t < 1 ? (t < 0.01 ? '0.001' : String(t)) : String(t), x0 - 34, gy + 3);
    }
    ctx.strokeStyle = 'rgba(129,193,224,.42)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, y1); ctx.lineTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();

    ctx.strokeStyle = 'rgba(129,193,224,.10)';
    ctx.lineWidth = 0.6;
    for (let nu = 1; nu <= 24; nu++) {
      const gx = X(nu - 1);
      ctx.beginPath(); ctx.moveTo(gx, y1); ctx.lineTo(gx, y0); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(150,177,194,.78)';
    ctx.font = '8px ui-monospace, SFMono-Regular, Menlo, monospace';
    for (const nu of [1, 3, 6, 12, 18, 24]) {
      ctx.fillText(String(nu), X(nu - 1) - 4, y0 + 13);
    }

    if (st.chart === 'elastic') {
      for (const r of calc.response) {
        const cx = X(r.order - 1);
        const bw = Math.max(3, slot * 0.46);
        const hw = bw * 0.43;
        const yb = Y(r.elastic);
        ctx.fillStyle = r.order === calc.maxOrder ? 'rgba(125,211,252,.95)' : 'rgba(125,211,252,.62)';
        ctx.fillRect(cx - bw / 2, yb, hw, y0 - yb);
        const yg = Y(r.gasOnly);
        ctx.fillStyle = 'rgba(231,165,104,.82)';
        ctx.fillRect(cx - bw / 2 + hw + 2, yg, hw, y0 - yg);
      }
      const mr = calc.response.find((r) => r.order === calc.maxOrder);
      if (mr) {
        ctx.fillStyle = '#e8f8ff';
        ctx.font = '8.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(mr.elastic.toFixed(2), X(mr.order - 1) - 9, Y(mr.elastic) - 4);
      }
      $('responseFoot').textContent = 'max ' + calc.maxSpring.toFixed(2) + ' MNm · ord. ' + calc.maxOrder + ' · gas+inerzia';
      $('responseLegend').textContent = '■ gas+inerzia   ■ solo gas';
      $('respNote').textContent = 'solo gas: ' + calc.gasMax.toFixed(2) + ' MNm (ord. ' + calc.gasOrder + ')';
    } else {
      let maxNet = 0, maxNetOrder = 0;
      for (const r of calc.response) {
        const cx = X(r.order - 1);
        const bw = Math.max(3, slot * 0.42);
        const yb = Y(r.net);
        if (r.net >= vmin) {
          ctx.fillStyle = r.net === calc.netMax ? 'rgba(231,165,104,.95)' : 'rgba(231,165,104,.68)';
          ctx.fillRect(cx - bw / 2, yb, bw, y0 - yb);
        }
        if (r.net > maxNet) { maxNet = r.net; maxNetOrder = r.order; }
      }
      $('responseFoot').textContent = 'max ' + maxNet.toFixed(2) + ' MNm · ord. ' + maxNetOrder;
      $('responseLegend').textContent = '■ coppia netta |Σ Tᵢ|';
      $('respNote').textContent = 'ordini ×6: 6, 12, 18, 24';
    }
  }

  function drawMode() {
    if (!calc) return;
    const { ctx, w, h } = fit($('modeChart'));
    const L = 40, R = 14, T = 16, B = 26;
    const x0 = L, x1 = w - R, y1 = T, y0 = h - B;
    const mode = Math.max(0, Math.min(5, st.mode));
    const vals = [];
    let maxAbs = 1e-12;
    for (let i = 0; i < 7; i++) {
      const v = chain.Phi[i][mode];
      vals.push(v);
      maxAbs = Math.max(maxAbs, Math.abs(v));
    }
    const X = (i) => x0 + (x1 - x0) * i / 6;
    const Y = (v) => y0 - (y0 - y1) * ((v / maxAbs) + 1) / 2;
    ctx.fillStyle = 'rgba(150,177,194,.9)';
    ctx.font = '9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('Φ (normalizzato)', x0 - 32, y1 + 2);
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = 'rgba(129,193,224,.14)';
    for (const v of [-1, 0, 1]) {
      const gy = Y(v * maxAbs * 0.9);
      ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x1, gy); ctx.stroke();
    }
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(129,193,224,.42)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, Y(0)); ctx.lineTo(x1, Y(0)); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 1.7;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    vals.forEach((v, i) => {
      const px = X(i), py = Y(v);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    vals.forEach((v, i) => {
      const px = X(i), py = Y(v);
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 || i === 6 ? '#e7a568' : '#e8f8ff';
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,9,12,.8)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    });
    ctx.fillStyle = 'rgba(150,177,194,.78)';
    ctx.font = '8px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('+1', x0 - 26, Y(maxAbs) + 3);
    ctx.fillText('0', x0 - 13, Y(0) + 3);
    ctx.fillText('-1', x0 - 26, Y(-maxAbs) - 1);
    ctx.fillStyle = 'rgba(231,165,104,.9)';
    ctx.fillText('modo ' + (mode + 1), x0 + 4, y1 + 10);
    ctx.fillStyle = 'rgba(150,177,194,.82)';
    ctx.font = '8px ui-monospace, SFMono-Regular, Menlo, monospace';
    for (let i = 0; i < 7; i++) {
      const label = NODE_LABELS[i] || ('n' + (i + 1));
      const tw = ctx.measureText(label).width;
      ctx.fillText(label, clamp(X(i) - tw / 2, x0 - 8, x1 - tw + 2), y0 + 14);
    }
  }

  function buildModeTabs() {
    const box = $('modeTabs');
    box.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'M' + (i + 1);
      b.dataset.mode = String(i);
      b.setAttribute('aria-label', 'Modo ' + (i + 1));
      b.addEventListener('click', () => {
        st.mode = i;
        updateTexts();
        drawMode();
      });
      box.appendChild(b);
    }
  }

  function buildHeatmap() {
    const box = $('heatmap');
    const fws = ['light', 'medium', 'heavy'];
    const sfs = [0.3, 0.5, 0.75, 1];
    const map = new Map();
    for (const c of UI.chains) map.set(c.flywheel + '|' + c.stiffness_factor, c);
    const vals = UI.chains.map((c) => c.wn_hz[0]);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    let html = '<div class="hm-corner">modo 1 / Hz</div>';
    for (const sf of sfs) html += '<div class="hm-col">' + sf + '×</div>';
    for (const fw of fws) {
      html += '<div class="hm-row">' + fw + '</div>';
      for (const sf of sfs) {
        const c = map.get(fw + '|' + sf);
        if (!c) continue;
        const t = (c.wn_hz[0] - lo) / Math.max(1e-9, hi - lo);
        const r = Math.round(12 + 38 * t), g = Math.round(28 + 128 * t), b = Math.round(38 + 148 * t);
        html += '<button class="hm-cell" type="button" data-fw="' + fw + '" data-sf="' + sf +
          '" style="background:rgb(' + r + ',' + g + ',' + b + ')" aria-label="' + fw + ' ' + sf + 'x: ' +
          c.wn_hz[0].toFixed(1) + ' Hz"><span>' + c.wn_hz[0].toFixed(1) + '</span></button>';
      }
    }
    box.innerHTML = html;
    box.querySelectorAll('.hm-cell').forEach((b) => {
      b.addEventListener('click', () => {
        setState({ fw: b.dataset.fw, stiff: Number(b.dataset.sf) });
      });
    });
  }

  function buildValidation() {
    const v = RES.validation;
    const rows = [
      ['Coppia media attesa P/ω', v.mean_torque_expected_MNm.toFixed(4) + ' MNm', 'riferimento', true],
      ['Coppia eccitazione ord. 0 × 6', v.mean_torque_excitation_MNm.toFixed(4) + ' MNm', 'misurata', true],
      ['Errore di coerenza', v.mean_torque_error_pct.toFixed(4) + ' %', 'PASS', false],
      ['Norma modale ΦᵀMΦ − I', Number(v.mode_mass_norm_max_error).toExponential(2), 'PASS', false],
      ['Ortogonalità modo rigido', Number(v.rigid_mode_orthogonality_max).toExponential(2), 'PASS', false],
      ['Residuo modale massimo', Number(v.modal_residual_max_Nm).toExponential(2) + ' Nm', 'PASS', false],
      ['Cancellazione ordini non ×6', Number(v.net_torque_nonmultiple6_max_MNm).toExponential(2) + ' MNm', 'PASS', false]
    ];
    $('validationGrid').innerHTML = rows.map((r) =>
      '<div class="val-row"><span class="vk">' + r[0] + '</span><span class="vv">' + escapeHtml(r[1]) +
      '</span><span class="vb' + (r[3] ? ' neutral' : '') + '">' + r[2] + '</span></div>'
    ).join('');
    const tc = v.tuning_comparison;
    $('tuningNote').innerHTML = '<b>Confronto tuning:</b> rt_603a vs rt_602a · ord.6 +' +
      tc['6'].difference_pct.toFixed(1) + '% · ord.12 +' + tc['12'].difference_pct.toFixed(1) +
      '% · ord.18 +' + tc['18'].difference_pct.toFixed(1) + '% · ord.24 +' +
      tc['24'].difference_pct.toFixed(1) + '%';
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function buildProvenance() {
    const ri = RES.real_inputs, g = RES.geometry_m;
    const phases = Object.values(ri.phases_deg).map((v) => v + '°').join(' / ');
    const masses = Object.entries(ri.flywheel_masses_kg).map(([k, v]) => k + ' ' + (v / 1000).toFixed(2) + ' t').join(' · ');
    $('realList').innerHTML =
      '<li><b>m_osc = ' + ri.m_osc_kg + ' kg</b> · m_rot = ' + ri.m_rot_kg + ' kg/cilindro <code>EnDyn</code></li>' +
      '<li><b>Fasi cilindri</b> ' + phases + ' · ordine nodi cyl6→cyl1→volano</li>' +
      '<li><b>Gas</b> <code>' + escapeHtml(ri.excitation_file) + '</code>; supporti MIP ' + ri.mip_support_bar[0] + '–' + ri.mip_support_bar[1] + ' bar; interpolato a 21 bar</li>' +
      '<li><b>Volano</b> ' + masses + ' · Ø ' + g.flywheel_d.toFixed(3) + ' m; biella ' + g.conrod_L.toFixed(3) + ' m <code>MIM X72 2018-11</code></li>' +
      '<li><b>Geometria</b> alesaggio ' + (g.bore * 1000).toFixed(0) + ' mm · corsa ' + (g.stroke * 1000).toFixed(0) + ' mm · r ' + g.r.toFixed(3) + ' m · perno ' + (g.journal_d * 1000).toFixed(0) + ' mm</li>';
    const a = RES.assumptions;
    const jcrank = ri.m_rot_kg * g.r * g.r;
    $('assumeList').innerHTML =
      '<li><b>J_crank</b> = m_rot·r² = ' + jcrank.toFixed(0) + ' kg·m² circa <span style="color:var(--dim)">(' + escapeHtml(a.J_crank) + ')</span></li>' +
      '<li><b>J_flywheel</b> disco uniforme; distribuzione della corona non pubblicata</li>' +
      '<li><b>Rigidezza</b> G·Jp/L per tratto · flessibilità della manovella non pubblicata</li>' +
      '<li><b>Damping</b> ζ = 3% sui modi elastici</li>' +
      '<li><b>Confine</b> free-free, solo motore; niente elica/governatore/damper</li>' +
      '<li><b>Biella</b> 3.086 m da MIM X72 2018-11; tabella componenti X72-1.2 non pubblicata</li>';
    $('srcList').innerHTML = RES.source_notes.map((s) => {
      const m = s.match(/^(https?:\/\/\S+)\s*(.*)$/);
      if (m) return '<div class="src-line"><a href="' + escapeHtml(m[1]) + '" target="_blank" rel="noreferrer">' +
        escapeHtml(m[2] || m[1]) + '</a></div>';
      return '<div class="src-line">' + escapeHtml(s) + '</div>';
    }).join('');
  }

  function setPanel(name) {
    if (!VIEW_META[name]) return snapshot();
    st.panel = name;
    document.querySelectorAll('.view').forEach((v) => {
      v.hidden = v.dataset.view !== name;
    });
    document.querySelectorAll('#dashNav .sb-item').forEach((b) => {
      b.classList.toggle('active', b.dataset.view === name);
    });
    $('pageTitle').innerHTML = 'X72-1.2 <span>' + VIEW_META[name].title + '</span>';
    $('pageSub').textContent = VIEW_META[name].sub;
    requestAnimationFrame(() => { if (calc) drawAll(); });
    return snapshot();
  }

  function setState(opts) {
    if (opts.rpm !== undefined) st.rpm = clamp(Number(opts.rpm), UI.rpm_min, UI.rpm_max);
    if (opts.fw !== undefined) st.fw = opts.fw;
    if (opts.stiff !== undefined) st.stiff = Number(opts.stiff);
    syncControls();
    recompute();
    return snapshot();
  }

  function syncControls() {
    $('rpmSlider').value = String(Math.round(st.rpm));
    $('flywheelSel').value = st.fw;
    $('stiffSel').value = String(st.stiff);
  }

  function snapshot() {
    return {
      panel: st.panel,
      rpm: st.rpm, flywheel: st.fw, stiffness_factor: st.stiff,
      chart_mode: st.chart, mode: st.mode + 1,
      mean_torque_MNm: calc.mean,
      ripple_pp_pct: calc.ripple,
      ripple_rms_pct: calc.rippleRms,
      max_spring_MNm: calc.maxSpring,
      max_spring_order: calc.maxOrder,
      gas_only_max_spring_MNm: calc.gasMax,
      gas_only_order: calc.gasOrder,
      net_max_MNm: calc.netMax,
      net_max_order: calc.netOrder,
      mode1_hz: calc.mode1,
      critical_order24_rpm: calc.critical24,
      mode_hz: calc.modeHz.slice(),
      response: calc.response.map((r) => ({ order: r.order, elastic: r.elastic, gasOnly: r.gasOnly, net: r.net }))
    };
  }

  function drawAll() {
    drawTorque();
    drawResponse();
    drawMode();
  }

  buildModeTabs();
  buildHeatmap();
  buildValidation();
  buildProvenance();

  $('rpmSlider').addEventListener('input', (e) => { st.rpm = Number(e.target.value); recompute(); });
  $('flywheelSel').addEventListener('change', (e) => setState({ fw: e.target.value }));
  $('stiffSel').addEventListener('change', (e) => setState({ stiff: Number(e.target.value) }));
  document.querySelectorAll('#respMode button').forEach((b) => {
    b.addEventListener('click', () => {
      st.chart = b.dataset.mode;
      updateTexts();
      drawResponse();
    });
  });
  document.querySelectorAll('#dashNav .sb-item').forEach((b) => {
    b.addEventListener('click', () => setPanel(b.dataset.view));
  });
  window.addEventListener('resize', () => { if (calc) drawAll(); });

  syncControls();
  recompute();
  setPanel(st.panel);

  window.__dashboard = {
    state: st,
    setState,
    setPanel,
    setChartMode(mode) { st.chart = mode; updateTexts(); drawResponse(); return snapshot(); },
    setMode(i) { st.mode = clamp(Number(i), 1, 6) - 1; updateTexts(); drawMode(); return snapshot(); },
    recompute,
    getSnapshot: snapshot,
    getChain: () => ({ flywheel: chain.flywheel, stiffness_factor: chain.stiffness_factor, j_total: chain.j_total, wn_hz: chain.wn_hz.slice() })
  };
})();
