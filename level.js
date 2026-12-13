// Уровни в карты: опыт за партии, прибавка за дни подряд, рубашки в награду.
// Хранится в облаке Telegram (переезжает вместе с аккаунтом) и в самом телефоне.
// Подключение: Level.badge(куда, стиль); после партии Level.record(ключ, 'win'|'lose'|'draw', сДругом).
window.Level = (() => {
  const KEY = 'tavern_level';
  const TITLES = [
    [0, 'Прохожий'], [50, 'Гость'], [130, 'Завсегдатай'], [250, 'Картёжник'], [420, 'Плут'],
    [650, 'Хитрый лис'], [950, 'Бывалый шулер'], [1350, 'Гроза стола'], [1900, 'Карточный барон'], [2600, 'Легенда таверны'],
  ];
  const STAR = 900;                       // после последнего звания каждые 900 опыта дают звезду
  const XP = { win: 20, draw: 10, lose: 5 };
  const daily = days => 10 * Math.min(days, 5);
  const BACKS = [
    { id: 'classic', name: 'Трактирная', level: 1 },
    { id: 'foam', name: 'Пенная', level: 3 },
    { id: 'forest', name: 'Лесная', level: 5 },
    { id: 'night', name: 'Ночная', level: 7 },
    { id: 'royal', name: 'Царская', level: 10 },
  ];

  // ---- рубашки ----------------------------------------------------------------
  const sheetOf = (edge, fill, art) => `<svg viewBox="0 0 60 86"><rect x="1" y="1" width="58" height="84" rx="7" fill="${edge}" stroke="#2a1507" stroke-width="2"/><rect x="5" y="5" width="50" height="76" rx="5" fill="${fill}"/>${art}</svg>`;
  const medal = (ring, fill) => `<circle cx="30" cy="43" r="14" fill="${fill}" stroke="${ring}" stroke-width="2.5"/>`;
  const LATTICE = 'M5 21L21 5M5 41L41 5M5 61L55 11M11 75L55 31M31 75L55 51M5 63L17 81M5 43L31 81M5 23L43 81M15 5L55 65M35 5L55 35';
  const ART = {
    classic: sheetOf('#f6e2b3', '#8e251c', `<path d="${LATTICE}" stroke="#d9a24a" stroke-width="1" opacity=".55"/>${medal('#ffc933', '#5a3010')}<text x="30" y="50" text-anchor="middle" font-size="20" fill="#ffd23d" style="font-family:var(--ui)">Д</text>`),
    foam: sheetOf('#f6e2b3', '#d98a12', `<path d="M5 10q0-5 5-5h40q5 0 5 5v12q-4 7-8 0-4 10-9 1-4 6-8 0-4 9-9 0-4 6-8 0-4 5-8-1z" fill="#fff6dc"/><g fill="#ffe08a" opacity=".75"><circle cx="13" cy="36" r="2"/><circle cx="48" cy="33" r="1.5"/><circle cx="11" cy="58" r="1.5"/><circle cx="47" cy="63" r="2.4"/><circle cx="18" cy="71" r="2"/><circle cx="36" cy="73" r="1.4"/><circle cx="50" cy="48" r="1.3"/></g>${medal('#fff6dc', '#5a3010')}<path d="M33 40h3a4 4 0 0 1 0 8h-3" fill="none" stroke="#fff6dc" stroke-width="2"/><rect x="23" y="37" width="11" height="15" rx="1.5" fill="#ffb81f"/><path d="M22 38q0-5 4-4 2-4 6-1 4-1 3 5z" fill="#fff6dc"/>`),
    forest: sheetOf('#f6e2b3', '#23532f', `<g fill="#3f7a3a">${[14, 30, 46].map(x => [15, 29, 57, 71].map(y => `<path d="M${x} ${y - 5}l4 5-4 5-4-5z"/>`).join('')).join('')}</g>${medal('#d9a24a', '#143620')}<path d="M30 34.5a4.3 4.3 0 0 1 3 7.4a4.3 4.3 0 1 1-1.6 6.6L33 52.5h-6l1.600-5A4.3 4.3 0 1 1 27 41.900a4.3 4.3 0 0 1 3-7.400z" fill="#ffd23d"/>`),
    night: sheetOf('#cfd8f2', '#1b2750', `<g fill="#fff6dc"><circle cx="13" cy="14" r="1.6"/><circle cx="44" cy="12" r="1"/><circle cx="35" cy="23" r="1.4"/><circle cx="12" cy="31" r="1"/><circle cx="49" cy="28" r="1.7"/><circle cx="15" cy="62" r="1.4"/><circle cx="47" cy="59" r="1"/><circle cx="24" cy="73" r="1"/><circle cx="41" cy="71" r="1.7"/></g>${medal('#cfd8f2', '#0e1735')}<path d="M34 33.500a10 10 0 1 0 5 17a8.500 8.500 0 0 1-5-17z" fill="#ffe9a6"/>`),
    royal: sheetOf('#ffc933', '#3f1247', `<path d="${LATTICE}" stroke="#ffd23d" stroke-width="1.2" opacity=".7"/><rect x="8" y="8" width="44" height="70" rx="4" fill="none" stroke="#ffd23d" stroke-width="1.5"/>${medal('#ffd23d', '#6b1f74')}<path d="M21 50l-1.500-13 6 5 4.500-8 4.500 8 6-5-1.500 13z" fill="#ffd23d" stroke="#3a2408" stroke-linejoin="round"/>`),
  };

  // ---- хранение ----------------------------------------------------------------
  const embedded = new URLSearchParams(location.search).has('embed') && window.parent !== window;
  const cloud = () => {
    const app = (embedded ? window.parent : window).Telegram;
    const tg = app && app.WebApp;
    return tg && tg.platform !== 'unknown' && tg.isVersionAtLeast('6.9') ? tg.CloudStorage : null;
  };
  const blank = () => ({ xp: 0, games: 0, wins: 0, ws: 0, days: 0, day: '', back: 'classic', t: 0, done: [] });
  const parse = text => {
    try {
      const saved = JSON.parse(text);
      return saved && typeof saved.xp === 'number' ? { ...blank(), ...saved } : null;
    } catch (e) { return null; }
  };
  const local = () => { try { return parse(localStorage.getItem(KEY)); } catch (e) { return null; } };
  // Из двух записей главная та, где сыграно больше; при равенстве — более свежая.
  const newer = (a, b) => !a ? b : !b ? a : a.games !== b.games ? (a.games > b.games ? a : b) : a.t >= b.t ? a : b;
  let state = local() || blank();
  const listeners = [];
  const changed = () => listeners.forEach(fn => fn());
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* память закрыта */ } };

  // Облако может не ответить: тогда через две секунды довольствуемся тем, что есть в телефоне.
  function load() {
    state = newer(local(), state);
    changed();
    const store = cloud();
    if (!store) return Promise.resolve(state);
    return new Promise(resolve => {
      const finish = saved => { state = newer(saved, state); keep(); changed(); resolve(state); };
      const timer = setTimeout(() => finish(null), 2000);
      try {
        store.getItem(KEY, (error, text) => { clearTimeout(timer); finish(error ? null : parse(text)); });
      } catch (e) { clearTimeout(timer); finish(null); }
    });
  }
  function save() {
    state.t = Date.now();
    keep();
    try { const store = cloud(); if (store) store.setItem(KEY, JSON.stringify(state)); } catch (e) { /* останется в телефоне */ }
    changed();
  }

  // ---- правила ----------------------------------------------------------------
  function rank(xp) {
    const next = TITLES.findIndex(([need]) => xp < need), top = TITLES.length - 1;
    if (next > 0) return { level: next, title: TITLES[next - 1][1], from: TITLES[next - 1][0], to: TITLES[next][0] };
    const [last, title] = TITLES[top], stars = Math.floor((xp - last) / STAR);
    return { level: TITLES.length + stars, title: title + (stars ? ' ★' + stars : ''), from: last + stars * STAR, to: last + (stars + 1) * STAR };
  }
  const dayOf = date => date.getFullYear() + '-' + (date.getMonth() + 1) + '-' + date.getDate();
  const today = () => dayOf(new Date());
  const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayOf(d); };
  const wins = n => n + (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? ' победы' : n % 10 === 1 && n % 100 !== 11 ? ' победа' : ' побед');

  // Записывает доигранную партию. null — эта партия уже посчитана.
  async function record(key, result, friend) {
    await load();
    if (state.done.includes(key)) return null;
    const before = rank(state.xp), was = state.xp, parts = [];
    parts.push([{ win: 'победа', draw: 'ничья', lose: 'за игру' }[result] + (friend ? ' с другом' : ''), XP[result] * (friend ? 2 : 1)]);
    state.ws = result === 'win' ? state.ws + 1 : 0;
    if (state.ws > 1) parts.push([wins(state.ws) + ' подряд', 5 * Math.min(state.ws - 1, 4)]);
    if (state.day !== today()) {
      state.days = state.day === yesterday() ? state.days + 1 : 1;
      state.day = today();
      parts.push([state.days > 1 ? state.days + '-й день подряд' : 'первая партия дня', daily(state.days)]);
    }
    const gain = parts.reduce((sum, part) => sum + part[1], 0);
    state.xp += gain;
    state.games += 1;
    if (result === 'win') state.wins += 1;
    state.done = [...state.done, key].slice(-12);
    save();
    const after = rank(state.xp);
    return {
      gain, parts, after, was, xp: state.xp, up: after.level > before.level,
      unlocked: BACKS.find(b => b.level > before.level && b.level <= after.level) || null,
    };
  }

  const worn = () => BACKS.find(b => b.id === state.back && b.level <= rank(state.xp).level) || BACKS[0];
  function wear(id) {
    state.back = id;
    save();
  }

  // ---- значок и окно уровня -----------------------------------------------------
  const style = document.createElement('style');
  style.textContent = `
    .lvl-badge{position:absolute;z-index:6;width:40px;height:40px;padding:3px;border:0;border-radius:50%;cursor:pointer;box-shadow:0 0 0 1.5px #2a1507,0 3px 8px rgba(0,0,0,.5)}
    .lvl-badge b{display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;height:100%;border-radius:50%;background:#3a2008;color:#ffe7b0;font:700 16px/1 var(--ui,serif)}
    .lvl-badge small{font:400 8px/1 var(--ui,serif);opacity:.8;margin-bottom:1px}
    .lvl-back{position:absolute;inset:0;z-index:30;display:flex;align-items:flex-end;background:rgba(10,6,3,.6)}
    .lvl-sheet{width:100%;max-height:92%;overflow:auto;padding:16px 18px calc(16px + var(--safe, env(safe-area-inset-bottom)));border-radius:22px 22px 0 0;background:linear-gradient(#4a2c12,#2a1808);border-top:3px solid #d9a24a;color:#ffe7b0;text-align:center;font:400 13px/1.35 var(--ui,serif)}
    .lvl-sheet h2{font:700 22px var(--ui,serif);color:#ffd23d}
    .lvl-sheet h3{font:700 14px var(--ui,serif);margin:12px 0 8px;color:#ffd24a}
    .lvl-bar{height:10px;margin:8px 0 4px;border-radius:6px;background:rgba(0,0,0,.45);overflow:hidden}
    .lvl-bar i{display:block;height:100%;border-radius:6px;background:linear-gradient(#ffe27a,#f59a00);transition:width .9s ease-out}
    .lvl-days{margin-top:10px;padding:9px 12px;border-radius:12px;background:rgba(246,226,179,.12);border:1px solid rgba(217,162,74,.4)}
    .lvl-backs{display:flex;gap:7px}
    .lvl-backs button{flex:1;min-width:0;padding:4px 2px;border:2px solid transparent;border-radius:11px;background:rgba(0,0,0,.25);color:inherit;font:400 10px/1.2 var(--ui,serif);cursor:pointer}
    .lvl-backs button.on{border-color:#ffd24a;background:rgba(255,200,60,.25)}
    .lvl-backs button:disabled{cursor:default}
    .lvl-backs button:disabled svg{opacity:.35}
    .lvl-backs svg{display:block;width:100%;max-width:48px;margin:0 auto 3px}
    .lvl-rules{margin-top:10px;font-size:11.5px;opacity:.7;text-wrap:balance}
    .lvl-ok{width:100%;margin-top:12px;height:46px;border-radius:15px;border:3px solid #7a3f00;background:linear-gradient(#ffe27a,#f59a00);color:#4a2500;font:700 17px var(--ui,serif);cursor:pointer}`;
  document.head.appendChild(style);

  const make = (tag, cls, parent, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    parent.appendChild(node);
    return node;
  };
  const share = (xp, r) => Math.max(0, Math.min(100, (xp - r.from) / (r.to - r.from) * 100));

  function open(host) {
    const back = make('div', 'lvl-back', host), box = make('div', 'lvl-sheet', back);
    const paint = () => {
      const r = rank(state.xp), streak = state.day === today() || state.day === yesterday() ? state.days : 0;
      box.textContent = '';
      make('h2', '', box, r.title);
      make('p', '', box, 'Уровень ' + r.level);
      make('i', '', make('div', 'lvl-bar', box)).style.width = share(state.xp, r) + '%';
      make('p', '', box, 'Опыт ' + state.xp + ' из ' + r.to + ' · партий ' + state.games + ', побед ' + state.wins);
      make('div', 'lvl-days', box, state.day === today()
        ? 'Дней подряд: ' + streak + '. Сыграй завтра — первая партия принесёт ещё +' + daily(streak + 1) + '.'
        : (streak ? 'Дней подряд: ' + streak + '. ' : '') + 'Первая партия сегодня принесёт ещё +' + daily(streak + 1) + '.');
      make('h3', '', box, 'Рубашки карт');
      const row = make('div', 'lvl-backs', box);
      BACKS.forEach(b => {
        const button = make('button', worn() === b ? 'on' : '', row);
        button.innerHTML = ART[b.id];
        button.disabled = b.level > r.level;
        button.dataset.sound = 'knock';
        make('span', '', button, button.disabled ? 'с ' + b.level + ' уровня' : b.name);
        button.onclick = () => { wear(b.id); paint(); };
      });
      make('p', 'lvl-rules', box, 'Победа 20, ничья 10, проигрыш 5, с другом всё вдвое. Победы подряд и дни подряд дают прибавку.');
      const ok = make('button', 'lvl-ok', box, 'Понятно');
      ok.dataset.sound = 'knock';
      ok.onclick = () => back.remove();
    };
    back.onclick = e => { if (e.target === back) back.remove(); };
    paint();
  }

  function badge(host, css) {
    const button = make('button', 'lvl-badge', host);
    button.style.cssText = css;
    button.dataset.sound = 'knock';
    button.setAttribute('aria-label', 'Мой уровень');
    const paint = () => {
      const r = rank(state.xp);
      button.style.background = `conic-gradient(#ffd24a ${share(state.xp, r)}%, #7a5a30 0)`;
      button.innerHTML = `<b><small>ур.</small>${r.level}</b>`;
    };
    listeners.push(paint);
    paint();
    button.onclick = () => open(host);
    return button;
  }

  load();
  return { badge, record, load, wear, rank, share, xp: () => state.xp, back: () => ART[worn().id], onChange: fn => listeners.push(fn) };
})();
