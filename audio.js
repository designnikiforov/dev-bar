// Музыка и звуки таверны. Звуки нажатий синтезируются на лету, фоном и за карточным столом
// играют записи. Подключение: Sound.mount(el, 'tavern' | 'table').
// Стол открывается в рамке поверх таверны и пользуется её проигрывателем, поэтому при переходе
// звук не обрывается: мелодии перетекают одна в другую.
window.Sound = (() => {
  try {
    const shared = window.parent !== window && window.parent.Sound;
    if (shared) return { play: shared.play, scene: shared.scene, mount: shared.mount };
  } catch (e) { /* чужая рамка (веб-версия Telegram): играем сами */ }

  const KEY = 'dolzhok.sound';
  const prefs = { music: true, sfx: true, volume: 0.6 };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* настройки по умолчанию */ }
  const FADE = 0.6;                             // за сколько секунд одна мелодия сменяет другую
  const SCENES = {                              // записи сведены с разной громкостью
    tavern: { track: 'audio/tavern2.m4a', level: 0.6 },
    table: { track: 'audio/durak.m4a', level: 0.22 },
  };
  const files = (name, n) => Array.from({ length: n }, (_, i) => `audio/cards/card-${name}-${i + 1}.m4a`);
  // Записанные звуки карт; из нескольких файлов один берётся наугад.
  const samples = { shuffle: ['audio/cards/card-shuffle-short.m4a'], place: files('place', 4), draw: files('slide', 8),
    beat: files('shove', 4), take: files('fan', 2) };
  const fetched = new Map(), decoded = new Map(), decks = new Map(), painters = new Set(), heard = new WeakSet();
  let ctx, out, sfxBus, noise, current = '', started = false;
  const strings = new Map();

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
    sfxBus = ctx.createGain();
    sfxBus.connect(out); sfxBus.connect(room);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    decks.forEach((_, name) => deck(name));
    levels();
  }

  // Проигрыватель мелодии сцены. Идёт через граф, чтобы громкость регулировалась и на iPhone.
  function deck(name) {
    let d = decks.get(name);
    if (!d) {
      const el = new Audio(SCENES[name].track);
      el.loop = true; el.preload = 'auto';
      decks.set(name, d = { el, level: SCENES[name].level, gain: null, leftAt: 0 });
    }
    if (ctx && !d.gain) {
      d.gain = ctx.createGain();
      d.gain.gain.value = 0;
      ctx.createMediaElementSource(d.el).connect(d.gain);
      d.gain.connect(ctx.destination);
    }
    return d;
  }

  function levels() {
    if (!ctx) return;
    decks.forEach((d, name) => d.gain.gain.setTargetAtTime(name === current && prefs.music ? prefs.volume * d.level : 0, ctx.currentTime, FADE / 3));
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
  function lute(midi, t, vel, bus = sfxBus) {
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
  const clink = (t, v = 1, bus = sfxBus) => [2093, 3136, 4699, 6272].forEach((f, i) =>
    tone(t, f * (1 + Math.random() * 0.006), 0.13 * v / (i + 1), 0.55 - i * 0.09, 'sine', bus, 0.001));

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
  function sample(urls) {
    clip(urls[Math.floor(Math.random() * urls.length)]).then(buffer => {
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = buffer; gain.gain.value = 0.55;
      source.connect(gain); gain.connect(sfxBus);
      source.start();
    }).catch(() => { /* без звука игра идёт дальше */ });
  }

  // ---- запуск -------------------------------------------------------------
  // Мелодия текущей сцены играет, остальные замолкают, когда доиграют затухание.
  function spin() {
    decks.forEach((d, name) => {
      if (name === current && prefs.music && !document.hidden) { if (d.el.paused) d.el.play().catch(() => {}); }
      else if (!d.el.paused && (name === current || document.hidden || ctx.currentTime > d.leftAt + FADE)) d.el.pause();
    });
  }
  // Браузер разрешает звук только после касания.
  function wake() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) { graph(new AC()); setInterval(spin, 150); }
    if (ctx.state !== 'running' && !document.hidden) ctx.resume().then(spin).catch(() => {});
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
  // live: звук к тому, что происходит на экране; пока звук не разрешён, не копим его на потом.
  function play(name, { live = false } = {}) {
    if (!live) wake();
    if (!ctx || !prefs.sfx || (live && ctx.state !== 'running')) return;
    if (samples[name]) sample(samples[name]);
    else if (SFX[name]) SFX[name](ctx.currentTime + 0.005);
  }
  function scene(name) {
    if (name === current) return;
    const old = decks.get(current);
    if (old && ctx) old.leftAt = ctx.currentTime;
    current = name;
    deck(name);
    if (ctx) { levels(); spin(); }
  }

  function listen(doc) {
    if (heard.has(doc)) return;
    heard.add(doc);
    ['pointerdown', 'touchend'].forEach(e => doc.addEventListener(e, wake, { capture: true, passive: true }));
    // Любой нажимаемый элемент звучит; свой звук задаётся через data-sound.
    doc.addEventListener('click', e => {
      const target = e.target.closest('button, [data-sound]');
      if (target && !target.disabled && target.dataset.sound !== 'none') play(target.dataset.sound || 'tap');
    }, true);
  }
  document.addEventListener('visibilitychange', () => { if (ctx) { spin(); document.hidden ? ctx.suspend() : wake(); } });

  // ---- кнопка и панель настроек --------------------------------------------
  const css = `
    .snd-btn{position:absolute;top:10px;right:10px;z-index:6;width:38px;height:38px;border-radius:50%;border:1.5px solid #d9a24a;background:rgba(40,20,6,.85);color:#ffe7b0;display:flex;align-items:center;justify-content:center;cursor:pointer}
    .snd-back{position:absolute;inset:0;z-index:30;display:none;align-items:flex-end;background:rgba(10,6,3,.55)}
    .snd-back.show{display:flex}
    .snd-sheet{width:100%;padding:18px 20px calc(18px + var(--safe, env(safe-area-inset-bottom)));border-radius:22px 22px 0 0;background:linear-gradient(#4a2c12,#2a1808);border-top:3px solid #d9a24a;color:#ffe7b0;font:700 16px var(--ui,serif)}
    .snd-sheet h2{font:700 21px var(--ui,serif);text-align:center;margin-bottom:8px}
    .snd-row{display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid rgba(217,162,74,.25)}
    .snd-sw{width:54px;height:30px;border-radius:16px;border:0;background:#1b0f05;position:relative;cursor:pointer}
    .snd-sw::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#8b765c;transition:left .15s}
    .snd-sw[aria-checked=true]{background:#f5a300}
    .snd-sw[aria-checked=true]::after{left:27px;background:#fff6dc}
    .snd-row input{width:55%;accent-color:#ffb81f}
    .snd-ok{width:100%;margin-top:16px;height:48px;border-radius:15px;border:3px solid #7a3f00;background:linear-gradient(#ffe27a,#f59a00);color:#4a2500;font:700 18px var(--ui,serif);cursor:pointer}`;

  // Кнопка с настройками на странице host (своей или открытой в рамке).
  function mount(host, name) {
    // Страница из кэша браузера может звать по-старому, с путём к записи.
    if (typeof name !== 'string') name = String(name && name.track).includes('durak') ? 'table' : 'tavern';
    const document = host.ownerDocument;
    listen(document);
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
    btn.onclick = () => back.classList.add('show');
    back.onclick = e => {
      const sw = e.target.closest('.snd-sw');
      if (sw) { prefs[sw.dataset.key] = !prefs[sw.dataset.key]; save(); levels(); if (ctx) spin(); repaint(); }
      else if (e.target === back || e.target.closest('.snd-ok')) back.classList.remove('show');
    };
    slider.oninput = () => { prefs.volume = slider.value / 100; prefs.music = true; save(); levels(); repaint(); };
    painters.add({ btn, paint });
    repaint();
    scene(name);
    Object.values(samples).flat().forEach(url => load(url).catch(() => {}));
    if (!started) { started = true; autostart(); }
  }
  // Настройки общие: обновляем кнопки на всех открытых страницах, закрытые забываем.
  function repaint() {
    painters.forEach(p => p.btn.ownerDocument.defaultView ? p.paint() : painters.delete(p));
  }

  return { play, scene, mount };
})();
