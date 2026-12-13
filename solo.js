// Правила подкидного дурака на двоих и соперник-трактирщик для игры в одиночку.
// Партия с другом идёт на сервере по тем же правилам (carbroker/durak.py).
(() => {
  const RANKS = ['6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'], SUITS = 'shdc', HAND = 6;
  const rank = c => c.slice(0, -1), suit = c => c.slice(-1), order = c => RANKS.indexOf(rank(c));
  const beats = (attack, defence, trump) => suit(defence) === suit(attack) ? order(defence) > order(attack) : suit(defence) === trump;

  function newGame(first = null, random = Math.random) {
    const deck = [...SUITS].flatMap(s => RANKS.map(r => r + s));
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const hands = [deck.splice(-HAND), deck.splice(-HAND)];
    const trump = suit(deck[0]);              // нижняя карта колоды, берётся последней
    if (first === null) {
      const low = hands.map(h => Math.min(99, ...h.filter(c => suit(c) === trump).map(order)));
      first = low[0] === low[1] ? Math.floor(random() * 2) : low[0] < low[1] ? 0 : 1;
    }
    return { deck, trump, trumpCard: deck[0], hands, table: [], attacker: first, taking: false, limit: HAND, over: false, loser: null };
  }

  const undefended = g => g.table.flatMap((pair, i) => pair[1] ? [] : [i]);

  function canAttack(g, card) {
    if (g.over || !g.hands[g.attacker].includes(card) || g.table.length >= g.limit) return false;
    if (!g.taking && undefended(g).length >= g.hands[1 - g.attacker].length) return false;
    return !g.table.length || g.table.some(pair => pair.some(c => c && rank(c) === rank(card)));
  }

  function targets(g, card) {
    if (g.over || g.taking || !g.hands[1 - g.attacker].includes(card)) return [];
    return undefended(g).filter(i => beats(g.table[i][0], card, g.trump));
  }

  // Делает ход; false, если так ходить нельзя (партия не меняется).
  function move(g, player, action, card, target) {
    if (g.over) return false;
    const hand = g.hands[player];
    if (action === 'attack' && player === g.attacker && canAttack(g, card)) {
      hand.splice(hand.indexOf(card), 1);
      g.table.push([card, null]);
    } else if (action === 'defend' && player !== g.attacker && targets(g, card).length) {
      const options = targets(g, card);
      hand.splice(hand.indexOf(card), 1);
      g.table[options.includes(target) ? target : options[0]][1] = card;
    } else if (action === 'take' && player !== g.attacker && !g.taking && undefended(g).length) {
      g.taking = true;
    } else if (action === 'done' && player === g.attacker && g.table.length && (g.taking || !undefended(g).length)) {
      finishRound(g);
    } else return false;
    return true;
  }

  function finishRound(g) {
    const attacker = g.attacker, defender = 1 - g.attacker;
    if (g.taking) g.hands[defender].push(...g.table.flat().filter(Boolean));
    else g.attacker = defender;               // отбился: теперь заходит он
    g.table = [];
    g.taking = false;
    for (const player of [attacker, defender])
      while (g.hands[player].length < HAND && g.deck.length) g.hands[player].push(g.deck.pop());
    if (!g.deck.length) {
      const empty = g.hands.map(h => !h.length);
      if (empty.some(Boolean)) {
        g.over = true;
        g.loser = empty.every(Boolean) ? null : empty.indexOf(false);
      }
    }
    g.limit = Math.min(HAND, g.hands[1 - g.attacker].length);
  }

  function view(g, player) {
    const attacking = player === g.attacker;
    const key = c => (suit(c) === g.trump ? 1000 : 0) + SUITS.indexOf(suit(c)) * 20 + order(c);
    const hand = [...g.hands[player]].sort((a, b) => key(a) - key(b));
    const open = undefended(g);
    return {
      hand, opponentCards: g.hands[1 - player].length, table: g.table.map(p => [...p]),
      trump: g.trump, trumpCard: g.trumpCard, deck: g.deck.length, attacking, taking: g.taking,
      playable: g.over ? [] : hand.filter(c => attacking ? canAttack(g, c) : targets(g, c).length),
      canTake: !attacking && !g.taking && open.length > 0 && !g.over,
      canDone: attacking && g.table.length > 0 && (g.taking || !open.length) && !g.over,
      result: !g.over ? null : g.loser === null ? 'draw' : g.loser === player ? 'lose' : 'win',
    };
  }

  // Трактирщик играет без хитростей: ходит с мелочи и бережёт козыри.
  function choose(g, me) {
    if (g.over) return null;
    const cost = c => order(c) + (suit(c) === g.trump ? 100 : 0);
    const hand = [...g.hands[me]].sort((a, b) => cost(a) - cost(b));
    const open = undefended(g);
    if (me === g.attacker) {
      if (!g.table.length) return hand.length ? { move: 'attack', card: hand[0] } : null;
      if (open.length && !g.taking) return null;
      const extra = hand.find(c => canAttack(g, c) && (!g.deck.length || (suit(c) !== g.trump && order(c) < 7)));
      return extra ? { move: 'attack', card: extra } : { move: 'done' };
    }
    if (!open.length || g.taking) return null;
    const spare = [...hand], plan = [];
    for (const i of [...open].sort((a, b) => cost(g.table[b][0]) - cost(g.table[a][0]))) {
      const k = spare.findIndex(c => beats(g.table[i][0], c, g.trump));
      if (k < 0) return { move: 'take' };
      plan.push([i, spare.splice(k, 1)[0]]);
    }
    const [target, card] = plan[0];
    // Старший козырь на мелочь в начале партии жалко: лучше взять.
    if (g.deck.length > 10 && g.table.length === 1 && suit(card) === g.trump && order(card) > 6 && order(g.table[0][0]) < 4)
      return { move: 'take' };
    return { move: 'defend', card, target };
  }

  const api = { newGame, move, view, choose, beats };
  if (typeof window !== 'undefined') window.Durak = api;
  else module.exports = api;
})();
