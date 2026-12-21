import type { Dictionary } from '../index';

export const settings: Dictionary = {
  // Sections
  General: 'Общие',
  'Interface modes': 'Режимы интерфейса',
  'Workspaces & profiles': 'Рабочие пространства и профили',
  'Privacy & security': 'Конфиденциальность и безопасность',
  'AI assistant': 'ИИ-ассистент',
  'Keyboard shortcuts': 'Сочетания клавиш',
  Developer: 'Разработчикам',
  'Find a section': 'Найти раздел',

  // General
  'Applies to all browser pages, menus and messages. Websites are not translated.':
    'Действует на все страницы браузера, меню и сообщения. Сайты не переводятся.',
  'On startup': 'При запуске',
  'Restore tabs from last time': 'Восстанавливать вкладки прошлого сеанса',
  'Home page': 'Домашняя страница',
  'Opened by the Home button and new windows.': 'Открывается кнопкой «Домой» и в новых окнах.',
  'Search engine': 'Поисковая система',
  'Used by the address bar and the new tab page.': 'Используется в адресной строке и на странице новой вкладки.',
  'Custom…': 'Своя…',
  'Custom search address': 'Свой адрес поиска',
  'Use %s where the search words go, e.g. https://search.example/?q=%s':
    'Поставьте %s на место поискового запроса, например https://search.example/?q=%s',
  'Show history and bookmark suggestions while typing': 'Предлагать историю и закладки при вводе',
  Appearance: 'Оформление',
  'Themes, colours, transparency, layout and more live in Aether Studio.':
    'Темы, цвета, прозрачность, расположение и другое настраиваются в Aether Studio.',
  'Open Aether Studio': 'Открыть Aether Studio',
  Layout: 'Расположение',
  'Show sidebar': 'Показывать боковую панель',
  'Show bookmarks bar': 'Показывать панель закладок',
  'Sidebar side': 'Сторона боковой панели',
  Left: 'Слева',
  Right: 'Справа',

  // Interface modes
  'Interface mode': 'Режим интерфейса',
  'Window fullscreen, a page’s own fullscreen (like a video) and the interface mode are separate. You can always get back with Esc pressed twice or the exit shortcut.':
    'Полноэкранный режим окна, полноэкранный режим самой страницы (например, видео) и режим интерфейса не зависят друг от друга. Вернуться можно всегда: дважды нажмите Esc или сочетание для выхода.',
  'Exit fullscreen and restore the interface': 'Выйти из полноэкранного режима и вернуть интерфейс',
  'Always works, in every mode.': 'Работает всегда, в любом режиме.',
  'Reveal hidden panels': 'Показать скрытые панели',
  'Toggle window fullscreen': 'Полноэкранный режим окна',
  Behaviour: 'Поведение',
  'Reveal delay': 'Задержка появления',
  'How long the pointer rests at the screen edge before panels appear in Immersive mode.':
    'Сколько указатель должен пробыть у края экрана, прежде чем в режиме погружения появятся панели.',
  '{value} ms': '{value} мс',
  'Edge sensitivity': 'Чувствительность края',
  'Panel opacity': 'Непрозрачность панелей',
  Animation: 'Анимация',
  Slide: 'Сдвиг',
  Fade: 'Растворение',
  Scale: 'Масштаб',
  'Remember the mode for each site': 'Запоминать режим для каждого сайта',
  'Restore the standard interface after leaving window fullscreen':
    'Возвращать обычный интерфейс после выхода из полноэкранного режима окна',
  'Show a reminder of how to exit': 'Напоминать, как выйти',
  'Custom presets': 'Свои наборы',
  'New preset': 'Новый набор',
  'Add preset': 'Добавить набор',
  Preset: 'Набор',
  'Use now': 'Включить',
  'Delete preset': 'Удалить набор',
  'Show tabs': 'Показывать вкладки',
  'Show address bar': 'Показывать адресную строку',
  'Hide panels until revealed': 'Скрывать панели до вызова',
  'Floating panels': 'Плавающие панели',
  'Also enter window fullscreen': 'Также включать полноэкранный режим окна',
  'Reveal from edges': 'Показывать от краёв',
  top: 'сверху',
  bottom: 'снизу',
  left: 'слева',
  right: 'справа',
  Hotkey: 'Сочетание клавиш',
  'Remembered sites': 'Запомненные сайты',
  'Forget {host}': 'Забыть {host}',

  // Workspaces and profiles
  Workspaces: 'Рабочие пространства',
  'Each workspace keeps its own tabs, groups, colour, icon and, if you like, theme.':
    'У каждого рабочего пространства свои вкладки, группы, цвет, значок и, если хотите, тема.',
  'Add from template': 'Добавить из шаблона',
  'Add from template…': 'Добавить из шаблона…',
  'Workspace {n}': 'Пространство {n}',
  'Add workspace': 'Добавить пространство',
  Icon: 'Значок',
  'Workspace colour': 'Цвет пространства',
  Theme: 'Тема',
  'Global theme': 'Общая тема',
  Profile: 'Профиль',
  '{n} tabs': { one: '{n} вкладка', few: '{n} вкладки', many: '{n} вкладок', other: '{n} вкладки' },
  'Save these tabs as a set': 'Сохранить эти вкладки как набор',
  'Save tabs of {name}': 'Сохранить вкладки «{name}»',
  'Archive: keep the tabs as a set and close the workspace': 'В архив: сохранить вкладки как набор и закрыть пространство',
  'Archive {name}': 'Отправить «{name}» в архив',
  'Delete {name}': 'Удалить «{name}»',
  'Changing a workspace’s profile applies to tabs opened afterwards. Tabs that are already open keep their session.':
    'Новый профиль пространства действует для вкладок, открытых после изменения. Уже открытые вкладки сохраняют свой сеанс.',
  Profiles: 'Профили',
  'Profiles keep cookies, logins, cache and site storage completely separate.':
    'В профилях файлы cookie, входы в аккаунты, кеш и данные сайтов хранятся полностью раздельно.',
  'Clear data': 'Очистить данные',
  'New profile name': 'Название нового профиля',
  'Add profile': 'Добавить профиль',

  // Saved and archived tabs
  'Saved and archived tabs': 'Сохранённые и архивные вкладки',
  'A saved set keeps the addresses, titles and pins of a workspace’s tabs. Cookies and logins stay in the profile, and a set opens again in the profile it came from.':
    'Сохранённый набор хранит адреса, заголовки и закрепление вкладок пространства. Файлы cookie и входы в аккаунты остаются в профиле, а набор снова открывается в том же профиле.',
  'Default (profile was deleted)': 'По умолчанию (профиль удалён)',
  'Imported {n} spaces as saved sets.': {
    one: '{n} пространство импортировано как сохранённый набор.',
    few: '{n} пространства импортированы как сохранённые наборы.',
    many: '{n} пространств импортировано как сохранённые наборы.',
    other: '{n} пространства импортированы как сохранённые наборы.',
  },
  'Spaces exported.': 'Пространства экспортированы.',
  'Search saved sets by name, page title or address': 'Искать наборы по названию, заголовку страницы или адресу',
  'Search saved sets': 'Поиск по сохранённым наборам',
  'No saved sets match.': 'Подходящих наборов нет.',
  'Nothing saved yet. Use the save or archive button on a workspace.':
    'Пока ничего не сохранено. Нажмите кнопку сохранения или архива у рабочего пространства.',
  'Set name': 'Название набора',
  archived: 'в архиве',
  'Open as workspace': 'Открыть как пространство',
  'Delete saved set {name}': 'Удалить сохранённый набор «{name}»',

  // Privacy and security
  Privacy: 'Конфиденциальность',
  'Ask sites not to sell or share my data': 'Просить сайты не продавать и не передавать мои данные',
  'Sends the Global Privacy Control signal.': 'Отправляет сигнал Global Privacy Control.',
  'Warn before opening sites without HTTPS': 'Предупреждать перед открытием сайтов без HTTPS',
  'Clear cookies and site data when Aether closes': 'Удалять файлы cookie и данные сайтов при закрытии Aether',
  'Cookies and cached files': 'Файлы cookie и кеш',
  Cookies: 'Файлы cookie',
  '{n} cookies stored': {
    one: 'Сохранён {n} файл cookie',
    few: 'Сохранено {n} файла cookie',
    many: 'Сохранено {n} файлов cookie',
    other: 'Сохранено {n} файла cookie',
  },
  'Clear cookies': 'Удалить файлы cookie',
  'Cookies cleared': 'Файлы cookie удалены',
  'Cached images and files': 'Изображения и файлы в кеше',
  'Clear cache': 'Очистить кеш',
  'Cache cleared': 'Кеш очищен',
  'Browsing history': 'История просмотров',
  'Manage history': 'Управлять историей',
  'Site permissions': 'Разрешения сайтов',
  'Sites ask before using your camera, microphone, location or notifications. Your answers are listed here.':
    'Сайты спрашивают, прежде чем использовать камеру, микрофон, местоположение или уведомления. Здесь собраны ваши ответы.',
  'Reset all': 'Сбросить всё',
  'No saved permissions.': 'Сохранённых разрешений нет.',
  Allow: 'Разрешить',
  Block: 'Блокировать',
  Ask: 'Спрашивать',
  'Protections that are always on': 'Защита, которая включена всегда',
  'Web pages run in Chromium’s sandbox with context isolation and no Node.js access.':
    'Веб-страницы работают в песочнице Chromium с изоляцией контекста и без доступа к Node.js.',
  'Certificate errors stop the page; Aether has no option to ignore them.':
    'Ошибка сертификата останавливает загрузку страницы; игнорировать такие ошибки в Aether нельзя.',
  'Pop-ups and new windows can only open web addresses, never local programs.':
    'Всплывающие и новые окна могут открывать только веб-адреса, но не программы на компьютере.',
  'API keys are encrypted with your system keychain.': 'Ключи API шифруются системным хранилищем ключей.',

  // Downloads
  'Ask where to save each file': 'Спрашивать, куда сохранять каждый файл',
  'Download folder': 'Папка для загрузок',
  'Your system Downloads folder': 'Системная папка «Загрузки»',
  'Use default': 'Использовать стандартную',

  // AI assistant
  'You pick the provider and the model. Aether only sends what you type, and a page’s text only when you choose to include it.':
    'Провайдера и модель выбираете вы. Aether отправляет только то, что вы ввели, а текст страницы — только если вы сами решите его добавить.',
  'Ask before sending page content off this computer': 'Спрашивать перед отправкой содержимого страницы за пределы компьютера',
  'Applies to servers on your private network (for example your home PC over Tailscale) and on the internet. A server on this computer keeps everything here.':
    'Касается серверов в вашей частной сети (например, домашнего ПК через Tailscale) и в интернете. Сервер на этом компьютере оставляет всё здесь.',
  'Longest page text to send': 'Наибольший объём текста страницы для отправки',
  '{n} characters': { one: '{n} символ', few: '{n} символа', many: '{n} символов', other: '{n} символа' },
  'System encryption is not available, so API keys cannot be stored on this computer.':
    'Системное шифрование недоступно, поэтому ключи API нельзя хранить на этом компьютере.',
  Connections: 'Подключения',
  'Find local servers': 'Найти локальные серверы',
  'Add provider': 'Добавить провайдера',
  'Add provider…': 'Добавить провайдера…',
  'No LM Studio, Ollama or llama.cpp server answered on this computer’s usual ports.':
    'Ни один сервер LM Studio, Ollama или llama.cpp не ответил на стандартных портах этого компьютера.',
  '{name} at {address}': '{name} по адресу {address}',
  '{n} models': { one: '{n} модель', few: '{n} модели', many: '{n} моделей', other: '{n} модели' },
  Added: 'Добавлен',
  'No providers yet.': 'Провайдеров пока нет.',
  'Use this provider': 'Использовать этого провайдера',
  'Remove {name}': 'Убрать «{name}»',
  'Server address': 'Адрес сервера',
  Model: 'Модель',
  'Choose a model': 'Выберите модель',
  'Checking…': 'Проверка…',
  'Check connection': 'Проверить подключение',
  'Time limits (seconds):': 'Ограничения времени (в секундах):',
  Connect: 'Подключение',
  'First token': 'Первый токен',
  'Pause in answer': 'Пауза в ответе',
  '{label} time limit in seconds': 'Ограничение времени «{label}» в секундах',
  'Key saved. Type a new one to replace it.': 'Ключ сохранён. Введите новый, чтобы заменить его.',
  'API key': 'API-ключ',
  'API token (only if LM Studio requires authentication)': 'API-токен (только если LM Studio требует аутентификацию)',
  'API key (optional)': 'API-ключ (необязательно)',
  'Save key': 'Сохранить ключ',
  'Remove key': 'Удалить ключ',

  // Keyboard shortcuts
  'Click a shortcut and press the new keys. Esc cancels.': 'Нажмите на сочетание и введите новые клавиши. Esc — отмена.',
  Filter: 'Фильтр',
  'Press keys…': 'Нажмите клавиши…',
  'Not set': 'Не задано',
  'Clear shortcut': 'Удалить сочетание',
  'Also used by: {commands}': 'Также используется: {commands}',
  'Restore default': 'Вернуть по умолчанию',

  // Developer
  'Adds the Dev Studio button to the toolbar. The panel has page info with SEO and Open Graph tags, console errors, speed figures, an accessibility check, temporary CSS, responsive sizes, visual comparison, colour tools and more.':
    'Добавляет кнопку Dev Studio на панель инструментов. На панели — сведения о странице с тегами SEO и Open Graph, ошибки консоли, показатели скорости, проверка доступности, временный CSS, адаптивные размеры, визуальное сравнение, инструменты для цвета и многое другое.',
  'Show Dev Studio': 'Показывать Dev Studio',

  // Import, export and reset
  'Import, export and reset': 'Импорт, экспорт и сброс',
  'Export…': 'Экспорт…',
  'Import…': 'Импорт…',
  'Reset all settings': 'Сбросить все настройки',
  'Tabs, history and bookmarks are kept.': 'Вкладки, история и закладки сохранятся.',
  'Reset all settings to their defaults?': 'Сбросить все настройки до значений по умолчанию?',
  'Settings reset': 'Настройки сброшены',

  // Backup and restore
  "Backup, import & reset": "Резервная копия, импорт и сброс",
  "Backup and restore": "Резервное копирование и восстановление",
  "A backup is one file saved on this computer. It is not sync: nothing is uploaded, and changes you make later are not added to the file. Make a new backup when you want a newer copy.": "Резервная копия — это один файл на этом компьютере. Это не синхронизация: ничего не отправляется в сеть, а изменения, сделанные позже, в файл не попадают. Чтобы получить более свежую копию, создайте новую.",
  "What to include": "Что включить",
  "Interface settings": "Настройки интерфейса",
  "Language, appearance values, interface modes, layout, search, start-up, new tab page, reader and assistant options.": "Язык, параметры оформления, режимы интерфейса, расположение, поиск, запуск, страница новой вкладки, режим чтения и параметры ассистента.",
  "Custom themes and themes saved in Aether Studio.": "Собственные темы и темы, сохранённые в Aether Studio.",
  "The shortcuts you changed.": "Сочетания клавиш, которые вы изменили.",
  "AI modes": "Режимы ИИ",
  "Assistant modes you wrote, and the mode for new chats.": "Ваши режимы ассистента и режим для новых чатов.",
  "AI connections": "Подключения ИИ",
  "Name, type, address, model and parameters of each connection. Never the key.": "Название, тип, адрес, модель и параметры каждого подключения. Без ключа.",
  "Open workspaces and saved sets: names, icons, colours and tab addresses.": "Открытые рабочие пространства и сохранённые наборы: названия, значки, цвета и адреса вкладок.",
  "Bookmarks of this profile, with folders, tags and favourites.": "Закладки этого профиля с папками, метками и избранным.",
  "API keys and tokens are never included. History, cookies, passwords, downloads, open pages and chats are not included either. After restoring, enter the keys again in the AI assistant settings.": "Ключи API и токены никогда не включаются. История, файлы cookie, пароли, загрузки, открытые страницы и чаты тоже не включаются. После восстановления введите ключи заново в настройках ИИ-ассистента.",
  "Create backup": "Создать резервную копию",
  "Saves the parts you ticked to a file you choose.": "Сохраняет отмеченные части в файл, который вы выберете.",
  "Create backup…": "Создать резервную копию…",
  "Restore from backup": "Восстановить из резервной копии",
  "You see what the file holds and choose what to restore before anything changes.": "Сначала вы увидите, что есть в файле, и выберете, что восстановить; до этого ничего не изменится.",
  "Restore from backup…": "Восстановить из резервной копии…",
  "Backup from {date}": "Резервная копия от {date}",
  "Backup file {name}": "Файл резервной копии {name}",
  "Themes, AI modes and connections with the same id are updated, new ones are added, and nothing is removed. Workspaces are added as saved sets. Bookmarks go into a new folder. Interface settings and shortcuts replace the current ones; you can undo that.": "Темы, режимы и подключения ИИ с тем же идентификатором обновляются, новые добавляются, ничего не удаляется. Рабочие пространства добавляются как сохранённые наборы. Закладки попадают в новую папку. Настройки интерфейса и сочетания клавиш заменяют текущие; это можно отменить.",
  "replaces current values": "заменяет текущие значения",
  "adds, keeps what you have": "добавляет, ваше остаётся",
  "These connections had a key, which is not in the backup. Enter it again after restoring: {names}": "У этих подключений был ключ, но в резервную копию он не входит. Введите его заново после восстановления: {names}",
  "Some parts of the file could not be read and will be skipped: {parts}": "Некоторые части файла не удалось прочитать, они будут пропущены: {parts}",
  "Restore": "Восстановить",
  "Restore finished.": "Восстановление завершено.",
  "Keyboard shortcuts replaced.": "Сочетания клавиш заменены.",
  "{part}: {added} added, {updated} updated, {unchanged} already the same.": "{part}: добавлено — {added}, обновлено — {updated}, без изменений — {unchanged}.",
  "{part}: {n} skipped because the list is full or the id belongs to a built-in item.": "{part}: пропущено — {n}, потому что список заполнен или идентификатор принадлежит встроенному элементу.",
  "Enter the key again for: {names}": "Введите ключ заново для: {names}",
  "Backup saved.": "Резервная копия сохранена.",
  "Undo restore": "Отменить восстановление",
  "Puts back all settings as they were before the last restore ({date}), including themes, AI modes and connections. Settings changed since then go back too. Bookmarks and workspaces added by the restore stay; remove them by hand if you do not want them.": "Возвращает все настройки к состоянию до последнего восстановления ({date}), включая темы, режимы и подключения ИИ. Настройки, изменённые после него, тоже вернутся. Добавленные закладки и рабочие пространства останутся, удалите их вручную, если они не нужны.",
  "The settings from before the restore are back.": "Настройки, которые были до восстановления, возвращены.",
  "{n} sections": { one: "{n} раздел", few: "{n} раздела", many: "{n} разделов", other: "{n} раздела" },
  "{n} themes": { one: "{n} тема", few: "{n} темы", many: "{n} тем", other: "{n} темы" },
  "{n} changed shortcuts": { one: "{n} изменённое сочетание", few: "{n} изменённых сочетания", many: "{n} изменённых сочетаний", other: "{n} изменённых сочетания" },
  "{n} modes": { one: "{n} режим", few: "{n} режима", many: "{n} режимов", other: "{n} режима" },
  "{n} connections": { one: "{n} подключение", few: "{n} подключения", many: "{n} подключений", other: "{n} подключения" },
  "{n} workspaces or sets": { one: "{n} пространство или набор", few: "{n} пространства или набора", many: "{n} пространств или наборов", other: "{n} пространства или набора" },
  "{n} bookmarks": { one: "{n} закладка", few: "{n} закладки", many: "{n} закладок", other: "{n} закладки" },
  "{n} sections of interface settings replaced.": { one: "Заменён {n} раздел настроек интерфейса.", few: "Заменено {n} раздела настроек интерфейса.", many: "Заменено {n} разделов настроек интерфейса.", other: "Заменено {n} раздела настроек интерфейса." },
  "{n} saved sets added under Workspaces.": { one: "В «Рабочие пространства» добавлен {n} сохранённый набор.", few: "В «Рабочие пространства» добавлено {n} сохранённых набора.", many: "В «Рабочие пространства» добавлено {n} сохранённых наборов.", other: "В «Рабочие пространства» добавлено {n} сохранённых набора." },
  "{n} bookmarks added to the folder “{folder}”.": { one: "В папку «{folder}» добавлена {n} закладка.", few: "В папку «{folder}» добавлено {n} закладки.", many: "В папку «{folder}» добавлено {n} закладок.", other: "В папку «{folder}» добавлено {n} закладки." },
  "{n} items in the file are invalid and will be skipped.": { one: "{n} элемент файла неверен и будет пропущен.", few: "{n} элемента файла неверны и будут пропущены.", many: "{n} элементов файла неверны и будут пропущены.", other: "{n} элемента файла неверны и будут пропущены." },
  "{n} fields that looked like keys or passwords were ignored.": { one: "Пропущено {n} поле, похожее на ключ или пароль.", few: "Пропущено {n} поля, похожих на ключи или пароли.", many: "Пропущено {n} полей, похожих на ключи или пароли.", other: "Пропущено {n} поля, похожих на ключи или пароли." },
  "Export appearance to a file": "Экспортировать оформление в файл",
  "Theme, colours, layout and interface modes, as an Aether Studio file. Use a backup for everything else.": "Тема, цвета, расположение и режимы интерфейса в виде файла Aether Studio. Для всего остального используйте резервную копию.",
  "Appearance exported.": "Оформление экспортировано.",
  "Import appearance from a file": "Импортировать оформление из файла",
  "Replaces the current appearance with the one in an Aether Studio file.": "Заменяет текущее оформление оформлением из файла Aether Studio.",
  "Appearance imported.": "Оформление импортировано.",
  'No Magnitude, LM Studio, Ollama or llama.cpp server answered on this computer’s usual ports.':
    'На обычных портах этого компьютера не ответил ни Magnitude, ни LM Studio, ни Ollama, ни сервер llama.cpp.',
  'A laptop can use the AI server of your home computer (LM Studio, Magnitude, Ollama) over a private network you trust, such as your home Wi-Fi or a VPN like Tailscale: add a connection in AI assistant settings with the home computer’s private address. Never open these servers to the public internet. Connections and keys are not synced; add them on each computer.':
    'Ноутбук может пользоваться AI-сервером домашнего компьютера (LM Studio, Magnitude, Ollama) через частную сеть, которой вы доверяете: домашний Wi-Fi или VPN вроде Tailscale. Добавьте подключение в настройках AI-ассистента с частным адресом домашнего компьютера. Никогда не открывайте эти серверы в публичный интернет. Подключения и ключи не синхронизируются: добавьте их на каждом компьютере.',
  'Aether keeps bookmarks, workspaces, settings, themes, AI modes and the list of open tabs the same on your computers through a folder they share, such as a OneDrive, iCloud Drive, Google Drive, Dropbox or Syncthing folder. There is no account. Files are encrypted with your passphrase before they reach the folder. AI keys, passwords, cookies and history are never synced.':
    'Aether держит одинаковыми закладки, рабочие пространства, настройки, темы, режимы AI и список открытых вкладок на ваших компьютерах через общую папку: OneDrive, iCloud Drive, Google Drive, Dropbox или Syncthing. Аккаунт не нужен. Файлы шифруются вашей парольной фразой до того, как попадут в папку. Ключи AI, пароли, cookie и история никогда не синхронизируются.',
  'Also sync AI chats':
    'Синхронизировать и AI-чаты',
  'At least 10 characters. Use the same one on every computer. It is not stored; if you forget it, set up sync again in a new folder.':
    'Не меньше 10 символов. На всех компьютерах одна и та же. Она нигде не хранится: если забудете, настройте синхронизацию заново в новой папке.',
  'Choose a folder.':
    'Выберите папку.',
  'Choose folder…':
    'Выбрать папку…',
  'Choose the sync folder':
    'Выберите папку для синхронизации',
  'For example, Home PC':
    'Например, Домашний ПК',
  'If the folder already holds Aether sync files, this computer joins them and takes their settings. Deleting something is not synced: it stays on the other computers.':
    'Если в папке уже есть файлы синхронизации Aether, этот компьютер присоединится к ним и возьмёт их настройки. Удаление не синхронизируется: на других компьютерах удалённое останется.',
  'Last sync':
    'Последняя синхронизация',
  'Last written {time}':
    'Последняя запись: {time}',
  'Name of this computer':
    'Имя этого компьютера',
  'No folder chosen':
    'Папка не выбрана',
  'Not yet':
    'Ещё не было',
  'Off by default. Chats go to your other computers that also have this on, without the page or file text attached to messages. Deleting a chat on one computer does not delete it on the others.':
    'По умолчанию выключено. Чаты попадают на те ваши компьютеры, где это тоже включено, без текста страниц и файлов, прикреплённых к сообщениям. Удаление чата на одном компьютере не удаляет его на других.',
  'Open tabs as of each computer’s last sync. They open here only when you choose one.':
    'Открытые вкладки на момент последней синхронизации каждого компьютера. Здесь они открываются, только когда вы выберете вкладку.',
  'Other computers':
    'Другие компьютеры',
  'Passphrase':
    'Парольная фраза',
  'Setting up…':
    'Настройка…',
  'Stop syncing here':
    'Выключить синхронизацию здесь',
  'Stop syncing on this computer? Its file is removed from the folder; your data here and on the other computers stays.':
    'Выключить синхронизацию на этом компьютере? Его файл будет удалён из папки, а ваши данные здесь и на других компьютерах останутся.',
  'Sync':
    'Синхронизация',
  'Sync between computers':
    'Синхронизация между компьютерами',
  'Sync is not set up on this computer.':
    'На этом компьютере синхронизация не настроена.',
  'Sync now':
    'Синхронизировать сейчас',
  'Syncing…':
    'Синхронизация…',
  'Tabs on other computers':
    'Вкладки на других компьютерах',
  'The passphrase does not match the one this sync folder was set up with.':
    'Парольная фраза не совпадает с той, с которой настроена эта папка.',
  'The same folder on every computer. Aether puts aether-sync.json and a devices folder in it.':
    'Одна и та же папка на всех компьютерах. Aether кладёт в неё aether-sync.json и папку devices.',
  'The sync folder has a damaged aether-sync.json. Choose another folder or repair it from a copy.':
    'В папке синхронизации повреждён aether-sync.json. Выберите другую папку или восстановите файл из копии.',
  'This computer cannot keep the sync key safely, so sync cannot be turned on.':
    'Этот компьютер не может надёжно хранить ключ синхронизации, поэтому синхронизацию включить нельзя.',
  'Turn on sync':
    'Включить синхронизацию',
  'Use a passphrase of at least 10 characters.':
    'Используйте парольную фразу не короче 10 символов.',
  'Your home computer’s AI on a laptop':
    'AI домашнего компьютера на ноутбуке',
  '{n} AI chats added': {
    one: 'Добавлен {n} AI-чат',
    few: 'Добавлено {n} AI-чата',
    many: 'Добавлено {n} AI-чатов',
    other: 'Добавлено {n} AI-чата',
  },
  '{n} AI modes added or updated': {
    one: 'Добавлен или обновлён {n} режим AI',
    few: 'Добавлено или обновлено {n} режима AI',
    many: 'Добавлено или обновлено {n} режимов AI',
    other: 'Добавлено или обновлено {n} режима AI',
  },
  '{n} bookmarks added': {
    one: 'Добавлена {n} закладка',
    few: 'Добавлено {n} закладки',
    many: 'Добавлено {n} закладок',
    other: 'Добавлено {n} закладки',
  },
  '{n} files could not be read': {
    one: '{n} файл не удалось прочитать',
    few: '{n} файла не удалось прочитать',
    many: '{n} файлов не удалось прочитать',
    other: '{n} файла не удалось прочитать',
  },
  '{n} other computers': {
    one: '{n} другой компьютер',
    few: '{n} других компьютера',
    many: '{n} других компьютеров',
    other: '{n} другого компьютера',
  },
  '{n} settings sections taken': {
    one: 'Взят {n} раздел настроек',
    few: 'Взято {n} раздела настроек',
    many: 'Взято {n} разделов настроек',
    other: 'Взято {n} раздела настроек',
  },
  '{n} themes added or updated': {
    one: 'Добавлена или обновлена {n} тема',
    few: 'Добавлено или обновлено {n} темы',
    many: 'Добавлено или обновлено {n} тем',
    other: 'Добавлено или обновлено {n} темы',
  },
  '{n} workspaces added': {
    one: 'Добавлено {n} рабочее пространство',
    few: 'Добавлено {n} рабочих пространства',
    many: 'Добавлено {n} рабочих пространств',
    other: 'Добавлено {n} рабочего пространства',
  },
};
