// Каталог таверны. Чтобы добавить напиток или закуску: положить картинку в img/ и дописать строку.
// h: высота бутылки на полке, чтобы 0,5 не выглядела как двухлитровая.
window.BAR = [
  { tab: 'Добровар', glow: 1.06, items: [
    { id: 'dobrovar-05', name: 'Лагер', size: '0,5 л', h: 205 },
    { id: 'dobrovar-10', name: 'Лагер', size: '1 л', h: 228 },
    { id: 'dobrovar-20', name: 'Лагер', size: '2 л', h: 248 },
    { id: 'venskoe-05', name: 'Венское', size: '0,5 л', h: 205 },
    { id: 'venskoe-20', name: 'Венское', size: '2 л', h: 248 },
  ] },
  { tab: 'Старушка', glow: 1.06, items: [
    { id: 'krepost-klassika-05', name: 'Классическое', size: '0,5 л', h: 205 },
    { id: 'krepost-klassika-15', name: 'Классическое', size: '1,5 л', h: 245 },
    { id: 'krepost-pshenichnoe', name: 'Пшеничное', size: '1,5 л', h: 245 },
    { id: 'krepost-yubileynoe', name: 'Юбилейное', size: '1,5 л', h: 245 },
    { id: 'krepost-originalnoe', name: 'Оригинальное', size: '1,5 л', h: 245 },
  ] },
  { tab: 'Классика', glow: 1.06, items: [
    { id: 'zhigulevskoe-05', name: 'Жигулёвское', size: '0,5 л', h: 205 },
    { id: 'zhigulevskoe-10', name: 'Жигулёвское', size: '1 л', h: 228 },
    { id: 'zhigulevskoe-20', name: 'Жигулёвское', size: '2 л', h: 248 },
    { id: 'bavarskoe-light', name: 'Баварское', size: 'светлое', h: 228 },
    { id: 'bavarskoe-dark', name: 'Баварское', size: 'тёмное', h: 210 },
  ] },
  { tab: 'Лимонады', glow: 1.06, items: [
    { id: 'frigushor', name: 'Фригушор', size: '0,5 л', h: 215 },
    { id: 'buratino', name: 'Буратино', size: '0,5 л', h: 215 },
    { id: 'dushes', name: 'Дюшес', size: '0,5 л', h: 215 },
    { id: 'cebukrator', name: 'Чебурашка', size: '0,5 л', h: 215 },
    { id: 'cola', name: 'Кола', size: '0,5 л', h: 215 },
    { id: 'crem-soda', name: 'Крем-сода', size: '0,5 л', h: 215 },
    { id: 'kolokol', name: 'Колокольчик', size: '0,5 л', h: 215 },
    { id: 'limon-lime', name: 'Лимон-лайм', size: '0,5 л', h: 215 },
    { id: 'mohito', name: 'Мохито', size: '0,5 л', h: 215 },
    { id: 'tonic', name: 'Тоник', size: '0,5 л', h: 215 },
    { id: 'feihoa', name: 'Фейхоа', size: '0,5 л', h: 215 },
  ] },
  // Закуски: у них номер начинается со «snack-», их долги списываются только закусками.
  { tab: 'Закуска', glow: 1.02, items: [
    { id: 'snack-kosichka', name: 'Сыр-косичка', size: '', h: 136 },
    { id: 'snack-suhariki', name: 'Сухарики', size: '', h: 150 },
    { id: 'snack-chips', name: 'Чипсы', size: '', h: 150 },
    { id: 'snack-orehi', name: 'Орешки', size: '', h: 140 },
    { id: 'snack-semechki', name: 'Семечки', size: '', h: 165 },
    { id: 'snack-pizza', name: 'Пицца', size: '', h: 134 },
    { id: 'snack-burger', name: 'Бургер', size: '', h: 162 },
  ] },
];
