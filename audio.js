// Музыка и звуки таверны. Звуки синтезируются на лету, а фоном играет своя мелодия на лютне,
// если страница не задала записи: Sound.mount(el, { track, level, samples: { имя: [файлы] } }).
window.Sound = (() => {
  const KEY = 'dolzhok.sound';
  const prefs = { music: true, sfx: true, volume: 0.6 };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* настройки по умолчанию */ }
  const BEAT = 60 / 84;                       // неспешный трёхдольный вальс
  let ctx, out, musicBus, sfxBus, noise, nextBar = 0, barNo = 0;
  const strings = new Map();
  let samples = {};                             // имя звука -> файлы, один берётся наугад
  const fetched = new Map(), decoded = new Map();
  let trackUrl = '', trackLevel = 0.6, track = null, trackBus = null;   // запись вместо синтезированной мелодии
  let early = null;                             // та же запись, качается с открытия страницы

  const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) { /* не страшно */ } };

  function graph(context) {
    ctx = context;
    strings.clear();
    out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
    // Эхо каменного подвала: затухающий шум вместо записи помещения.
    const room = ctx.createConvolver(), len = Math.floor(ctx.sampleRate * 1.8);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    room.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    room.connect(wet); wet.connect(out);
    musicBus = ctx.createGain(); sfxBus = ctx.createGain();
    [musicBus, sfxBus].forEach(bus => { bus.connect(out); bus.connect(room); });
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (trackUrl && !(context instanceof (window.OfflineAudioContext || Function))) {
      // Через граф, чтобы ползунок громкости работал и на iPhone.
      track = early || new Audio(trackUrl);
      track.loop = true;
      trackBus = ctx.createGain();
      ctx.createMediaElementSource(track).connect(trackBus);
      trackBus.connect(ctx.destination);
    }
    levels();
  }

  function levels() {
    if (!ctx) return;
    if (trackBus) trackBus.gain.value = prefs.music ? prefs.volume * trackLevel : 0;
    musicBus.gain.value = prefs.music ? prefs.volume * 0.75 : 0;
    sfxBus.gain.value = prefs.sfx ? 0.9 : 0;
  }

  // ---- инструменты -------------------------------------------------------
  function env(t, peak, attack, length, bus) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    g.connect(bus);
    return g;
  }
  function tone(t, freq, peak, length, type = 'sine', bus = sfxBus, attack = 0.004, endFreq) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + length);
    o.connect(env(t, peak, attack, length, bus));
    o.start(t); o.stop(t + length + 0.05);
  }
  function hiss(t, freq, peak, length, type = 'bandpass', bus = sfxBus, endFreq, q = 1) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = noise;
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t + length);
    s.connect(f); f.connect(env(t, peak, 0.002, length, bus));
    s.start(t, Math.random()); s.stop(t + length + 0.05);
  }
  // Щипковая струна (метод Карплуса — Стронга): звучит как лютня.
  function lute(midi, t, vel, bus = musicBus) {
    let buf = strings.get(midi);
    if (!buf) {
      const sr = ctx.sampleRate, n = Math.round(sr / hz(midi)), len = Math.floor(sr * 2.2);
      buf = ctx.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      let soft = 0;
      for (let i = 0; i < n; i++) { soft = soft * 0.55 + (Math.random() * 2 - 1) * 0.45; d[i] = soft; }
      for (let i = n; i < len; i++) d[i] = 0.498 * (d[i - n] + d[i - n + 1]);
      for (let i = len - 4000; i < len; i++) d[i] *= (len - i) / 4000;
      strings.set(midi, buf);
    }
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf; g.gain.value = vel;
    s.connect(g); g.connect(bus);
    s.start(t);
  }
  function flute(midi, t, length, vel) {
    const o = ctx.createOscillator(), vib = ctx.createOscillator(), depth = ctx.createGain(), low = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = hz(midi);
    vib.frequency.value = 5; depth.gain.value = hz(midi) * 0.006;
    vib.connect(depth); depth.connect(o.frequency);
    low.type = 'lowpass'; low.frequency.value = 1700;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.09);
    g.gain.setValueAtTime(vel, t + Math.max(0.1, length - 0.15));
    g.gain.linearRampToValueAtTime(0.0001, t + length + 0.12);
    o.connect(low); low.connect(g); g.connect(musicBus);
    o.start(t); vib.start(t); o.stop(t + length + 0.2); vib.stop(t + length + 0.2);
  }
  const clink = (t, v = 1, bus = sfxBus) => [2093, 3136, 4699, 6272].forEach((f, i) =>
    tone(t, f * (1 + Math.random() * 0.006), 0.13 * v / (i + 1), 0.55 - i * 0.09, 'sine', bus, 0.001));

  // ---- музыка: своя мелодия в ре миноре -----------------------------------
  const CHORDS = { Dm: [38, 57, 62, 65], C: [36, 55, 60, 64], Bb: [34, 53, 58, 62], A: [33, 52, 57, 61], F: [41, 57, 60, 65], Gm: [43, 55, 58, 62] };
  const PART_A = ['Dm', 'C', 'Dm', 'A', 'Dm', 'C', 'Bb', 'A'];
  const PART_B = ['F', 'C', 'Gm', 'Dm', 'Bb', 'F', 'A', 'Dm'];
  // [доля, нота, длительность в долях]
  const TUNE_A = [[[0, 74, 2], [2, 77, 1]], [[0, 76, 1.5], [1.5, 74, 0.5], [2, 72, 1]], [[0, 74, 1], [1, 69, 2]], [[0, 73, 2], [2, 76, 1]],
    [[0, 77, 1.5], [1.5, 76, 0.5], [2, 74, 1]], [[0, 72, 2], [2, 76, 1]], [[0, 74, 1], [1, 70, 1], [2, 74, 1]], [[0, 73, 3]]];
  const TUNE_B = [[[0, 81, 1.5], [1.5, 79, 0.5], [2, 77, 1]], [[0, 79, 2], [2, 76, 1]], [[0, 74, 1], [1, 79, 1], [2, 82, 1]], [[0, 81, 3]],
    [[0, 82, 1.5], [1.5, 81, 0.5], [2, 77, 1]], [[0, 81, 2], [2, 77, 1]], [[0, 76, 1], [1, 73, 1], [2, 76, 1]], [[0, 74, 3]]];
  const FORM = [[PART_A, null, false], [PART_A, TUNE_A, false], [PART_B, TUNE_B, false], [PART_B, null, true]];

  function bar(t, n) {
    const [chords, tune, busy] = FORM[Math.floor(n / 8) % FORM.length];
    const [bass, a, b, c] = CHORDS[chords[n % 8]];
    const sway = () => Math.random() * 0.012;
    tone(t, hz(bass), 0.16, BEAT * 2.6, 'sine', musicBus, 0.02);
    lute(bass + 12, t, 0.34);
    [1, 2].forEach(beat => [a, b, c].forEach((note, i) => lute(note, t + beat * BEAT + i * 0.016 + sway(), (beat === 1 ? 0.17 : 0.12))));
    if (busy) [a + 12, c, b + 12, c + 12, b].forEach((note, i) => lute(note, t + (i + 1) * BEAT / 2 + sway(), 0.11));
    if (tune) tune[n % 8].forEach(([beat, note, len]) => flute(note, t + beat * BEAT, len * BEAT * 0.92, 0.075));
    // Камин потрескивает, где-то в углу чокаются.
    for (let i = 0; i < 9; i++) hiss(t + Math.random() * BEAT * 3, 1800 + Math.random() * 3000, 0.015 + Math.random() * 0.05, 0.006 + Math.random() * 0.02, 'highpass', musicBus);
    if (n % 4 === 2 && Math.random() < 0.7) clink(t + Math.random() * BEAT * 3, 0.16, musicBus);
  }

  // Запись включается и выключается вместе с настройкой и видимостью страницы.
  function spin() {
    if (!track) return;
    if (prefs.music && !document.hidden) { if (track.paused) track.play().catch(() => {}); }
    else if (!track.paused) track.pause();
  }
  function pump() {
    spin();
    if (track || !ctx || ctx.state !== 'running' || !prefs.music) return;
    if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.08;
    while (nextBar < ctx.currentTime + 0.5) { bar(nextBar, barNo++); nextBar += BEAT * 3; }
  }

  // ---- звуки ---------------------------------------------------------------
  const SFX = {
    tap: t => { tone(t, 230, 0.3, 0.06, 'sine', sfxBus, 0.002, 120); hiss(t, 2600, 0.1, 0.025); },
    knock: t => { tone(t, 170, 0.45, 0.09, 'sine', sfxBus, 0.002, 90); tone(t + 0.07, 150, 0.25, 0.08, 'sine', sfxBus, 0.002, 80); },
    clink: t => clink(t),
    cheers: t => { clink(t, 1.2); clink(t + 0.12, 1); },
    pop: t => {                                    // крышка и пена
      tone(t, 620, 0.55, 0.1, 'sine', sfxBus, 0.001, 90); hiss(t, 1300, 0.35, 0.04);
      hiss(t + 0.06, 5200, 0.14, 1.0, 'highpass'); hiss(t + 0.1, 3000, 0.07, 0.8);
    },
    card: t => hiss(t, 3400, 0.45, 0.09, 'bandpass', sfxBus, 800, 0.8),
    deal: t => [0, 1, 2, 3].forEach(i => hiss(t + i * 0.08, 4000, 0.25, 0.06, 'bandpass', sfxBus, 1500, 1)),
    toggle: t => { tone(t, 660, 0.16, 0.09, 'triangle'); tone(t + 0.07, 990, 0.16, 0.14, 'triangle'); },
    win: t => [62, 66, 69, 74, 78].forEach((m, i) => lute(m, t + i * 0.11, 0.5, sfxBus)),
    lose: t => [65, 62, 58, 53, 46].forEach((m, i) => lute(m, t + i * 0.17, 0.5, sfxBus)),
  };

  // ---- записанные звуки ----------------------------------------------------
  function load(url) {
    if (!fetched.has(url)) fetched.set(url, fetch(url).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(url))));
    return fetched.get(url);
  }
  function clip(url) {
    if (!decoded.has(url)) decoded.set(url, load(url).then(b => new Promise((ok, no) => ctx.decodeAudioData(b.slice(0), ok, no))));
    return decoded.get(url);
  }
  // count штук вразбежку: так звучит раздача нескольких карт.
  function sample(urls, count, delay) {
    const start = ctx.currentTime + delay;
    for (let i = 0; i < count; i++) clip(urls[Math.floor(Math.random() * urls.length)]).then(buffer => {
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = buffer; gain.gain.value = 0.55;
      source.connect(gain); gain.connect(sfxBus);
      source.start(Math.max(ctx.currentTime, start + i * 0.13));
    }).catch(() => { /* без звука игра идёт дальше */ });
  }

  // Браузер разрешает звук только после касания.
  function wake() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) { graph(new AC()); setInterval(pump, 150); }
    if (ctx.state !== 'running' && !document.hidden) ctx.resume().then(pump).catch(() => {});
    spin();                                   // первый запуск записи обязан идти прямо из касания
  }
  // Кое-где (бывает внутри Telegram) звук разрешён сразу. Узнаём это на пустышке: где нельзя,
  // всё остаётся как было, и звук создаётся первым касанием.
  function autostart() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const probe = new AC();
    probe.resume().catch(() => {});
    setTimeout(() => {
      const allowed = probe.state === 'running';
      probe.close().catch(() => {});
      if (allowed) wake();
    }, 300);
  }
  function play(name, count = 1, delay = 0) {
    wake();
    if (!ctx || !prefs.sfx) return;
    if (samples[name]) sample(samples[name], count, delay);
    else if (SFX[name]) SFX[name](ctx.currentTime + 0.005 + delay);
  }

  ['pointerdown', 'touchend'].forEach(e => document.addEventListener(e, wake, { capture: true, passive: true }));
  // Любой нажимаемый элемент звучит; свой звук задаётся через data-sound.
  document.addEventListener('click', e => {
    const target = e.target.closest('button, [data-sound]');
    if (target && !target.disabled && target.dataset.sound !== 'none') play(target.dataset.sound || 'tap');
  }, true);
  document.addEventListener('visibilitychange', () => { if (ctx) { spin(); document.hidden ? ctx.suspend() : wake(); } });

  // ---- кнопка и панель настроек --------------------------------------------
  const css = `
    .snd-btn{position:absolute;top:10px;right:10px;z-index:6;width:38px;height:38px;border-radius:50%;border:1.5px solid #d9a24a;background:rgba(40,20,6,.85);color:#ffe7b0;display:flex;align-items:center;justify-content:center;cursor:pointer}
    .snd-back{position:absolute;inset:0;z-index:30;display:none;align-items:flex-end;background:rgba(10,6,3,.55)}
    .snd-back.show{display:flex}
    .snd-sheet{width:100%;padding:18px 20px calc(18px + env(safe-area-inset-bottom));border-radius:22px 22px 0 0;background:linear-gradient(#4a2c12,#2a1808);border-top:3px solid #d9a24a;color:#ffe7b0;font:700 16px var(--ui,serif)}
    .snd-sheet h2{font:700 21px var(--ui,serif);text-align:center;margin-bottom:8px}
    .snd-row{display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid rgba(217,162,74,.25)}
    .snd-sw{width:54px;height:30px;border-radius:16px;border:0;background:#1b0f05;position:relative;cursor:pointer}
    .snd-sw::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#8b765c;transition:left .15s}
    .snd-sw[aria-checked=true]{background:#f5a300}
    .snd-sw[aria-checked=true]::after{left:27px;background:#fff6dc}
    .snd-row input{width:55%;accent-color:#ffb81f}
    .snd-ok{width:100%;margin-top:16px;height:48px;border-radius:15px;border:3px solid #7a3f00;background:linear-gradient(#ffe27a,#f59a00);color:#4a2500;font:700 18px var(--ui,serif);cursor:pointer}`;

  function mount(host, options = {}) {
    trackUrl = options.track || '';
    trackLevel = options.level || trackLevel;    // записи сведены с разной громкостью
    samples = options.samples || {};
    Object.values(samples).flat().forEach(url => load(url).catch(() => {}));
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
    const btn = document.createElement('button');
    btn.className = 'snd-btn';
    btn.setAttribute('aria-label', 'Настройки звука');
    const icon = () => {
      const on = prefs.music || prefs.sfx;
      btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor"/>' +
        (on ? '<path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>' : '<path d="m16 9 6 6m0-6-6 6"/>') + '</svg>';
    };
    const back = document.createElement('div');
    back.className = 'snd-back';
    back.innerHTML = '<div class="snd-sheet"><h2>Звук в таверне</h2>' +
      '<div class="snd-row"><span>Музыка</span><button class="snd-sw" role="switch" data-key="music" data-sound="toggle" aria-label="Музыка"></button></div>' +
      '<div class="snd-row"><span>Громкость музыки</span><input type="range" min="0" max="100" aria-label="Громкость музыки"></div>' +
      '<div class="snd-row"><span>Звуки нажатий</span><button class="snd-sw" role="switch" data-key="sfx" data-sound="toggle" aria-label="Звуки нажатий"></button></div>' +
      '<button class="snd-ok">Готово</button></div>';
    host.append(btn, back);
    const slider = back.querySelector('input');
    const paint = () => {
      back.querySelectorAll('.snd-sw').forEach(s => s.setAttribute('aria-checked', prefs[s.dataset.key]));
      slider.value = Math.round(prefs.volume * 100);
      icon();
    };
    if (trackUrl) { early = new Audio(trackUrl); early.preload = 'auto'; }
    autostart();
    btn.onclick = () => back.classList.add('show');
    back.onclick = e => {
      const sw = e.target.closest('.snd-sw');
      if (sw) { prefs[sw.dataset.key] = !prefs[sw.dataset.key]; save(); levels(); pump(); paint(); }
      else if (e.target === back || e.target.closest('.snd-ok')) back.classList.remove('show');
    };
    slider.oninput = () => { prefs.volume = slider.value / 100; prefs.music = true; save(); levels(); paint(); };
    paint();
  }

  // Для проверки уровня без колонок: рендерит несколько тактов в память.
  async function measure(bars = 12) {
    const saved = [ctx, out, musicBus, sfxBus, noise];
    const off = new OfflineAudioContext(2, Math.ceil(44100 * BEAT * 3 * bars), 44100);
    graph(off);
    for (let i = 0; i < bars; i++) bar(i * BEAT * 3, i + 8);
    Object.values(SFX).forEach((f, i) => f(1 + i * 1.5));
    const data = (await off.startRendering()).getChannelData(0);
    let peak = 0, sum = 0;
    for (const v of data) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
    [ctx, out, musicBus, sfxBus, noise] = saved;
    strings.clear();
    return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / data.length).toFixed(4), seconds: Math.round(data.length / 44100) };
  }

  return { play, mount, measure };
})();
