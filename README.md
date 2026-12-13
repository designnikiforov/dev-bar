# Таверна «Должок»

Шуточное мини-приложение для Telegram: выбираешь напиток, закуску или то и другое и «проставляешься».
Денег и заказов здесь нет, только счёт угощений между друзьями.

## Добавить напиток или закуску

1. Вырезать бутылку в `img/<id>.png` (macOS): `swiftc -O tools/cut.swift -o /tmp/cut`,
   затем `/tmp/cut trim|center|vision <фото> img/<id>.png` (режимы описаны в файле).
2. Дописать строку в `drinks.js`. У закуски номер начинается со `snack-`: по нему бот
   и приложение отличают её от напитков.

Музыка таверны: «Medieval city/tavern ambient», DeusLower, Pixabay Content License.

Музыка за карточным столом: «Embers on the Flagstone (60 sec edit)», Kaazoom, Pixabay Content License.

Звуки карт: набор «Casino Audio», Kenney (kenney.nl), CC0.

Уровни в картах — `level.js`: опыт за партии, прибавка за дни подряд, рубашки в награду. Хранится в Telegram CloudStorage и в памяти телефона; после правки поднимай версию в `level.js?v=…` в `index.html` и `durak.html`.
