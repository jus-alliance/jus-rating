
/* ===== Язык сайта: русский (по умолчанию) / English ===== */
window.I18N = (() => {
  const KEY = 'jus-lang';
  let lang = 'ru';
  try { const v = localStorage.getItem(KEY); if (v === 'en' || v === 'ru') lang = v; } catch (e) {}
  try { const q = new URLSearchParams(location.search).get('lang'); if (q === 'en' || q === 'ru') lang = q; } catch (e) {}
  const CY = /[А-Яа-яЁё]/;
  const D = Object.create(null);           // точные совпадения: русский текст → английский
  const R = [];                            // правила с числами и подстановками: [RegExp, функция]
  const add = (list) => { for (const [a, b] of list) D[a.trim()] = b.replace(/\s+$/, ""); };
  add([["Здесь сохраняются данные альянса. Участие и результаты сохраните внизу списка.","This saves alliance details. Save attendance and results below the player list."],["БР","CR"],["Снизил БР","Lowered CR"],["Снизил боевой рейтинг","Lowered combat rating"],["Боевой рейтинг","Combat rating"],["боевой рейтинг при регистрации","Registered combat rating"],["участвуют","playing"],["Новое событие","New event"],["К регистрации","Register players"],["Состав альянса","Alliance roster"],["Игроки R5, R4 и R3 появятся в списке автоматически. Снимите галочку у тех, кто пропускает событие.","R5, R4 and R3 members are included automatically. Uncheck anyone skipping this event."],["Все игроки участвуют по умолчанию. Снимите галочку у тех, кто пропускает событие. Поля результата скроются, пропуск появится в аналитике.","All players participate by default. Uncheck anyone skipping to hide their fields and record the absence in Analytics."],["Данные сохранятся вместе с результатами.","Saved together with the results."]]);
  const rule = (re, fn) => R.push([re, fn]);
  const S = [];                            // правила для кусков внутри длинного текста
  const sub = (re, fn) => S.push([re, fn]);
  let keys = null;
  const pl = (n, one, many) => n + ' ' + (Number(n) === 1 ? one : many);

    /* ---------- общие слова и интерфейс ---------- */
  add([
    ["Остров", "Island"], ["Архипелаг", "Archipelago"], ["Помпей", "Pompeii"],
    ["Команды", "Teams"], ["Команды на событиях", "Event teams"], ["Команда", "Team"], ["События", "Events"], ["Раздел", "Section"],
    ["Дата проведения", "Event date"], ["За всё время", "All time"], ["за всё время", "all time"],
    ["Альянс в Doomsday: Last Survivors", "Alliance in Doomsday: Last Survivors"],
    ["Место", "Rank"], ["Ник", "Nick"], ["Боевая мощь", "Combat power"], ["Уровень войск", "Troop tier"], ["Уровень", "Tier"],
    ["Смерти", "Deaths"], ["КПД", "Efficiency"], ["Очки", "Points"], ["Мощь", "Power"],
    ["Мин. КПД", "Min. eff."], ["Минимальный КПД", "Minimum efficiency"], ["Дата", "Date"], ["Событие", "Event"],
    ["Вход для администратора", "Admin login"], ["Администратор", "Administrator"], ["Выйти", "Log out"], ["Войти", "Log in"], ["Отмена", "Cancel"],
    ["Закрыть", "Close"], ["Назад", "Back"], ["Дальше", "Next"], ["Сохранить", "Save"], ["Сохранено", "Saved"], ["Удалить", "Delete"], ["Править", "Edit"], ["Заполнить", "Fill in"],
    ["Скопировать", "Copy"], ["Нет", "No"], ["Да", "Yes"], ["Все", "All"], ["нет", "no"], ["да", "yes"],
    ["Логин", "Login"], ["Пароль", "Password"], ["Показать пароль", "Show password"], ["Скрыть пароль", "Hide password"],
    ["Вносить и менять результаты могут только администраторы альянса", "Only alliance administrators can enter and change results"],
    ["Неверный логин или пароль", "Wrong login or password"], ["Браузер не поддерживает вход", "This browser does not support login"],
    ["Поиск по нику", "Search by nickname"], ["Найти игрока…", "Find a player…"], ["Поиск игрока", "Player search"], ["Найти героя…", "Find a hero…"], ["Поиск героя", "Hero search"],
    ["Все игроки", "All players"], ["Фильтр игроков", "Player filter"], ["Не выполнили КПД", "Below target"], ["не выполнили КПД", "below target"],
    ["участников", "players"], ["очков набрано", "points scored"], ["средний КПД", "average efficiency"],
    ["Нет данных", "No data"], ["Альянс на событии", "Alliance at the event"],
    ["место после регистрации", "rank after registration"], ["зарегистрированная мощь", "registered power"], ["игроков · из рейтинга", "players · from the ranking"], ["игроков", "players"],
    ["регион сражения", "battle region"], ["Регион сражения", "Battle region"], ["итоговое место", "final rank"],
    ["Есть несохранённые изменения.", "There are unsaved changes."], ["Нет связи с хранилищем данных", "No connection to the data storage"],
    ["Сохраняем…", "Saving…"], ["Сохранено — данные об альянсе обновлены для всех.", "Saved — the alliance data is updated for everyone."],
    ["Топ‑5 по КПД", "Top 5 by efficiency"], ["Средний КПД за все даты", "Average efficiency across all dates"], ["Очки ÷ боевая мощь + надбавка за смерти", "Points ÷ combat power + death bonus"],
    ["Топ‑5 по смертям", "Top 5 by deaths"], ["Всего смертей за все даты", "Total deaths across all dates"], ["Больше всех потеряли войск", "Lost the most troops"],
    ["Топ‑5 по очкам", "Top 5 by points"], ["Всего очков за все даты", "Total points across all dates"], ["Больше всех набрали за событие", "Scored the most at the event"],
    ["Все игроки выполнили минимальный КПД", "All players met the minimum efficiency"], ["Загружаем рейтинг…", "Loading the ranking…"], ["Рейтинг сейчас недоступен", "The ranking is unavailable right now"],
    ["Никого не нашли — измените поиск или фильтр", "Nobody found — change the search or filter"], ["По этому событию пока нет результатов", "There are no results for this event yet"],
    ["Место считается по набранным очкам. Нажмите на заголовок столбца, чтобы отсортировать.", "Rank is based on points scored. Click a column header to sort."],
    [" Данные обновлены ", " Data updated "], ["Данные обновлены", "Data updated"],
    ["Не удалось загрузить данные рейтинга — обновите страницу позже.", "Could not load the ranking data — please refresh the page later."],
    ["Не удаётся получить данные — проверьте подключение к интернету.", "Cannot get the data — check your internet connection."],
    ["Чтобы увидеть рейтинг, откройте страницу, войдя в свой аккаунт Claude.", "To see the ranking, open the page while signed in to your Claude account."],
    ["Рейтинг временно недоступен — обновите страницу позже.", "The ranking is temporarily unavailable — please refresh the page later."],
    ["среднее", "average"], ["ниже нормы", "below target"], ["ниже нормы ", "below target "], ["не выполнил", "missed"], ["надбавка к КПД от 200 тыс.", "efficiency bonus from 200K"],
    ["средний ", "average "], ["всего ", "total "], ["рост с ", "growth since "], ["норма ", "target "],
    ["Стрелки", "Shooters"], ["Всадники", "Riders"], ["Пехота", "Infantry"], ["Вид войск", "Troop type"], ["Не указан", "Not set"], ["Не указано", "Not set"], ["не указан", "not set"],
    [" · БМ ", " · CP "], ["БМ", "CP"], ["Снизил БМ", "Lowered CP"], ["Снизил боевую мощь", "Lowered combat power"], ["Смерти до", "Deaths before"], ["до", "before"], ["после", "after"],
    ["Смерти после", "Deaths after"], ["Смерти до начала события", "Deaths before the event started"], ["Смерти после завершения события", "Deaths after the event ended"],
    ["Удалить игрока", "Delete player"], ["Сохранить изменения", "Save changes"], ["Отменить изменения", "Discard changes"],
    ["ошибка", "error"], ["«после» меньше «до»", "“after” is less than “before”"], ["внесено ранее", "entered earlier"], ["ждём «после»", "waiting for “after”"], ["нет «до»", "no “before”"], ["не заполнено", "not filled in"],
    ["после − до", "after − before"], [" · ниже нормы", " · below target"],
    ["Новая дата", "New date"], ["Добавить дату", "Add date"], ["Удалить эту дату", "Delete this date"],
    ["Удалить все результаты за эту дату?", "Delete all results for this date?"], ["Да, удалить", "Yes, delete"],
    ["Режим администратора", "Administrator mode"], ["Редактирование результатов", "Editing results"],
    ["+ Игрок", "+ Player"], ["Перенести игроков с прошлого события", "Copy players from the previous event"], ["Перенести всех игроков альянса", "Copy all alliance players"],
    ["Добавит ники и вид войск, остальные поля останутся пустыми", "Adds nicknames and troop types; the other fields stay empty"],
    ["Добавит всех игроков альянса из карточек: ники, уровень и вид войск. Остальные поля останутся пустыми", "Adds all alliance players from the cards: nicknames, tier and troop type. The other fields stay empty"],
    ["Вставить из таблицы", "Paste from a table"], ["Добавить строки", "Add rows"], ["Строки с результатами", "Result rows"], ["Данные для сайта", "Site data"], ["Новая дата", "New date"],
    ["По одной строке на игрока: ", "One row per player: "], ["ник;боевая мощь;уровень войск;смерти до события;смерти после события;очки", "nickname;combat power;troop tier;deaths before the event;deaths after the event;points"],
    [", седьмым столбцом можно указать свой минимальный КПД, восьмым — «нет», если игрок не снизил БМ (по умолчанию «да»). Смерти и КПД считаются сами. Можно скопировать столбцы прямо из Excel или Google Таблиц в том же порядке. Строки добавятся к списку ниже.", ", the seventh column can hold a custom minimum efficiency, the eighth — “no” if the player did not lower CP (the default is “yes”). Deaths and efficiency are calculated automatically. You can copy columns straight from Excel or Google Sheets in the same order. The rows are added to the list below."],
    ["Список пуст — нажмите «+ Игрок» или вставьте строки из таблицы", "The list is empty — press “+ Player” or paste rows from a table"],
    ["Игрок убран из списка — не забудьте сохранить", "Player removed from the list — don’t forget to save"],
    ["Нет сохранённого предыдущего события, откуда можно перенести игроков", "There is no saved previous event to copy players from"],
    ["В карточках пока нет игроков альянса", "There are no alliance players in the cards yet"], ["Все игроки альянса уже есть в списке", "All alliance players are already in the list"],
    ["Вставьте хотя бы одну строку", "Paste at least one row"], [" — не забудьте сохранить", " — don’t forget to save"], ["Изменения отменены", "Changes discarded"],
    ["Выберите дату в поле слева", "Pick a date in the field on the left"], ["Эта дата уже есть — открыта для правки", "This date already exists — opened for editing"],
    ["Дата добавлена — внесите игроков и сохраните", "Date added — enter the players and save"], ["Дата удалена", "Date deleted"],
    ["Нет прав на сохранение: войдите на claude.ai как владелец или редактор сайта", "No permission to save: sign in at claude.ai as the site owner or editor"],
    ["Хранилище заполнено — удалите старые даты", "The storage is full — delete old dates"], ["Не удалось сохранить — проверьте связь и попробуйте ещё раз", "Could not save — check your connection and try again"],
    ["Сохранено — рейтинг обновлён для всех.", "Saved — the ranking is updated for everyone."],
    ["Нет связи с хранилищем данных — сохранить изменения сейчас нельзя.", "No connection to the data storage — changes cannot be saved right now."],
    ["Сохранять может только владелец сайта и редакторы, которым он открыл доступ на claude.ai.", "Only the site owner and the editors granted access on claude.ai can save."],
    [" Рейтинг сохранён, но карточки новых игроков создать не удалось — создайте их позже в разделе «Состав альянса на событиях».", " The ranking is saved, but the cards of the new players could not be created — create them later in the “Alliance roster for events” section."],
    ["Данные для обычного сайта", "Data for the regular site"], ["Сохраните файл data.json и загрузите его на хостинг вместо старого: сайт у игроков обновится", "Save the data.json file and upload it to the hosting in place of the old one: the players’ site will update"],
    ["Содержимое файла data.json", "Contents of data.json"], ["Сохранить data.json", "Save data.json"], ["Загрузить данные с GitHub в админку", "Load the GitHub data into the admin"],
    ["Файл с данными не найден.", "The data file was not found."], ["Точно заменить? Нажмите ещё раз", "Really replace? Press again"], ["Загружаем…", "Loading…"], ["Данные с GitHub загружены", "GitHub data loaded"],
    ["Не удалось загрузить: ", "Could not load: "], [" Нажмите кнопку ещё раз.", " Press the button again."],
    ["Файл data.json сохранён. Загрузите его на хостинг вместо старого.", "data.json saved. Upload it to the hosting in place of the old one."],
    ["Файл data.json скачивается. Если ничего не произошло, нажмите «Скопировать».", "data.json is downloading. If nothing happened, press “Copy”."],
    ["Сохранение отменено.", "Saving cancelled."], ["Не удалось сохранить файл. Нажмите «Скопировать» и вставьте текст в файл data.json.", "Could not save the file. Press “Copy” and paste the text into data.json."],
    ["Скопировано. Вставьте текст в файл data.json.", "Copied. Paste the text into data.json."], ["Текст выделен: скопируйте его вручную (Ctrl+C).", "Text selected: copy it manually (Ctrl+C)."],
    ["Рейтинг ведётся по событиям: Остров и Архипелаг.", "The ranking is kept per event: Island and Archipelago."],
    ["Новая дата", "New date"], ["Герой", "Hero"], ["Картинка слишком тяжёлая, возьмите меньше", "The picture is too large, choose a smaller one"], ["Не удалось открыть картинку", "Could not open the picture"]
  ]);

  /* ---------- блок «Как считается КПД» ---------- */
  add([
    ["Как считается КПД", "How efficiency is calculated"],
    ["КПД = очки ÷ боевая мощь + надбавка за смерти − штраф за БМ", "Efficiency = points ÷ combat power + death bonus − CP penalty"],
    ["Очки ", "Points "], ["Боевая мощь", "Combat power"], ["Надбавка за смерти", "Death bonus"], ["Штраф за БМ", "CP penalty"],
    ["Очки игрока делятся на его боевую мощь: ", "A player’s points are divided by their combat power: "], ["КПД = очки ÷ боевая мощь", "Efficiency = points ÷ combat power"],
    [". К этому числу добавляется надбавка за смерти и вычитается штраф за БМ, если он положен.", ". A death bonus is added to this number, and a CP penalty is subtracted if one applies."],
    ["Пример: 100 000 000 очков при боевой мощи 150 000 000 — КПД ≈ 0,67 (до надбавок и штрафов).", "Example: 100,000,000 points at 150,000,000 combat power — efficiency ≈ 0.67 (before bonuses and penalties)."],
    ["меньше 200 000", "under 200,000"], ["от 200 000", "from 200,000"], ["каждые следующие полные 200 000", "every further full 200,000"], ["ещё +0,1", "another +0.1"],
    ["Игрок не снизил БМ перед событием", "The player did not lower CP before the event"], ["В таблице это отметка «Снизил БМ».", "In the table this is the “Lowered CP” mark."],
    ["Игроки ниже нормы выделены ", "Players below the target are highlighted in "], ["красным", "red"], ["Под КПД в таблице показано, из чего он сложился.", "Under the efficiency value the table shows what it is made of."]
  ]);

  /* ---------- шапка, карточка игрока, графики ---------- */
  add([
    ["Последние события", "Recent events"], ["Рост боевой мощи", "Combat power growth"], ["По всем событиям подряд — Остров и Архипелаг", "Across all events in a row — Island and Archipelago"],
    ["КПД на событиях", "Efficiency at events"], ["Отдельный график для каждого события, пунктир — минимальный КПД", "A separate chart for each event; dashed — minimum efficiency"],
    ["Смерти на событиях", "Deaths at events"], ["Отдельный график для каждого события", "A separate chart for each event"], ["Все результаты таблицей", "All results as a table"],
    ["боевая мощь сейчас", "combat power now"], ["ниже нормы ни разу", "never below target"], ["Последнее событие: ", "Last event: "],
    [" очков", " points"], [" из ", " of "], ["Пока не в рейтинге — появится там, когда ник добавят в результаты события", "Not in the ranking yet — it will appear once the nickname is added to an event’s results"]
  ]);

  /* ---------- команды ---------- */
  add([
    ["Состав альянса на событиях", "Alliance roster for events"], ["Здесь собраны команды на ближайшее событие. Составы сохраняются до его окончания.", "These are the teams for the upcoming event. The line-ups are kept until it ends."],
    ["Выберите дату события, чтобы увидеть составы и результаты.", "Select an event date to see teams and results."], ["Где найти в игре", "Where to find it in the game"], ["Перед выходом", "Before logging off"], ["Добавьте отряды в команду", "Add your squads to a team"], ["через «Доверие к команде».", "using Team Trust."], ["Лимит потерь", "Loss limits"], ["Задайте лимит тяжелораненых и погибших", "Set limits on severely wounded troops and deaths"], ["при добавлении отряда.", "when adding a squad."], ["Пока вас нет", "While you’re away"], ["Отряды продолжают набирать очки", "Your squads keep earning points"], ["для альянса, даже когда вы офлайн.", "for the alliance while you’re offline."], ["После входа", "When you return"], ["Верните управление отрядом", "Take back control of your squad"], ["в любой момент, когда захотите играть сами.", "whenever you want to play yourself."], ["Что нужно знать", "What you need to know"], ["Уходите из игры или ложитесь спать", "Leaving the game or going to sleep"],
    ["Добавьте свои отряды в команду. Это займёт меньше минуты, пожалуйста, не забывайте об этом.", "Add your squads to a team. It takes less than a minute — please don’t forget to do it."],
    ["Доверие к команде", "Team Trust"], ["Путь в игре", "Path in the game"], ["Альянс", "Alliance"], ["Настройки", "Settings"],
    ["Пока вас нет", "While you are away"], ["Ваши отряды продолжают набирать очки и помогают альянсу ", "Your squads keep scoring points and help the alliance "], ["победить в событии", "win the event"],
    ["Контроль расходов", "Cost control"], ["При добавлении отряда можно задать ", "When adding a squad you can set a "], ["лимит тяжелораненых и смертей", "limit on severely wounded and deaths"], [", чтобы контролировать расходы на лечение.", " to keep healing costs under control."],
    ["Вы вернулись", "You are back"], ["Когда будете готовы играть, в любой момент ", "When you are ready to play, at any time "], ["заберите отряд под своё управление", "take the squad back under your control"], [" и продолжайте самостоятельно.", " and carry on yourself."],
    ["+ Создать команду", "+ Create a team"], ["Зафиксировать команды", "Lock in teams"], ["Удалить все команды", "Delete all teams"], ["Точно зафиксировать?", "Really lock in?"], ["Точно удалить все?", "Really delete all?"],
    ["+ Добавить игрока", "+ Add player"], ["Итоговые команды", "Final teams"], ["Сборщик команды", "Team builder"], ["Выберите сборщика", "Choose a builder"], ["Выберите команду", "Choose a team"],
    ["Итоговые команды видят все посетители сайта.", "Everyone who visits the site sees the final teams."], ["Итоговых команд пока нет.", "There are no final teams yet."], [" Нажмите «Создать команду».", " Press “Create a team”."],
    ["Загружаем команды…", "Loading teams…"], ["пока пусто", "empty so far"], ["Новая команда", "New team"], ["Редактирование", "Editing"], ["Изменить команду", "Edit team"], ["Создать команду", "Create a team"],
    ["Сохранить команду", "Save team"], ["Отряды не указаны", "No squads set"], ["отряды не указаны", "squads not set"], ["Прайм-тайм", "Prime time"], ["свободное место", "free slot"], ["Отрядов ", "Squads "], ["Игроков ", "Players "], ["Мощь ", "Power "],
    ["Сумма мощи всех отрядов команды", "Total power of all the team’s squads"], ["прежнее название", "previous name"], ["уже создана", "already created"], ["уже в этой команде", "already in this team"], ["не участвует в командах", "not in any team"], ["нет в рейтинге", "not in the ranking"], ["— никого —", "— nobody —"],
    ["Команда сохранена", "Team saved"], ["Команда удалена", "Team deleted"], ["Точно удалить?", "Really delete?"], ["Сейчас недоступно: нет подключения к хранилищу", "Unavailable right now: no connection to the storage"],
    ["Сохранение сейчас недоступно: нет подключения к хранилищу", "Saving is unavailable right now: no connection to the storage"], ["Фиксируем…", "Locking in…"], ["Удаляем…", "Deleting…"],
    ["Выберите хотя бы одного игрока", "Choose at least one player"], ["Загружаем игроков…", "Loading players…"], ["Никого не нашли — измените запрос", "Nobody found — change the search"], ["В рейтинге пока нет игроков", "There are no players in the ranking yet"]
  ]);

  /* ---------- карточки игроков и герои ---------- */
  add([
    ["Новый игрок", "New player"], ["Карточка игрока", "Player card"], ["Ник игрока", "Player nickname"], ["Ник нового игрока", "New player’s nickname"], ["Сколько отрядов", "How many squads"], ["Не определился", "Undecided"], ["0 отрядов", "0 squads"],
    ["Тип войск", "Troop type"], ["нет", "none"], ["Логотип игрока", "Player logo"], ["Загрузить картинку", "Upload a picture"], ["Прайм-тайм с ", "Prime time from "], ["Прайм-тайм до ", "Prime time to "], ["Выберите час", "Choose an hour"],
    ["Сохранить карточку", "Save card"], ["Очистить карточку", "Clear card"], ["Выбор героя", "Choose a hero"], ["Убрать героя", "Remove hero"], ["заменить", "replace"], ["выбран", "chosen"], [" — уже выбран в этом отряде", " — already chosen in this squad"],
    ["Впишите ник игрока", "Enter the player’s nickname"], ["Игрок с таким ником уже есть — найдите его в списке и нажмите «Править»", "A player with this nickname already exists — find them in the list and press “Edit”"],
    ["Игрок с таким ником уже есть — выберите другой ник", "A player with this nickname already exists — choose another nickname"], ["Укажите прайм-тайм полностью: и «с», и «до»", "Fill in the prime time fully: both “from” and “to”"],
    ["Карточка сохранена", "Card saved"], ["Точно очистить?", "Really clear?"], ["Игрок удалён", "Player deleted"], ["Карточка очищена", "Card cleared"], ["Заполнить", "Fill in"],
    ["без ника", "no nickname"], ["Мощь отряда ", "Squad power "], ["Не определился", "Undecided"]
  ]);

  /* ---------- имена героев ---------- */
  add([
    ["Аммара", "Ammara"], ["Бард", "Bard"], ["Белла", "Bella"], ["Бодала", "Bodala"], ["Бойд Уорден", "Boyd Warden"], ["Бьянка Дрейк", "Bianca Drake"], ["Валерия Моретти", "Valeria Moretti"], ["Виктор Блэквуд", "Victor Blackwood"],
    ["Джанет Лайт", "Janet Light"], ["Джейкоб", "Jacob"], ["Джек Бронте", "Jack Bronte"], ["Джонатан", "Jonathan"], ["Джонни Керри", "Johnny Kerry"], ["Джулия", "Julia"], ["Дэрил", "Daryl"], ["Елена", "Elena"],
    ["Жюльен", "Julien"], ["Изабелла Винсенс", "Isabella Vincens"], ["Итан", "Ethan"], ["Кассиус", "Cassius"], ["Клод Ле Блан", "Claude Le Blanc"], ["Кэтрин Катастрофа", "Katherine Disaster"], ["Ли Сун Вон", "Lee Sun Won"],
    ["Линн", "Lynn"], ["Луи", "Louis"], ["Май Ширануи", "Mai Shiranui"], ["Максвелл", "Maxwell"], ["Марко и Эри", "Marco & Eri"], ["Мастер Цзинь", "Master Jin"], ["Меток Цо", "Metok Tso"], ["Миямото Доичи", "Miyamoto Doichi"],
    ["Накано Маая", "Nakano Maaya"], ["Нова", "Nova"], ["Петерсон Гром", "Peterson Grom"], ["Петр Карелин", "Pyotr Karelin"], ["Райгоро", "Raigoro"], ["Ривен", "Riven"], ["Рик Лайт", "Rick Light"], ["Роберт", "Robert"],
    ["Розалия", "Rosalia"], ["Рубина", "Rubina"], ["Сакура", "Sakura"], ["Свен Шефер", "Sven Schaefer"], ["Себастьян", "Sebastian"], ["Седрик", "Cedric"], ["Синтия Катастрофа", "Cynthia Disaster"], ["Софи", "Sophie"],
    ["Спектра", "Spectra"], ["Стелла", "Stella"], ["Том", "Tom"], ["Феликс", "Felix"], ["Харон", "Charon"], ["Хэнк Яновиц", "Hank Yanovitz"], ["Чейзи", "Chasey"], ["Чунь", "Chun"], ["Эдди", "Eddie"], ["Эйлин Вольт", "Eileen Volt"], ["Эрен Йегер", "Eren Yeager"]
  ]);

  /* ---------- правила с числами и подстановками ---------- */
  rule(/^(\d+) (?:событие|события|событий)$/, (_, n) => pl(n, 'event', 'events'));
  rule(/^(\d+) (?:событие сыграно|события сыграно|событий сыграно)$/, (_, n) => pl(n, 'event played', 'events played'));
  rule(/^(\d+) (?:раз ниже нормы|раза ниже нормы)$/, (_, n) => pl(n, 'time below target', 'times below target'));
  rule(/^(\d+) (?:отряд|отряда|отрядов)$/, (_, n) => pl(n, 'squad', 'squads'));
  rule(/^(\d+) (?:команда|команды|команд)$/, (_, n) => pl(n, 'team', 'teams'));
  rule(/^(\d+) (?:дата|даты|дат)$/, (_, n) => pl(n, 'date', 'dates'));
  rule(/^Отряд (\d+)$/, (_, n) => 'Squad ' + n);
  rule(/^Отряд (\d+), герой (\d+)$/, (_, i, j) => 'Squad ' + i + ', hero ' + j);
  rule(/^Отряд (\d+): герой (\d+)( — .+)?$/, (_, i, j, h) => 'Squad ' + i + ': hero ' + j + (h ? ' — ' + t_(h.slice(3)) : ''));
  rule(/^— отряд (\d+): выберите игрока —$/, (_, n) => '— squad ' + n + ': choose a player —');
  rule(/^Мощь указана у (\d+) из (\d+) отрядов$/, (_, a, b) => 'Power is set for ' + a + ' of ' + b + ' squads');
  rule(/^Можно добавить ещё (\d+) (?:отряд|отряда|отрядов)$/, (_, n) => 'You can add ' + pl(n, 'more squad', 'more squads'));
  rule(/^Не больше (\d+) отрядов у одного игрока\.$/, (_, n) => 'No more than ' + n + ' squads per player.');
  rule(/^В команде не больше (\d+) игроков$/, (_, n) => 'A team holds no more than ' + n + ' players');
  rule(/^У одного игрока не больше (\d+) отрядов$/, (_, n) => 'One player can have no more than ' + n + ' squads');
  rule(/^В команде не больше (\d+) отрядов$/, (_, n) => 'A team holds no more than ' + n + ' squads');
  rule(/^Перенесено игроков: (\d+) \(из «(.+)»\)\. Заполните данные и сохраните$/, (_, n, f) => 'Players copied: ' + n + ' (from “' + t_(f) + '”). Fill in the data and save');
  rule(/^Перенесено игроков альянса: (\d+)\. Заполните данные и сохраните$/, (_, n) => 'Alliance players copied: ' + n + '. Fill in the data and save');
  rule(/^Все игроки из «(.+)» уже есть в списке$/, (_, f) => 'All players from “' + t_(f) + '” are already in the list');
  rule(/^Добавлено строк: (\d+)(, пропущены: .+?)?( — не забудьте сохранить)?$/, (_, n, b, s) => 'Rows added: ' + n + (b ? ', skipped: ' + b.slice(13) : '') + (s ? ' — don’t forget to save' : ''));
  rule(/^Не удалось разобрать строки: (.+)$/, (_, b) => 'Could not parse the rows: ' + b);
  rule(/^У игрока «(.*)» смертей после события меньше, чем до — проверьте цифры$/, (_, n) => 'Player “' + n + '” has fewer deaths after the event than before — check the numbers');
  rule(/^У игрока в строке (\d+) нет ника$/, (_, n) => 'The player in row ' + n + ' has no nickname');
  rule(/^Ник «(.+)» встречается дважды$/, (_, n) => 'The nickname “' + n + '” appears twice');
  rule(/^(.*?) ?Ник «(.+)» изменён на «(.+)» везде\.$/, (_, a, f, to) => (a ? a + ' ' : '') + 'Nickname “' + f + '” changed to “' + to + '” everywhere.');
  rule(/^(.*?) ?Ник «(.+)» удалось изменить не везде — повторите сохранение\.$/, (_, a, f) => (a ? a + ' ' : '') + 'The nickname “' + f + '” could not be changed everywhere — save again.');
  rule(/^Созданы карточки новых игроков: (\d+)\.$/, (_, n) => 'Cards of new players created: ' + n + '.');
  rule(/^Выгружено: дат (\d+), команд (\d+), карточек игроков (\d+)\.(.*)$/, (_, a, b, c, rest) => 'Exported: ' + a + ' dates, ' + b + ' teams, ' + c + ' player cards.' + (rest ? ' ' + t_(rest.trim()) : ''));
  rule(/^Будет загружено: дат (\d+), команд (\d+), карточек (\d+)\. Всё, чего нет в файле, удалится из админки\.$/, (_, a, b, c) => 'Will be loaded: ' + a + ' dates, ' + b + ' teams, ' + c + ' cards. Anything not in the file will be removed from the admin.');
  rule(/^Готово: дат (\d+), команд (\d+), карточек (\d+)\. Данные админки совпадают с GitHub\.$/, (_, a, b, c) => 'Done: ' + a + ' dates, ' + b + ' teams, ' + c + ' cards. The admin data matches GitHub.');
  rule(/^Ник изменён на «(.+)» — в рейтинге, командах и карточке$/, (_, n) => 'Nickname changed to “' + n + '” — in the ranking, teams and card');
  rule(/^Зафиксировано команд: (\d+)\. Они в «Итоговых командах»$/, (_, n) => 'Teams locked in: ' + n + '. They are now in “Final teams”');
  rule(/^Удалено команд: (\d+)$/, (_, n) => 'Teams deleted: ' + n);
  rule(/^В команде не хватило места: добавлено (\d+) (?:отряд|отряда|отрядов) из (\d+) по карточке$/, (_, a, b) => 'Not enough room in the team: added ' + a + ' of ' + b + ' per the card');
  rule(/^(.+) уже состоит в команде «(.+)»$/, (_, n, tm) => n + ' is already in the team “' + tm + '”');
  rule(/^в «(.+)»$/, (_, o) => 'in “' + o + '”');
  rule(/^В отряде (\d+) выбран один и тот же герой дважды$/, (_, n) => 'The same hero is chosen twice in squad ' + n);
  rule(/^В «Итоговые команды» попадут команды сборщика «(.+)»: (\d+)\. Нынешние итоговые команды будут заменены, и их увидят все посетители\. Нажмите «Точно зафиксировать\?» ещё раз\.$/, (_, b, n) => 'The teams of builder “' + b + '” (' + n + ') will go to “Final teams”. The current final teams will be replaced and everyone will see them. Press “Really lock in?” again.');
  rule(/^Будут удалены все команды сборщика «(.+)»: (\d+)\. Нажмите «Точно удалить все\?» ещё раз\.$/, (_, b, n) => 'All teams of builder “' + t_(b) + '” will be deleted: ' + n + '. Press “Really delete all?” again.');
  rule(/^Команды сборщика «(.+)» видны только администраторам — это черновики для обсуждения\. Посетители их не видят\.$/, (_, b) => 'The teams of builder “' + b + '” are visible to administrators only — they are drafts for discussion. Visitors do not see them.');
  rule(/^Команда (\d+)$/, (_, n) => 'Team ' + n);
  rule(/^(.+) · скрыто от посетителей, пока ни у кого нет очков$/, (_, a) => a + ' · hidden from visitors until someone has points');
  rule(/^(.+) · ещё не сохранено$/, (_, a) => a + ' · not saved yet');
  rule(/^(.+) · сейчас открыт рейтинг за всё время$/, (_, a) => a + ' · the all-time ranking is open now');
  rule(/^(.+) · выберите или добавьте дату$/, (_, a) => a + ' · choose or add a date');
  rule(/^(.+) \(скрыто: нет очков\)$/, (_, a) => a + ' (hidden: no points)');
  rule(/^(.+) \(не сохранено\)$/, (_, a) => a + ' (not saved)');
  rule(/^за всё время · (\d+) (?:дата|даты|дат)$/, (_, n) => 'all time · ' + pl(n, 'date', 'dates'));
  rule(/^(\d+) из (\d+)$/, (_, a, b) => a + ' of ' + b);
  rule(/^(.+) очков(?: · норма (.+))?$/, (_, a, m) => a + ' points' + (m ? ' · target ' + m : ''));
  rule(/^Данные обновлены (.+)$/, (_, d) => 'Data updated ' + d);

  function t_(s) { return tr(s); }

  add([
    ["JUS SurvivingJustice — рейтинг", "JUS SurvivingJustice — Ranking"], ["JUS SurvivingJustice — рейтинг (для игроков)", "JUS SurvivingJustice — Ranking (for players)"],
    ["Смерти до события", "Deaths before the event"], ["Смерти после события", "Deaths after the event"], ["Смерти (авто)", "Deaths (auto)"], ["КПД (авто)", "Eff. (auto)"],
    ["нет проведённых дат", "no dates held yet"], ["График боевой мощи", "Combat power chart"], ["График КПД", "Efficiency chart"], ["График смертей", "Deaths chart"],
    ["Отрядов", "Squads"], ["Всего", "Total"], ["Вне команд", "Not in teams"], ["Не участвует в командах", "Not in any team"], ["Количество отрядов", "Number of squads"], ["не определился", "undecided"],
    ["0 отрядов (вне команд)", "0 squads (not in teams)"], [" · ещё не сохранено", " · not saved yet"], ["Загрузка…", "Loading…"], ["Убрать", "Remove"], ["Такого героя нет в списке", "There is no such hero in the list"],
    ["Отряд", "Squad"], ["Отряды", "Squads"], ["Русский", "Russian"], ["рост появится после второго события", "growth will show after the second event"],
    ["Число игроков подставляется само — по рейтингу этой даты.", "The number of players is filled in automatically from this date’s ranking."],
    ["Сначала сохраните рейтинг этой даты, потом заполните этот блок.", "Save this date’s ranking first, then fill in this block."],
    ["Только сохранённые данные.", "Saved data only."], ["Пока нет сохранённых данных", "No saved data yet"],
    ["Добавьте дату события, чтобы вносить результаты", "Add an event date to enter results"],
    ["Чтобы вносить результаты, выберите конкретную дату в списке «Дата проведения» или добавьте новую", "To enter results, pick a specific date in the “Event date” list or add a new one"],
    ["Каждая строка — один отряд. Чтобы у игрока было несколько отрядов, выберите его ник в нескольких строках.", "Each row is one squad. To give a player several squads, choose their nickname in several rows."],
    ["Впишите ник — карточка появится на сайте, даже если игрока ещё нет в рейтинге. Когда он сыграет событие и его добавят в рейтинг (по тому же нику), карточка подхватится сама.", "Enter a nickname — the card will appear on the site even if the player is not in the ranking yet. When they play an event and are added to the ranking (under the same nickname), the card will be picked up automatically."],
    ["Сколько у игрока отрядов, мощь каждого и время, когда он на связи. Ник можно поменять: он изменится сразу в рейтинге, командах и карточке.", "How many squads the player has, the power of each and the time they are online. The nickname can be changed: it changes at once in the ranking, teams and card."],
    ["Игрок ещё не решил, сколько отрядов выделит.", "The player has not decided how many squads to commit yet."],
    ["Игрок не участвует в командах: в списке команд его выбрать нельзя.", "The player is not in any teams: they cannot be picked in the team list."]
  ]);
  add([
    ["логин/jus-rating", "login/jus-rating"],
    ["Доступ к GitHub", "GitHub access"], ["Нужен один раз: по нему сайт сохраняет данные рейтинга в ваш репозиторий", "Needed once: the site uses it to save the ranking data to your repository"],
    ["Репозиторий (владелец/название)", "Repository (owner/name)"], ["Токен доступа", "Access token"], ["Запомнить на этом устройстве", "Remember on this device"], ["Забыть токен", "Forget the token"],
    ["Как получить токен: GitHub → фото профиля → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token. В «Repository access» выберите Only select repositories и ваш репозиторий. В «Permissions → Repository permissions» поставьте", "How to get a token: GitHub → profile picture → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token. Under “Repository access” choose Only select repositories and your repository. Under “Permissions → Repository permissions” set"],
    [". Срок действия — на ваше усмотрение (например, 1 год).", ". The expiry is up to you (for example, 1 year)."],
    ["Репозиторий пишется как логин/название, например ivan/jus-rating", "The repository is written as login/name, for example ivan/jus-rating"], ["Токен выглядит слишком коротким — скопируйте его целиком", "The token looks too short — copy it in full"],
    ["Токен удалён с этого устройства", "Token removed from this device"],
    ["Сохранение записывает данные в ваш репозиторий на GitHub: при первом сохранении попросим токен доступа. У игроков рейтинг обновится через 1–2 минуты. «Помпей» хранится только в этом браузере.", "Saving writes the data to your GitHub repository: the first time you save, you will be asked for an access token. The players’ ranking updates in 1–2 minutes. “Pompeii” is stored in this browser only."],
    ["Сохранено на GitHub — у игроков рейтинг обновится через 1–2 минуты.", "Saved to GitHub — the players’ ranking will update in 1–2 minutes."],
    ["Сохранение отменено: без токена GitHub данные не записать", "Saving cancelled: the data cannot be written without a GitHub token"],
    ["GitHub не принял токен — он неверный или истёк. Нажмите «Доступ к GitHub» и вставьте новый", "GitHub did not accept the token — it is wrong or expired. Press “GitHub access” and paste a new one"],
    ["Нет доступа к репозиторию: проверьте название и что у токена есть право Contents: Read and write (кнопка «Доступ к GitHub»)", "No access to the repository: check the name and that the token has the Contents: Read and write permission (the “GitHub access” button)"],
    ["Файл на GitHub изменился одновременно — нажмите «Сохранить» ещё раз", "The file on GitHub changed at the same time — press “Save” again"]
  ]);
  rule(/^из (\d+)$/, (_, n) => 'of ' + n);
  sub(/(\d+) (?:отряд|отряда|отрядов)(?![А-Яа-яЁё])/g, (_, n) => pl(n, 'squad', 'squads'));
  sub(/(\d+) (?:команда|команды|команд)(?![А-Яа-яЁё])/g, (_, n) => pl(n, 'team', 'teams'));
  sub(/(\d+) (?:игрок|игрока|игроков)(?![А-Яа-яЁё])/g, (_, n) => pl(n, 'player', 'players'));
  sub(/(\d+) (?:событие|события|событий)(?![А-Яа-яЁё])/g, (_, n) => pl(n, 'event', 'events'));
  sub(/(\d+) (?:дата|даты|дат)(?![А-Яа-яЁё])/g, (_, n) => pl(n, 'date', 'dates'));


  add([["Здесь собраны команды по событиям. Выберите дату, чтобы посмотреть составы и результаты участников.", "Teams are grouped by event. Select a date to view lineups and player results."], ["Ваши отряды продолжают набирать очки и помогают альянсу", "Your squads keep earning points and helping the alliance"], ["При добавлении отряда можно задать", "When adding a squad, you can set"], ["Когда будете готовы играть, в любой момент", "When you are ready to play, at any time"], ["и продолжайте самостоятельно.", "and continue on your own."], ["Событие и дата", "Event and date"], ["Выбрать новую дату", "Select a new date"], ["По одной строке на игрока:", "One row per player:"], ["Очки игрока делятся на его боевую мощь:", "The player's points are divided by their combat power:"], ["Игроки ниже нормы выделены", "Players below target are highlighted"], ["Голосовой чат", "Voice chat"], ["Связь альянса JUS", "JUS alliance communications"], ["Здесь собраны все основные ссылки для голосовой связи и общения альянса. Установи LOLKA, подключись к серверу JUS и вступай в нашу группу в MAX.", "Find all the links for alliance voice chat and communication here. Install LOLKA, join the JUS server and join our MAX group."], ["Российский аналог Discord. Голосовая связь для координации на событиях, быстрых сборов и совместной игры.", "A Russian alternative to Discord. Voice communication for event coordination, quick rallies and team play."], ["При создании ника в LOLKA укажите свой игровой ник и имя в скобках.", "When creating your LOLKA nickname, enter your in-game nickname and your first name in parentheses."], ["Пример: fATher (Валерий)", "Example: fATher (Valeriy)"], ["Официальный сайт", "Official website"], ["Скачать приложение LOLKA", "Download LOLKA"], ["Сервер альянса", "Alliance server"], ["Подключиться к голосовому серверу JUS", "Join the JUS voice server"], ["После установки открой приглашение на сервер и подключись к голосовому каналу альянса.", "After installation, open the server invitation and join the alliance voice channel."], ["Основная группа JUS для общения, новостей, координации и объявлений.", "The main JUS group for communication, news, coordination and announcements."], ["Группа альянса", "Alliance group"], ["Перейти в группу JUS в MAX", "Join the JUS group on MAX"], ["Используй группу MAX для текстового общения и важных уведомлений альянса.", "Use the MAX group for text chat and important alliance notifications."], ["Состав альянса на событиях", "Alliance event roster"], ["Событие команды", "Team event"], ["Игроков", "Players"], ["Общие очки", "Total points"], ["Очки суммируются по рейтингу этой даты.", "Points are summed from the ranking for this date."], ["Рейтинг ещё не опубликован. Очки появятся после добавления результатов.", "The ranking has not been published yet. Points will appear once results are added."], ["Существующие составы без указанной даты. В админке можно назначить событие при редактировании.", "Existing lineups without a date. An event can be assigned in the admin editor."], ["На выбранное событие команды пока не сформированы.", "No teams have been formed for the selected event yet."], ["Выберите дату события", "Select the event date"], ["Лидер альянса", "Alliance leader"], ["Офицеры альянса", "Alliance officers"], ["Воины альянса", "Alliance warriors"], ["Ранг в альянсе", "Alliance rank"], ["Активен", "Active"], ["Неактивен", "Inactive"], ["Неактивный игрок скрыт на публичном сайте и в рейтинге, но его данные сохраняются.", "Inactive players are hidden on the public site and in the ranking, but their data is retained."], ["День рождения", "Birthday"], ["День рождения (ДД.ММ)", "Birthday (DD.MM)"], ["ДД.ММ", "DD.MM"], ["Выберите день и месяц рождения или очистите дату", "Enter a valid birthday in DD.MM format"], ["Нет участников", "No members"], ["Боевые отряды", "Combat squads"], ["Статус", "Status"], ["Герой не выбран", "Hero not selected"], ["Общая мощь отрядов", "Total squad power"], ["Пока нет результатов", "No event results yet"], ["Отдельный график для каждого события, пунктир — минимальный КПД", "Separate chart for each event; dashed line indicates minimum efficiency"], ["Отдельный график для каждого события", "Separate chart for each event"], ["КПД на событиях", "Event efficiency"], ["Смерти на событиях", "Event deaths"], ["Норма", "Target"], ["Порог надбавки", "Bonus threshold"], ["средний", "average"], ["всего", "total"], ["ниже нормы ни разу", "never below target"], ["Прайм-тайм с", "Prime time from"], ["Прайм-тайм до", "Prime time to"], ["Рейтинг сохранён, но карточки новых игроков создать не удалось — создайте их позже в разделе «Состав альянса на событиях».", "Ranking saved, but new player profiles could not be created. Create them later in the Alliance event roster section."], ["Не удалось загрузить:", "Failed to load:"], ["Нажмите кнопку ещё раз.", "Press the button again."], ["С ДНЁМ РОЖДЕНИЯ!", "HAPPY BIRTHDAY!"], ["С днём рождения!", "Happy birthday!"], ["Альянс JUS желает побед и удачи!", "The JUS alliance wishes you victories and good luck!"], ["Поздравление", "Birthday greeting"], ["Рейтинг:", "Ranking:"], ["Удалена дата:", "Date deleted:"], ["Карточка игрока:", "Player profile:"], ["Очищена карточка", "Profile cleared"], ["Команда:", "Team:"], ["Удалена команда", "Team deleted"], ["Карточки новых игроков:", "New player profiles:"], ["Зафиксированы команды:", "Teams finalized:"], ["Удалены команды:", "Teams deleted:"]]);
  rule(/^День рождения:\s*(.*)$/, (_, v) => "Birthday: " + tr(v));
  rule(/^Норма\s+(.+)$/, (_, v) => "Target " + v);
  rule(/^Последнее событие: (.+)$/, (_, v) => "Last event: " + tr(v));
  const sortedKeys = () => keys || (keys = Object.keys(D).filter(k => k.length >= 5).sort((a, b) => b.length - a.length));
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const subCache = new Map();
  const subRe = k => { let r = subCache.get(k); if (!r) { r = new RegExp('(?<![А-Яа-яЁё])' + esc(k) + '(?![А-Яа-яЁё])', 'g'); subCache.set(k, r); } return r; };

  function tr(s) {
    if (typeof s !== 'string' || !CY.test(s)) return s;
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), pre = m[1], core = m[2], post = m[3];
    if (D[core] !== undefined) return pre + D[core] + post;
    for (const [re, fn] of R) { const x = re.exec(core); if (x) return pre + fn(...x) + post; }
    let out = core;
    for (const k of sortedKeys()) { if (out.indexOf(k) >= 0) out = out.replace(subRe(k), () => D[k]); }
    if (CY.test(out)) for (const [re, fn] of S) out = out.replace(re, fn);
    if (out !== core && CY.test(out)) {      // после подстановок остались куски с числами — прогоняем правила ещё раз
      for (const [re, fn] of R) { const x = re.exec(out); if (x) { out = fn(...x); break; } }
    }
    return pre + out + post;
  }
  const t = s => lang === 'en' ? tr(s) : s;

  /* ---------- перевод готовой страницы ---------- */
  add([['День','Day'],['Месяц','Month'],['Очистить дату','Clear date'],['Выберите день и месяц рождения или очистите дату','Select a birth day and month or clear the date']]);
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT']);
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  const tNodes = new Map();                // текстовый узел → исходный русский текст
  const outT = new WeakMap();              // текстовый узел → то, что мы в него записали
  const tAttrs = new Map();                // элемент → {атрибут: исходный текст}
  const outA = new WeakMap();              // элемент → {атрибут: записанный нами текст}
  let busy = false;

  function doText(n) {
    if (n.parentElement?.closest("#pcName,.bday-nick,.pn,.pcn,[data-no-translate]")) return;
    const v = n.nodeValue;
    if(n.parentElement?.tagName === "OPTION" && n.parentElement.hasAttribute("data-player-nick")) return;
    if (lang !== 'en') { if (tNodes.has(n) && v === outT.get(n)) n.nodeValue = tNodes.get(n); tNodes.delete(n); return; }
    if (!CY.test(v) || v === outT.get(n)) return;
    const e = tr(v);
    if (e !== v) { tNodes.set(n, v); outT.set(n, e); n.nodeValue = e; }
  }
  function doAttrs(el) {
    for (const a of ATTRS) {
      if (!el.hasAttribute(a)) continue;
      const v = el.getAttribute(a), o = outA.get(el) || {};
      if (lang !== 'en') { const orig = (tAttrs.get(el) || {})[a]; if (orig != null && v === o[a]) el.setAttribute(a, orig); if (tAttrs.has(el)) delete tAttrs.get(el)[a]; continue; }
      if (!CY.test(v) || v === o[a]) continue;
      const e = tr(v);
      if (e !== v) { const m = tAttrs.get(el) || {}; m[a] = v; tAttrs.set(el, m); o[a] = e; outA.set(el, o); el.setAttribute(a, e); }
    }
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { if (!SKIP.has(root.parentNode?.nodeName)) doText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (SKIP.has(root.nodeName)) return; doAttrs(root); }
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {acceptNode: n => n.nodeType === 1 && SKIP.has(n.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT});
    let n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) doText(n); else doAttrs(n); }
  }
  const mo = new MutationObserver(list => {
    if (lang !== 'en' || busy) return;
    busy = true;
    try {
      for (const m of list) {
        if (m.type === 'childList') m.addedNodes.forEach(walk);
        else if (m.type === 'characterData') { if (!SKIP.has(m.target.parentNode?.nodeName)) doText(m.target); }
        else if (m.type === 'attributes') doAttrs(m.target);
      }
    } finally { busy = false; }
  });
  function observe() { mo.observe(document.documentElement, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS}); }

  const listeners = [];
  function apply() {
    busy = true;
    try {
      document.documentElement.lang = lang;
      for (const n of [...tNodes.keys()]) if (!n.isConnected) { tNodes.delete(n); }
      if (lang === 'en') walk(document.documentElement);
      else {
        for (const [n, o] of [...tNodes]) { if (n.isConnected && n.nodeValue === outT.get(n)) n.nodeValue = o; tNodes.delete(n); }
        for (const [el, m] of [...tAttrs]) { const o = outA.get(el) || {}; for (const a in m) if (el.isConnected && el.getAttribute(a) === o[a]) el.setAttribute(a, m[a]); tAttrs.delete(el); }
      }
      const ti = document.querySelector('title'); if (ti) { if (!ti.dataset.ru) ti.dataset.ru = ti.textContent; ti.textContent = lang === 'en' ? tr(ti.dataset.ru) : ti.dataset.ru; }
      document.querySelectorAll('#lang button').forEach(b => { const on = b.dataset.l === lang; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    } finally { busy = false; }
  }
  function setLang(l) {
    if (l !== 'en' && l !== 'ru') return;
    if (l === lang && document.documentElement.dataset.i18n) return;
    lang = l;
    try { localStorage.setItem(KEY, l); } catch (e) {}
    try { sessionStorage.setItem('jus-lang-chosen', '1'); } catch (e) {}
    document.documentElement.dataset.i18n = '1';
    apply();
    listeners.forEach(f => { try { f(l); } catch (e) { console.error(e); } });
    apply();
    requestAnimationFrame(() => { if (typeof placeInd === "function") placeInd(); });
  }
  function init() {
    document.querySelectorAll('#lang button').forEach(b => b.addEventListener('click', () => setLang(b.dataset.l)));
    document.documentElement.dataset.i18n = '1';
    observe(); apply();
    try { if (!localStorage.getItem(KEY)) document.getElementById('lang')?.classList.add('fresh'); } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  return {
    get lang() { return lang; }, t, tr, setLang, add, rule, pl,
    sub, get loc() { return lang === 'en' ? 'en-US' : 'ru-RU'; },
    onChange: f => listeners.push(f),
    refresh: () => { if (lang === 'en') { busy = true; try { walk(document.documentElement); } finally { busy = false; } } },
    dict: D
  };
})();
