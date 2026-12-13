// Типографика всей игры: короткие слова, тире и числа с единицами не отрываются от соседей,
// а плашка с перенесённым текстом сжимается по самой длинной строке.
(() => {
  const SHORT = /(^|[\s(«„"])([а-яёa-z]{1,2}|для|без|под|над|при|про|или|что|как)[ \t\n\r]+(?=\S)/giu;
  const typo = text => {
    let s = text
      .replace(/(\S)[ \t\n\r]+(?=[—–])/g, '$1 ')
      .replace(/(\d)[ \t\n\r]+(?=(?:мл|л|%|₽)(?![а-яё]))/giu, '$1 ')
      .replace(/(\S)[ \t\n\r]+(?=(?:же|ли|бы|ж)(?![а-яёa-z]))/giu, '$1 '), before;
    do { before = s; s = s.replace(SHORT, '$1$2 '); } while (s !== before);
    return s;
  };
  const fix = node => {
    const parent = node.parentNode;
    if (!parent || /^(SCRIPT|STYLE|TEXTAREA)$/i.test(parent.nodeName)) return;
    const text = typo(node.nodeValue);
    if (text !== node.nodeValue) node.nodeValue = text;
  };
  const walk = root => {
    if (root.nodeType === 3) return fix(root);
    if (root.nodeType !== 1) return;
    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = texts.nextNode(); node; node = texts.nextNode()) fix(node);
  };
  walk(document.body);
  new MutationObserver(list => list.forEach(m => m.type === 'characterData' ? fix(m.target) : m.addedNodes.forEach(walk)))
    .observe(document.body, { childList: true, subtree: true, characterData: true });

  // CSS не умеет сужать блок после переноса строк, поэтому меряем строки сами.
  window.hug = node => {
    if (!node) return;
    walk(node);                                 // сначала пробелы: от них зависят переносы
    node.style.width = '';
    const range = document.createRange();
    range.selectNodeContents(node);
    const lines = [...range.getClientRects()];
    if (lines.length < 2) return;
    const style = getComputedStyle(node);
    const frame = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((sum, p) => sum + parseFloat(style[p]), 0);
    node.style.width = Math.ceil(Math.max(...lines.map(r => r.width)) + frame + 1) + 'px';
  };
})();
