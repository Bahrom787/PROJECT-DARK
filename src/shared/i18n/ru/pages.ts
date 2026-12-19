import type { Dictionary } from '../index';

export const pages: Dictionary = {
  // Page titles
  'AI Chat': 'Чат с ИИ',
  'About Aether': 'Об Aether',
  'Aether Studio': 'Aether Studio',
  History: 'История',
  Bookmarks: 'Закладки',
  Downloads: 'Загрузки',
  Performance: 'Производительность',
  Extensions: 'Расширения',
  Reader: 'Режим чтения',

  // Performance Center
  High: 'Высокое',
  Medium: 'Среднее',
  Low: 'Низкое',
  'Effects off': 'Эффекты выключены',
  'What Aether uses on this computer, as Electron reports it, refreshed every 2 seconds.':
    'Сколько ресурсов Aether использует на этом компьютере по данным Electron. Обновляется каждые 2 секунды.',
  Memory: 'Память',
  'All Aether processes': 'Все процессы Aether',
  CPU: 'Процессор',
  'Sum over processes; 100% is one core': 'Сумма по процессам; 100% — одно ядро',
  Processes: 'Процессы',
  Tabs: 'Вкладки',
  '{count} awake': 'активных: {count}',
  '{count} sleeping': 'спящих: {count}',
  'Start-up': 'Запуск',
  '{seconds} s': '{seconds} с',
  'Launch until the window was ready': 'От запуска до готовности окна',
  'Playing media': 'Воспроизводят медиа',
  'Never put to sleep': 'Никогда не усыпляются',
  'Running or paused': 'Идут или на паузе',
  'Need attention': 'Требуют внимания',
  'Stuck or crashed pages': 'Зависшие или упавшие страницы',
  'Pages that need attention': 'Страницы, которым нужно внимание',
  'A page that stopped responding can be closed without waiting for it. A crashed page can be loaded again.':
    'Зависшую страницу можно закрыть, не дожидаясь её. Упавшую страницу можно загрузить заново.',
  Crashed: 'Сбой',
  'Not responding': 'Не отвечает',
  'Close page': 'Закрыть страницу',
  Mode: 'Режим',
  'Sleeping tabs free memory and keep their place and history. Tabs playing audio or video, downloading, or with DevTools open never sleep.':
    'Спящие вкладки освобождают память, но сохраняют своё место и историю. Вкладки со звуком или видео, загрузками или открытыми DevTools не усыпляются.',
  'Performance mode': 'Режим производительности',
  'Tabs never sleep and effects stay at High under Auto.':
    'Вкладки не усыпляются, а в режиме «Авто» эффекты остаются на высоком качестве.',
  'Unused tabs sleep after 30 minutes; effects are High, or Medium on battery, under Auto.':
    'Неиспользуемые вкладки засыпают через 30 минут; в режиме «Авто» эффекты высокие, а от батареи — средние.',
  'Unused tabs sleep after 10 minutes, effects drop to Low under Auto, and no tab pictures are taken for the command palette.':
    'Неиспользуемые вкладки засыпают через 10 минут, в режиме «Авто» эффекты снижаются до низких, а снимки вкладок для палитры команд не делаются.',
  Balanced: 'Сбалансированный',
  Eco: 'Экономный',
  'Sleep tabs after': 'Усыплять вкладки через',
  'Overrides the mode. Leave on Automatic to use the mode’s value.':
    'Заменяет значение режима. Оставьте «Автоматически», чтобы использовать значение режима.',
  '{n} minutes': { one: '{n} минуту', few: '{n} минуты', many: '{n} минут', other: '{n} минуты' },
  '{n} hours': { one: '{n} час', few: '{n} часа', many: '{n} часов', other: '{n} часа' },
  Never: 'Никогда',
  'Visual effects': 'Визуальные эффекты',
  'In use: {quality}': 'Сейчас: {quality}',
  'High: animated background and liquid glass. Medium: slower, lighter background. Low: still background, less blur. Off: no blur or glass.':
    'Высокое: анимированный фон и «жидкое стекло». Среднее: более медленный и лёгкий фон. Низкое: неподвижный фон, меньше размытия. Выключено: без размытия и стекла.',
  'Visual effects quality': 'Качество визуальных эффектов',
  'Pause background animation when Aether is not focused': 'Останавливать анимацию фона, когда Aether не в фокусе',
  'Hardware acceleration': 'Аппаратное ускорение',
  'Takes effect after restarting Aether.': 'Вступит в силу после перезапуска Aether.',
  'Most demanding tabs': 'Самые требовательные вкладки',
  'Awake tabs by CPU, then memory. A sleeping tab keeps its place in the tab bar and loads again when you open it.':
    'Активные вкладки по нагрузке на процессор, затем по памяти. Спящая вкладка остаётся на панели и загрузится снова, когда вы её откроете.',
  '{n} tabs put to sleep.': {
    one: 'Усыплена {n} вкладка.',
    few: 'Усыплено {n} вкладки.',
    many: 'Усыплено {n} вкладок.',
    other: 'Усыплено {n} вкладки.',
  },
  'No tab could sleep: the others are visible, playing, downloading or already asleep.':
    'Ни одну вкладку нельзя усыпить: остальные видны на экране, воспроизводят медиа, загружают файлы или уже спят.',
  'Sleep inactive tabs now': 'Усыпить неактивные вкладки',
  'No awake tabs with their own process.': 'Нет активных вкладок с собственным процессом.',
  'Put {title} to sleep': 'Усыпить «{title}»',
  tab: 'вкладку',
  'Put to sleep': 'Усыпить',
  'That tab cannot sleep now: it is visible, playing, has DevTools open, or has unsaved changes.':
    'Эту вкладку сейчас нельзя усыпить: она видна на экране, воспроизводит медиа, в ней открыты DevTools или есть несохранённые изменения.',
  Type: 'Тип',
  Tab: 'Вкладка',

  // Reasons for the automatic effects quality
  'heavy effects are turned off': 'тяжёлые эффекты выключены',
  'the system asks for less transparency': 'система просит меньше прозрачности',
  'no graphics acceleration for animation': 'нет графического ускорения для анимации',
  'Eco mode': 'экономный режим',
  'running on battery': 'работа от батареи',
  'Balanced mode on mains power': 'сбалансированный режим от сети',

  // Downloads (page, list item and progress text)
  'Search downloads': 'Поиск по загрузкам',
  'Open folder': 'Открыть папку',
  'Clear finished': 'Убрать завершённые',
  'No downloads': 'Загрузок нет',
  'Can run programs': 'Может запускать программы',
  Pause: 'Пауза',
  Resume: 'Возобновить',
  'Show in folder': 'Показать в папке',
  'Remove from list': 'Убрать из списка',
  'This file can run programs on your computer. Open it only if you trust {source}.':
    'Этот файл может запускать программы на вашем компьютере. Открывайте его, только если доверяете {source}.',
  'its source': 'его источнику',
  'It came over an unencrypted (http) connection, so it may have been changed on the way.':
    'Файл получен по незашифрованному соединению (http), поэтому его могли изменить по пути.',
  'Saved as “{name}” because “{original}” was already in the folder.': 'Сохранён как «{name}», потому что «{original}» уже есть в папке.',
  'Open a file that can run programs': 'Открыть файл, который может запускать программы',
  'Open “{name}”? It can make changes to your computer.': 'Открыть «{name}»? Этот файл может вносить изменения на вашем компьютере.',
  'Open anyway': 'Всё равно открыть',
  '{minutes} min {seconds} s': '{minutes} мин {seconds} с',
  '{minutes} min': '{minutes} мин',
  '{hours} h {minutes} min': '{hours} ч {minutes} мин',
  '{size} B': '{size} Б',
  '{size} KB': '{size} КБ',
  '{size} MB': '{size} МБ',
  '{size} GB': '{size} ГБ',
  '{size} TB': '{size} ТБ',
  '{received} of {total}': '{received} из {total}',
  '{speed}/s': '{speed}/с',
  '{time} left': 'осталось {time}',
  'Paused · {size}': 'Пауза · {size}',
  Cancelled: 'Отменено',
  Failed: 'Не удалось загрузить',

  // About
  'Aether only looks for updates when you ask it to.': 'Aether ищет обновления, только когда вы об этом попросите.',
  'Updates are not available in this build.': 'В этой сборке обновления недоступны.',
  'Checking…': 'Проверка…',
  'You have the latest version.': 'У вас последняя версия.',
  'Version {version} is available.': 'Доступна версия {version}.',
  'Downloading version {version}… {percent}%': 'Загрузка версии {version}… {percent}%',
  'Version {version} is ready. Aether restarts to install it.': 'Версия {version} готова. Aether перезапустится, чтобы установить её.',
  'The update check failed: {message}': 'Не удалось проверить обновления: {message}',
  'unknown error': 'неизвестная ошибка',
  Updates: 'Обновления',
  Download: 'Скачать',
  'Restart and install': 'Перезапустить и установить',
  'Check for updates': 'Проверить обновления',
  'Version {version}': 'Версия {version}',
  'Under the hood': 'Под капотом',
  Platform: 'Платформа',
  'Profile folder': 'Папка профиля',
  'Good to know': 'Полезно знать',
  'Aether is built on Electron, which ships its own copy of Chromium. It updates when Aether updates.':
    'Aether построен на Electron, который поставляется со своей копией Chromium. Она обновляется вместе с Aether.',
  'Extensions are limited to what Electron supports. Many Chrome Web Store extensions will not work.':
    'Возможности расширений ограничены тем, что поддерживает Electron. Многие расширения из Chrome Web Store работать не будут.',
  'Web pages run in Chromium’s sandbox with context isolation; Aether does not turn these protections off.':
    'Веб-страницы работают в песочнице Chromium с изоляцией контекста; Aether не отключает эти защиты.',
  'The AI assistant only talks to the providers you configure, and only sees a page when you choose to share it.':
    'ИИ-ассистент обращается только к настроенным вами провайдерам и видит страницу, только когда вы решите ею поделиться.',

  // Bookmarks
  'Bookmarks bar': 'Панель закладок',
  'Other bookmarks': 'Другие закладки',
  'Imported {n} bookmarks.':
    { one: 'Импортирована {n} закладка.', few: 'Импортировано {n} закладки.', many: 'Импортировано {n} закладок.', other: 'Импортировано {n} закладки.' },
  '{n} links were left out because they are not a web address.':
    { one: '{n} ссылка пропущена: это не веб-адрес.', few: '{n} ссылки пропущены: это не веб-адреса.', many: '{n} ссылок пропущено: это не веб-адреса.', other: '{n} ссылки пропущено: это не веб-адреса.' },
  'The file was larger than the import limit, so only its first part was read.':
    'Файл больше лимита импорта, поэтому прочитана только его первая часть.',
  'No bookmarks were found in that file.': 'В этом файле не найдено закладок.',
  'New folder': 'Новая папка',
  'Search bookmarks and tags': 'Поиск по закладкам и тегам',
  'Import from HTML': 'Импорт из HTML',
  'Export to HTML': 'Экспорт в HTML',
  'Find duplicates': 'Найти дубликаты',
  Sort: 'Сортировка',
  'Sort bookmarks': 'Сортировка закладок',
  'Your order': 'Ваш порядок',
  'Newest first': 'Сначала новые',
  Address: 'Адрес',
  'No duplicate bookmarks.': 'Дубликатов закладок нет.',
  '{n} duplicate bookmarks.':
    { one: '{n} дубликат закладки.', few: '{n} дубликата закладок.', many: '{n} дубликатов закладок.', other: '{n} дубликата закладок.' },
  'The oldest copy of each page stays and keeps the tags of the others.':
    'Остаётся самая старая копия каждой страницы, и к ней переходят теги остальных.',
  'Removed {n} duplicate bookmarks.':
    { one: 'Удалён {n} дубликат закладки.', few: 'Удалено {n} дубликата закладок.', many: 'Удалено {n} дубликатов закладок.', other: 'Удалено {n} дубликата закладок.' },
  'Remove duplicates': 'Удалить дубликаты',
  Favorites: 'Избранное',
  Tags: 'Теги',
  'Add bookmark': 'Добавить закладку',
  'Add folder': 'Добавить папку',
  'Tags, separated by commas': 'Теги через запятую',
  'No matching bookmarks': 'Подходящих закладок нет',
  'This folder is empty': 'Папка пуста',
  Untitled: 'Без названия',
  'Remove from favorites': 'Убрать из избранного',
  'Add to favorites': 'Добавить в избранное',

  // History
  'Last hour': 'За последний час',
  'Last 24 hours': 'За последние 24 часа',
  'Last 7 days': 'За последние 7 дней',
  'Last 30 days': 'За последние 30 дней',
  'All time': 'За всё время',
  'Any time': 'Всё время',
  'Choose dates': 'Выбрать даты',
  Visits: 'Посещения',
  'Remove from history': 'Удалить из истории',
  'Search history': 'Поиск по истории',
  'Clear browsing data': 'Очистить историю просмотров',
  Date: 'Дата',
  From: 'От',
  To: 'До',
  'Group by site': 'Группировать по сайтам',
  'Nothing matches your search': 'Ничего не найдено',
  'No history yet': 'История пока пуста',
  '{n} pages': { one: '{n} страница', few: '{n} страницы', many: '{n} страниц', other: '{n} страницы' },

  // Error page
  'This connection is not private': 'Это подключение не защищено',
  'The site’s security certificate could not be verified, so Aether stopped loading it.':
    'Не удалось проверить сертификат безопасности сайта, поэтому Aether остановил его загрузку.',
  'No internet connection': 'Нет подключения к интернету',
  'Check your network connection and try again.': 'Проверьте подключение к сети и попробуйте снова.',
  'This site can’t be found': 'Сайт не найден',
  'The server address could not be found. Check the address for typos.':
    'Не удалось найти адрес сервера. Проверьте, нет ли в адресе опечаток.',
  'This site can’t be reached': 'Сайт недоступен',
  'The server refused the connection or took too long to respond.': 'Сервер отклонил подключение или слишком долго не отвечал.',
  'This page couldn’t be loaded': 'Не удалось загрузить страницу',
  'Something went wrong while loading the page.': 'При загрузке страницы что-то пошло не так.',

  // JSON formatter
  'JSON formatter': 'Форматирование JSON',
  Indent: 'Отступ',
  Minified: 'Сжатый',
  '{n} spaces': { one: '{n} пробел', few: '{n} пробела', many: '{n} пробелов', other: '{n} пробела' },
  'Copy result': 'Копировать результат',
  'Paste JSON here': 'Вставьте JSON сюда',

  // Extensions page and panel
  'Turned off': 'Выключено',
  'Manifest v{version}': 'Манифест v{version}',
  'Turn on {name}': 'Включить {name}',
  'Unpin {name} from the toolbar': 'Открепить {name} от панели инструментов',
  'Pin {name} to the toolbar': 'Закрепить {name} на панели инструментов',
  'Unpin from the toolbar': 'Открепить от панели инструментов',
  'Pin to the toolbar': 'Закрепить на панели инструментов',
  'This extension has no popup to open from the toolbar':
    'У этого расширения нет всплывающего окна, которое можно открыть с панели инструментов',
  '{name} options': 'Параметры {name}',
  'Options (open in the extensions panel)': 'Параметры (откроются в панели расширений)',
  'Remove {name}': 'Убрать «{name}»',
  'Remove from Aether (the folder stays on disk)': 'Убрать из Aether (папка останется на диске)',
  'Did not load: {error}': 'Не загрузилось: {error}',
  'Permissions: {list}': 'Разрешения: {list}',
  'Site access: {list}': 'Доступ к сайтам: {list}',
  'Load unpacked extension…': 'Загрузить распакованное расширение…',
  'Aether runs on Electron, which supports only part of the Chrome extensions API. Unpacked extensions with content scripts, background workers and popups usually work: open a popup from the extensions panel (Ctrl+Shift+X, or ⌘⇧X on a Mac) or pin it to the toolbar. The panel also works in Immersive and Pure modes. Each extension lists the permissions and manifest keys that Electron does not document as supported, so you can see in advance what may not work. Installing from the Chrome Web Store is not supported.':
    'Aether работает на Electron, который поддерживает только часть API расширений Chrome. Распакованные расширения с контент-скриптами, фоновыми воркерами и всплывающими окнами обычно работают: откройте всплывающее окно из панели расширений (Ctrl+Shift+X или ⌘⇧X на Mac) или закрепите его на панели инструментов. Панель работает и в режимах Immersive и Pure. Для каждого расширения показаны разрешения и ключи манифеста, поддержку которых Electron не документирует, — так заранее видно, что может не работать. Установка из Chrome Web Store не поддерживается.',
  'Search extensions': 'Поиск расширений',
  'No extensions loaded': 'Расширения не загружены',
  'No extension matches “{query}”.': 'Нет расширений по запросу «{query}».',
  'Back to extensions': 'Назад к расширениям',
  Options: 'Параметры',
  'Close extensions panel': 'Закрыть панель расширений',
  'No extensions loaded.': 'Расширения не загружены.',
  'Load unpacked…': 'Загрузить распакованное…',
  'Open {name}': 'Открыть {name}',
  'The page underneath keeps running. Clicking here moves the keyboard to the panel, just like clicking any other window.':
    'Страница под панелью продолжает работать. Щелчок здесь переводит ввод с клавиатуры на панель, как щелчок по любому другому окну.',

  // New tab dashboard
  Greeting: 'Приветствие',
  Clock: 'Часы',
  'Quick links': 'Быстрые ссылки',
  Recent: 'Недавние',
  Notes: 'Заметки',
  'To do': 'Задачи',
  Calendar: 'Календарь',
  Pomodoro: 'Помодоро',
  Continue: 'Продолжить',
  Workspaces: 'Рабочие пространства',
  'AI server': 'ИИ-сервер',
  'Local projects': 'Локальные проекты',
  'Good night': 'Доброй ночи',
  'Good morning': 'Доброе утро',
  'Good afternoon': 'Добрый день',
  'Good evening': 'Добрый вечер',
  '{seconds}s': '{seconds} с',
  'Search with {engine} or type an address': 'Ищите в {engine} или введите адрес',
  'Search or address': 'Поиск или адрес',
  'Add quick link': 'Добавить быструю ссылку',
  'Bookmarks on your bookmarks bar show up here.': 'Здесь появятся закладки с панели закладок.',
  'Pages you visit will show up here.': 'Здесь появятся страницы, которые вы посещаете.',
  'Write something…': 'Напишите что-нибудь…',
  'Add a task': 'Добавить задачу',
  'New task': 'Новая задача',
  'Nothing to do.': 'Задач нет.',
  'Delete task': 'Удалить задачу',
  'Previous month': 'Предыдущий месяц',
  'Next month': 'Следующий месяц',
  Focus: 'Фокус',
  Break: 'Перерыв',
  Start: 'Запустить',
  'Tabs you close and workspaces you archive show here, so you can pick up where you left off.':
    'Здесь появятся закрытые вкладки и архивированные рабочие пространства, чтобы вы могли продолжить с того же места.',
  '{n} tabs': { one: '{n} вкладка', few: '{n} вкладки', many: '{n} вкладок', other: '{n} вкладки' },
  'Manage workspaces and saved sets': 'Управление рабочими пространствами и сохранёнными наборами',
  'No AI connection yet.': 'Подключения к ИИ пока нет.',
  'Set one up': 'Настроить',
  'Open AI chat': 'Открыть чат с ИИ',
  'Check now': 'Проверить сейчас',
  'Add your local dev servers in Dev Studio, on the Local tab, and they show here.':
    'Добавьте локальные серверы разработки в Dev Studio на вкладке «Локальные», и они появятся здесь.',
  'Resize {name}': 'Изменить размер: {name}',
  Customize: 'Настроить',
  'Minimal: only the search box, no widgets': 'Минимализм: только поиск, без виджетов',
  'Your name for the greeting': 'Ваше имя для приветствия',
  'Add widget': 'Добавить виджет',
  Wallpaper: 'Обои',
  Liquid: 'Жидкий',
  Gradient: 'Градиент',
  Solid: 'Сплошной цвет',
  'Image or video…': 'Изображение или видео…',
  Dim: 'Затемнение',
  'Show wallpaper on new tabs': 'Показывать обои на новых вкладках',
  'Reset dashboard layout': 'Сбросить расположение виджетов',
  'Your dashboard is empty. Use {customize} to add widgets.': 'Здесь пока пусто. Нажмите {customize}, чтобы добавить виджеты.',

  // Reader mode and reading list
  Summarize: 'Кратко пересказать',
  'Key ideas': 'Ключевые идеи',
  'Translate into Russian': 'Перевести на русский',
  'Translate into English': 'Перевести на английский',
  'Translate into Uzbek': 'Перевести на узбекский',
  'Ask about the article': 'Спросить о статье',
  'Text size': 'Размер текста',
  'Line height': 'Межстрочный интервал',
  'Text width': 'Ширина текста',
  Sepia: 'Сепия',
  Serif: 'С засечками',
  Sans: 'Без засечек',
  Mono: 'Моноширинный',
  'Reading list': 'Список для чтения',
  'Articles you saved in reader mode. They open without a connection. Notes are kept with them.':
    'Статьи, сохранённые в режиме чтения. Они открываются без подключения к интернету. Заметки хранятся вместе с ними.',
  'Nothing saved yet': 'Пока ничего не сохранено',
  'Open an article, press the reader button in the address bar (or Ctrl+Alt+R), then Save offline.':
    'Откройте статью, нажмите кнопку режима чтения в адресной строке (или Ctrl+Alt+R), затем «Сохранить офлайн».',
  'saved {date}': 'сохранено {date}',
  notes: 'заметки',
  'This article is no longer open': 'Эта статья больше не открыта',
  'Articles you did not save are kept only while the browser runs. Go back to the page and open reader mode again.':
    'Несохранённые статьи хранятся, только пока работает браузер. Вернитесь на страницу и снова включите режим чтения.',
  'Saved for offline reading.': 'Сохранено для чтения офлайн.',
  'Removed from the reading list.': 'Удалено из списка для чтения.',
  'Original page': 'Исходная страница',
  Contents: 'Содержание',
  'Search in article': 'Поиск в статье',
  'Text and colours': 'Текст и цвета',
  'Ask AI': 'Спросить ИИ',
  'Summary or translation with your AI connection': 'Пересказ или перевод через ваше подключение к ИИ',
  'Opens the assistant with the article attached. Nothing is sent until you press Send.':
    'Откроет ассистента с прикреплённой статьёй. Ничего не отправится, пока вы не нажмёте «Отправить».',
  Bookmark: 'Добавить в закладки',
  'Bookmark the original page': 'Добавить исходную страницу в закладки',
  'Bookmarked.': 'Добавлено в закладки.',
  'This site asks browsers not to keep copies of its pages.': 'Этот сайт просит браузеры не хранить копии его страниц.',
  'Keep a copy to read without a connection': 'Сохранить копию для чтения без подключения',
  Saved: 'Сохранено',
  'Save offline': 'Сохранить офлайн',
  'Show the interface': 'Показать интерфейс',
  'Focus: hide the interface': 'Фокус: скрыть интерфейс',
  Dismiss: 'Скрыть',
  'Your notes on this article': 'Ваши заметки к статье',
  'Saved with the article.': 'Сохраняются вместе со статьёй.',
  'Kept while the browser runs. Save the article to keep them.': 'Хранятся, пока работает браузер. Сохраните статью, чтобы не потерять их.',
  'Reader theme': 'Тема режима чтения',
  Font: 'Шрифт',
  '{minutes} min read': '{minutes} мин чтения',
  'Shown in reader mode from {site}. The content belongs to its authors and publisher.':
    'Показано в режиме чтения с сайта {site}. Содержимое принадлежит авторам и издателю.',
  'A photo needs a model that accepts images (for example in the Vision or Math mode settings).':
    'Для фотографии нужна модель, которая принимает изображения (например, в настройках режимов Vision или Math).',
  'Check an answer yourself':
    'Проверить ответ самостоятельно',
  'Check my solution':
    'Проверить моё решение',
  'Checked numerically for real x from −100 to 100.':
    'Проверено численно для действительных x от −100 до 100.',
  'Correct: it matches the derivative at 60 sample points.':
    'Верно: совпадает с производной в 60 контрольных точках.',
  'Derivative of f(x), to check':
    'Производная f(x) для проверки',
  'Derivative to check':
    'Производная для проверки',
  'Derivatives':
    'Производные',
  'Domain':
    'ОДЗ',
  'Equation':
    'Уравнение',
  'Equations':
    'Уравнения',
  'Explain the topic':
    'Объяснить тему',
  'Function to draw':
    'Функция для графика',
  'Functions':
    'Функции',
  'Give a similar problem':
    'Дать похожую задачу',
  'Grades 10–11 and SAT. The assistant explains; Aether’s math engine checks the answers.':
    '10–11 классы и SAT. Ассистент объясняет, а математический движок Aether проверяет ответы.',
  'Graph':
    'График',
  'Hint':
    'Подсказка',
  'Inequalities':
    'Неравенства',
  'Inequality':
    'Неравенство',
  'Irrational equations':
    'Иррациональные уравнения',
  'Loading the graph…':
    'Загрузка графика…',
  'Logarithms':
    'Логарифмы',
  'Math Tutor':
    'Math Tutor (математика)',
  'Math engine check':
    'Проверка математическим движком',
  'Method of intervals':
    'Метод интервалов',
  'Missed roots: {roots}':
    'Пропущенные корни: {roots}',
  'My answer':
    'Мой ответ',
  'My solution':
    'Моё решение',
  'My solution (for “Check my solution”)':
    'Моё решение (для «Проверить моё решение»)',
  'No “Answer:” line to check.':
    'Нет строки «Answer:», нечего проверять.',
  'Not correct. The engine gets: {expected}':
    'Неверно. У движка получилось: {expected}',
  'Photo of the task':
    'Фото задания',
  'Photo of the task {n}':
    'Фото задания {n}',
  'Probability':
    'Теория вероятностей',
  'Progressions':
    'Прогрессии',
  'Roots found by the engine':
    'Корни, найденные движком',
  'SAT Math':
    'SAT Math',
  'Sends to {name} at {host} · {model}':
    'Отправляется в {name} ({host}) · {model}',
  'Show the answer':
    'Показать ответ',
  'Show the answer to this problem':
    'Показать ответ к этой задаче',
  'Solution by the method of intervals':
    'Решение методом интервалов',
  'Solve step by step':
    'Решить пошагово',
  'Systems of equations':
    'Системы уравнений',
  'Task':
    'Задание',
  'The answer could not be read as intervals, so it was not checked.':
    'Ответ не удалось прочитать как промежутки, поэтому он не проверен.',
  'The answer {answer} does not match.':
    'Ответ {answer} не совпадает.',
  'The answer {answer} matches.':
    'Ответ {answer} совпадает.',
  'The math engine could not read “{task}”: {message}':
    'Математический движок не смог прочитать «{task}»: {message}',
  'This sends the photo of the task to {name} at {host}, which is not this computer. Send it?':
    'Фото задания будет отправлено в {name} ({host}), это не этот компьютер. Отправить?',
  'Topic':
    'Тема',
  'Trigonometry':
    'Тригонометрия',
  'Type a function or a task to see its graph.':
    'Введите функцию или задание, чтобы увидеть график.',
  'Type the task or attach a photo of it first.':
    'Сначала введите задание или прикрепите его фото.',
  'Type the task, for example: sqrt(x + 3) = x - 3, or (x - 2)/(x + 1) >= 0':
    'Введите задание, например: sqrt(x + 3) = x - 3 или (x - 2)/(x + 1) >= 0',
  'Uses the task above. Type your values separated by commas, or intervals for an inequality.':
    'Берётся задание выше. Введите значения через запятую или промежутки для неравенства.',
  'correct, the equation holds':
    'верно, равенство выполняется',
  'f(x), for example x^2 - 4x + 3 (empty: both sides of the task)':
    'f(x), например x^2 - 4x + 3 (пусто: обе части задания)',
  'for example 6 or (-inf; -1) U [2; +inf)':
    'например 6 или (-inf; -1) U [2; +inf)',
  'outside the domain (an extraneous root)':
    'вне ОДЗ (посторонний корень)',
  'the equation does not hold':
    'равенство не выполняется',
  'The equation has very many roots (it looks periodic), so the engine only checks the given answers, not whether any are missing.':
    'У уравнения очень много корней (похоже, оно периодическое), поэтому движок проверяет только данные ответы, а не то, все ли корни найдены.',
  'AI Studio':
    'AI Studio',
  'AI code assistant':
    'AI-помощник по коду',
  'Applied to the editor. Ctrl+Z (⌘Z) undoes it.':
    'Изменение внесено в редактор. Ctrl+Z (⌘Z) отменит его.',
  'Ask about this file, or describe a component to generate…':
    'Спросите об этом файле или опишите компонент, который нужно создать…',
  'Changes to save in {file} (left: on disk, right: new)':
    'Изменения для сохранения в {file} (слева — на диске, справа — новое)',
  'Close the comparison':
    'Закрыть сравнение',
  'Coding mode · {name} at {host}':
    'Режим «Код» · {name} на {host}',
  'Compare changes':
    'Сравнение изменений',
  'Explain':
    'Объяснить',
  'Export file…':
    'Экспортировать файл…',
  'File name, for example component.tsx':
    'Имя файла, например component.tsx',
  'Find bugs':
    'Найти ошибки',
  'Folder: {name}':
    'Папка: {name}',
  'Generate':
    'Создать',
  'Loading the editor…':
    'Загрузка редактора…',
  'New file':
    'Новый файл',
  'New file name':
    'Имя нового файла',
  'No file open.':
    'Файл не открыт.',
  'Open folder…':
    'Открыть папку…',
  'Preview':
    'Просмотр',
  'Proposed change for {file} (left: now, right: proposed)':
    'Предложенное изменение для {file} (слева — сейчас, справа — предложение)',
  'Request to the assistant':
    'Запрос помощнику',
  'Review change {n} for {file}':
    'Посмотреть изменение {n} для {file}',
  'Save to disk…':
    'Сохранить на диск…',
  'Saved {file}.':
    'Файл {file} сохранён.',
  'Scratch workspace on this computer. Open a folder to work on a project.':
    'Черновое пространство на этом компьютере. Откройте папку, чтобы работать с проектом.',
  'Suggest a refactoring':
    'Предложить рефакторинг',
  'The save of {file} was undone.':
    'Сохранение {file} отменено.',
  'This sends {file} to {name} at {host}, which is not this computer. Send it?':
    'Файл {file} будет отправлен в {name} на {host}, а это не ваш компьютер. Отправить?',
  'Undo the save':
    'Отменить сохранение',
  'Write what you want first.':
    'Сначала напишите, что нужно сделать.',
  '{n} files were left out (not text, too large or too many).':
    'Пропущено файлов: {n} (не текст, слишком большие или их слишком много).',
  'AI connection in this workspace':
    'AI-подключение в этом пространстве',
  'AI mode in this workspace':
    'Режим AI в этом пространстве',
  'AI: the connection from Settings':
    'AI: подключение из настроек',
  'AI: the default mode':
    'AI: режим по умолчанию',
  'Always on':
    'Всегда включён',
  'Battery Saver':
    'Экономия батареи',
  'Battery Saver: on battery only':
    'Экономия батареи: только от батареи',
  'Blue':
    'Синий',
  'Change place':
    'Сменить место',
  'City for the weather':
    'Город для погоды',
  'Clear sky':
    'Ясно',
  'Close anyway':
    'Всё равно закрыть',
  'Cyan':
    'Бирюзовый',
  'Drizzle':
    'Морось',
  'Energy Saver':
    'Энергосбережение',
  'Exit fullscreen':
    'Выйти из полноэкранного режима',
  'Feels like {n}':
    'Ощущается как {n}',
  'Find':
    'Найти',
  'Fog':
    'Туман',
  'Green':
    'Зелёный',
  'Group colour':
    'Цвет группы',
  'If you close them, the text is lost.':
    'Если закрыть, этот текст пропадёт.',
  'Keep open':
    'Оставить открытыми',
  'Mainly clear':
    'Преимущественно ясно',
  'Memory Saver: sleep inactive tabs after':
    'Экономия памяти: усыплять неактивные вкладки через',
  'New tab opens: start page':
    'Новая вкладка: стартовая страница',
  'No place found with this name.':
    'Место с таким названием не найдено.',
  'Only the place you choose is sent to Open-Meteo, not your location.':
    'В Open-Meteo уходит только выбранное вами место, а не ваше местоположение.',
  'Overcast':
    'Пасмурно',
  'Page a new tab opens in this workspace':
    'Страница, которую открывает новая вкладка в этом пространстве',
  'Partly cloudy':
    'Переменная облачность',
  'Pink':
    'Розовый',
  'Purple':
    'Фиолетовый',
  'Rain':
    'Дождь',
  'Rain showers':
    'Ливень',
  'Red':
    'Красный',
  'Snow':
    'Снег',
  'Snow showers':
    'Снегопад',
  'Still background, less blur, no tab pictures for the palette, and inactive tabs sleep after 10 minutes at most. Battery Saver turns it on only while the computer runs on battery.':
    'Неподвижный фон, меньше размытия, без снимков вкладок для палитры, а неактивные вкладки засыпают не позже чем через 10 минут. Экономия батареи включает это только при работе от батареи.',
  'Tab layout in this workspace':
    'Расположение вкладок в этом пространстве',
  'Tabs on the left':
    'Вкладки слева',
  'Tabs on the right':
    'Вкладки справа',
  'Tabs: as in Aether Studio':
    'Вкладки: как в Aether Studio',
  'This AI connection does not exist any more.':
    'Этого AI-подключения больше нет.',
  'This address cannot be a start page.':
    'Этот адрес нельзя сделать стартовой страницей.',
  'Thunderstorm':
    'Гроза',
  'Unknown weather':
    'Погода неизвестна',
  'Weather':
    'Погода',
  'Weather data by Open-Meteo.com':
    'Данные о погоде: Open-Meteo.com',
  'Weather is not available right now. Check the connection and try again.':
    'Погода сейчас недоступна. Проверьте подключение и попробуйте ещё раз.',
  'Wind {n} km/h':
    'Ветер {n} км/ч',
  'Yellow':
    'Жёлтый',
  '{title} and {n} more tabs in the same process':
    '{title} и ещё вкладок в том же процессе: {n}',
};
