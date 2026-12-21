import type { Dictionary } from '../index';

/** The AI assistant: chat, saved chats, connections, modes and AI error messages. */
export const ai: Dictionary = {
  // Chat page and side panel
  'AI performance': 'Производительность ИИ',
  'Resize chat list': 'Изменить ширину списка чатов',
  'Show chat list': 'Показать список чатов',
  'Connection settings': 'Настройки подключения',
  'Add another connection': 'Добавить ещё одно подключение',

  // Connection bar
  Connection: 'Подключение',
  Model: 'Модель',
  '{model} (not on the server)': '{model} (нет на сервере)',
  'Choose a model': 'Выберите модель',
  'Model name': 'Название модели',
  'Check the connection and reload the model list': 'Проверить подключение и обновить список моделей',
  'Check connection': 'Проверить подключение',
  'Connection status': 'Состояние подключения',
  'Check again': 'Проверить снова',
  'Edit connection': 'Изменить подключение',
  'Use another connection:': 'Другое подключение:',
  '(paid service)': '(платный сервис)',

  // Connection status
  'Checking the connection…': 'Проверка подключения…',
  'Not checked yet': 'Ещё не проверено',
  'last connected {time}': 'последнее подключение: {time}',
  'Connected · {n} models': {
    one: 'Подключено · {n} модель',
    few: 'Подключено · {n} модели',
    many: 'Подключено · {n} моделей',
    other: 'Подключено · {n} модели',
  },
  '{ms} ms': '{ms} мс',
  'Connected, but no models are available': 'Подключено, но нет доступных моделей',
  'Not reachable': 'Недоступно',
  'Needs an API token': 'Нужен API-токен',
  'Connection problem': 'Проблема с подключением',
  'Open LM Studio on the computer at {host}.': 'Откройте LM Studio на компьютере {host}.',
  'In the Developer tab, turn on {button} (or run {command}).': 'На вкладке Developer включите {button} (или выполните {command}).',
  'Load a model (or run {command}), or turn on just-in-time loading.': 'Загрузите модель (или выполните {command}) либо включите загрузку по требованию (just-in-time).',
  'Make sure the port matches the address above (LM Studio uses 1234 by default).': 'Убедитесь, что порт совпадает с адресом выше (по умолчанию LM Studio использует 1234).',
  'Start Ollama (or run {command}).': 'Запустите Ollama (или выполните {command}).',
  'Download a model with {command} if you have none.': 'Если моделей нет, скачайте модель командой {command}.',
  'Start the server and check that the address and port are right.': 'Запустите сервер и проверьте адрес и порт.',
  'Invalid address': 'Неверный адрес',
  'This computer': 'Этот компьютер',
  Internet: 'Интернет',
  'Private network (Tailscale, encrypted by Tailscale)': 'Частная сеть (Tailscale, шифрование Tailscale)',
  'Private network (Tailscale)': 'Частная сеть (Tailscale)',
  'Private network, not encrypted (use https or a VPN such as Tailscale)': 'Частная сеть без шифрования (используйте https или VPN, например Tailscale)',
  'Private network': 'Частная сеть',

  // Messages
  Reasoning: 'Рассуждения',
  'Edit message': 'Изменить сообщение',
  'Save and send': 'Сохранить и отправить',
  'Thinking…': 'Думает…',
  'Waiting for the model…': 'Ожидание модели…',
  Regenerate: 'Сгенерировать заново',
  'Waiting for the previous answer to finish…': 'Ожидание окончания предыдущего ответа…',
  'Stopped.': 'Остановлено.',
  '{n} older messages were left out to fit the model’s context.': {
    one: '{n} старое сообщение не отправлено, чтобы уложиться в контекст модели.',
    few: '{n} старых сообщения не отправлены, чтобы уложиться в контекст модели.',
    many: '{n} старых сообщений не отправлено, чтобы уложиться в контекст модели.',
    other: '{n} старых сообщения не отправлено, чтобы уложиться в контекст модели.',
  },
  'first token {seconds} s': 'первый токен {seconds} с',
  'total {seconds} s': 'всего {seconds} с',
  '{speed} tok/s': '{speed} ток/с',
  '{n} tokens': { one: '{n} токен', few: '{n} токена', many: '{n} токенов', other: '{n} токена' },
  'cut off at the token limit': 'обрезано по лимиту токенов',
  loaded: 'загружена',
  'not loaded': 'не загружена',
  code: 'код',
  'Copy code': 'Копировать код',
  image: 'изображение',

  // Composer and attachments
  'Ask anything': 'Спросите что угодно',
  'Mode: {name}.': 'Режим: {name}.',
  'You can attach a page or text files; you will see what is sent first.':
    'Можно приложить страницу или текстовые файлы — перед отправкой вы увидите, что именно уйдёт.',
  'Remove {label}': 'Убрать «{label}»',
  '{n} characters': { one: '{n} символ', few: '{n} символа', many: '{n} символов', other: '{n} символа' },
  'Removed before sending: {list}.': 'Удалено перед отправкой: {list}.',
  'This text contains lines that look like instructions to an AI (for example “{example}”). It is sent as untrusted data and the assistant is told not to follow it, but check the answer with care.':
    'В этом тексте есть строки, похожие на инструкции для ИИ (например, «{example}»). Текст отправляется как недоверенные данные, и ассистенту сказано не выполнять такие инструкции, но проверяйте ответ внимательно.',
  'Show exactly what will be sent': 'Показать, что именно будет отправлено',
  'Selected text from {host}': 'Выделенный текст с {host}',
  'Selected text': 'Выделенный текст',
  'This page has no text that can be read.': 'На этой странице нет текста, который можно прочитать.',
  'Page: {title} (shortened)': 'Страница: {title} (сокращена)',
  'Page: {title}': 'Страница: {title}',
  'You can attach up to {count} files to one message.': 'К одному сообщению можно приложить не больше {count} файлов.',
  '{file}: only text files (code, Markdown, CSV, JSON, logs…) can be attached. Images and binary files are not sent.':
    '{file}: прикладывать можно только текстовые файлы (код, Markdown, CSV, JSON, логи…). Изображения и двоичные файлы не отправляются.',
  '{file} is larger than {size} KB.': '{file} больше {size} КБ.',
  'File: {name}': 'Файл: {name}',
  'Confirm sending': 'Подтверждение отправки',
  'This sends {items} to {provider} at {host}, a computer on your private network. It leaves this computer, so check that your organization allows sending this content there. Send it?':
    'Будет отправлено: {items} — в {provider} по адресу {host}, на компьютер в вашей частной сети. Данные покинут этот компьютер, поэтому убедитесь, что ваша организация разрешает отправлять их туда. Отправить?',
  'This sends {items} to {provider} at {host}, a service on the internet. It leaves this computer, so check that your organization allows sending this content there. Send it?':
    'Будет отправлено: {items} — в {provider} по адресу {host}, в сервис в интернете. Данные покинут этот компьютер, поэтому убедитесь, что ваша организация разрешает отправлять их туда. Отправить?',
  Send: 'Отправить',
  Dismiss: 'Скрыть',
  'Message {model}…': 'Сообщение для {model}…',
  'Connect a model first': 'Сначала подключите модель',
  Message: 'Сообщение',
  'Attach text files': 'Приложить текстовые файлы',
  'Attach text files (or drop them here)': 'Приложить текстовые файлы (или перетащите их сюда)',
  'Attach a page': 'Приложить страницу',
  'Attach a page…': 'Приложить страницу…',
  'Attach the text of {host}': 'Приложить текст страницы {host}',
  'Open a web page to attach it': 'Откройте веб-страницу, чтобы приложить её',
  'Include this page': 'Приложить эту страницу',
  'Generating…': 'Генерация…',
  'Stop the answer': 'Остановить ответ',

  // Saved chats
  'New chat': 'Новый чат',
  'Untitled chat': 'Чат без названия',
  'Actions for {title}': 'Действия с чатом «{title}»',
  'Chat name': 'Название чата',
  Folder: 'Папка',
  'No folder': 'Без папки',
  Text: 'Текст',
  'Delete for good': 'Удалить навсегда',
  'Folder name': 'Название папки',
  'Delete the folder; its chats are kept': 'Удалить папку; чаты из неё сохранятся',
  'New folder': 'Новая папка',
  'New folder name': 'Название новой папки',
  'Search chats': 'Поиск по чатам',
  'No chats match.': 'Подходящих чатов нет.',
  'Your chats are saved here, separately for each profile.': 'Здесь сохраняются ваши чаты, отдельно для каждого профиля.',

  // Chat export
  'Exported from Aether, chat started {time} UTC.': 'Экспортировано из Aether, чат начат {time} UTC.',
  Attachment: 'Вложение',
  You: 'Вы',
  Assistant: 'Ассистент',
  '(no answer)': '(нет ответа)',

  // AI performance monitor
  'Active requests': 'Активные запросы',
  Waiting: 'В очереди',
  'Server latency': 'Задержка сервера',
  'Time the last connection check took.': 'Сколько заняла последняя проверка подключения.',
  'Avg. first token': 'Ср. первый токен',
  'Avg. speed': 'Ср. скорость',
  'Completion tokens per second, from token counts the server reported.': 'Токенов ответа в секунду, по числу токенов, которое сообщил сервер.',
  'Errors (recent)': 'Ошибки (недавние)',
  'First token': 'Первый токен',
  Total: 'Всего',
  'Tokens in/out': 'Токены вх./вых.',
  Speed: 'Скорость',
  Result: 'Результат',
  'Error ({code})': 'Ошибка ({code})',
  Stopped: 'Остановлено',
  'No requests yet in this session.': 'В этом сеансе запросов ещё не было.',
  'Measured by Aether for this session. Token counts come from the server; “—” means the server did not report them. GPU and memory use are not shown because Aether cannot measure them on the AI server.':
    'Измерено Aether в этом сеансе. Число токенов сообщает сервер; «—» значит, что сервер его не сообщил. Загрузка GPU и памяти не показывается: Aether не может измерить её на сервере ИИ.',

  // Adding a connection
  'Connect an AI model': 'Подключить модель ИИ',
  'Connection template': 'Шаблон подключения',
  'Looking on this computer…': 'Поиск на этом компьютере…',
  'Find LM Studio or Ollama on this computer': 'Найти LM Studio или Ollama на этом компьютере',
  'No local server answered on the usual ports. Start the server in LM Studio or Ollama, or enter the address below.':
    'На обычных портах не ответил ни один локальный сервер. Запустите сервер в LM Studio или Ollama либо введите адрес ниже.',
  '{name} at {address}': '{name} по адресу {address}',
  '{n} models: {list}': {
    one: '{n} модель: {list}',
    few: '{n} модели: {list}',
    many: '{n} моделей: {list}',
    other: '{n} модели: {list}',
  },
  'No models listed yet': 'Моделей в списке пока нет',
  'Server type': 'Тип сервера',
  'Server address': 'Адрес сервера',
  'Enter the address of the server.': 'Введите адрес сервера.',
  'Never open LM Studio’s port to the internet; use a private network for remote access.':
    'Никогда не открывайте порт LM Studio в интернет; для удалённого доступа используйте частную сеть.',
  'Model (leave empty to pick from the server’s list)': 'Модель (оставьте пустым, чтобы выбрать из списка сервера)',
  'Chosen from the server’s list': 'Выбирается из списка сервера',
  'API key': 'API-ключ',
  'API token (only if LM Studio requires authentication)': 'API-токен (только если LM Studio требует аутентификацию)',
  'API key (optional)': 'API-ключ (необязательно)',
  'Leave empty to keep the saved key': 'Оставьте пустым, чтобы сохранить прежний ключ',
  'Stored encrypted with your system keychain, never in settings files.': 'Хранится в зашифрованном виде через системную связку ключей, никогда — в файлах настроек.',
  'System encryption is unavailable, so keys cannot be saved on this computer.': 'Системное шифрование недоступно, поэтому ключи нельзя сохранить на этом компьютере.',
  'This is a paid cloud service. Aether only uses it when you choose this connection; it never switches to it by itself.':
    'Это платный облачный сервис. Aether использует его, только когда вы выбираете это подключение, и никогда не переключается на него сам.',

  // Server types and connection templates
  'One key for many hosted models.': 'Один ключ для множества облачных моделей.',
  'Requires an OpenAI API key.': 'Нужен API-ключ OpenAI.',
  'Requires an Anthropic API key.': 'Нужен API-ключ Anthropic.',
  'Requires a Gemini API key.': 'Нужен API-ключ Gemini.',
  'Local models. Nothing leaves your computer.': 'Локальные модели. Ничего не покидает ваш компьютер.',
  'Local server started from LM Studio.': 'Локальный сервер, запущенный из LM Studio.',
  'OpenAI-compatible': 'Совместимый с OpenAI',
  'Any server that speaks the OpenAI chat API.': 'Любой сервер с чат-API в формате OpenAI.',
  'Home PC (this computer)': 'Домашний ПК (этот компьютер)',
  'LM Studio running on this computer. Nothing leaves it.': 'LM Studio на этом компьютере. Ничего не покидает его.',
  'Home PC (remote)': 'Домашний ПК (удалённо)',
  'LM Studio on your home computer, reached over a private network such as Tailscale. See the remote access guide.':
    'LM Studio на домашнем компьютере, доступ через частную сеть, например Tailscale. См. руководство по удалённому доступу.',
  'LM Studio’s local server.': 'Локальный сервер LM Studio.',
  'Ollama on this computer.': 'Ollama на этом компьютере.',
  'llama-server from llama.cpp, OpenAI-compatible API.': 'llama-server из llama.cpp, API, совместимый с OpenAI.',
  'Hosted models, paid by your OpenRouter key.': 'Облачные модели, оплата по вашему ключу OpenRouter.',
  'Hosted, paid by your OpenAI key.': 'В облаке, оплата по вашему ключу OpenAI.',
  'Hosted, paid by your Anthropic key.': 'В облаке, оплата по вашему ключу Anthropic.',
  'Hosted, paid by your Gemini key.': 'В облаке, оплата по вашему ключу Gemini.',
  'Any server with an OpenAI-compatible chat API.': 'Любой сервер с чат-API, совместимым с OpenAI.',

  // Model parameters
  Temperature: 'Температура',
  '0 to 2. Lower is steadier; empty uses the server’s default.': 'От 0 до 2. Чем ниже, тем стабильнее; если пусто, используется значение сервера.',
  'Max tokens in an answer': 'Максимум токенов в ответе',
  'Empty lets the server decide.': 'Если пусто, решает сервер.',
  'Top P': 'Top P',
  '0 to 1. Empty uses the server’s default.': 'От 0 до 1. Если пусто, используется значение сервера.',
  'Context to fit into (tokens)': 'Уложиться в контекст (токенов)',
  'Aether leaves out the oldest messages to stay within it. It does not change the model: set the context length in LM Studio when loading the model. Empty uses the length LM Studio reports.':
    'Чтобы уложиться в него, Aether не отправляет самые старые сообщения. Модель от этого не меняется: длину контекста задают в LM Studio при загрузке модели. Если пусто, используется длина, которую сообщает LM Studio.',
  Seed: 'Сид',
  'The same seed and prompt can repeat an answer, if the server supports it.': 'С тем же сидом и запросом ответ может повториться, если сервер это поддерживает.',
  'Repeat penalty': 'Штраф за повторы',
  'Sent only to LM Studio and OpenAI-compatible servers.': 'Отправляется только в LM Studio и на серверы, совместимые с OpenAI.',
  'Value out of range': 'Значение вне допустимого диапазона',
  'Model parameters': 'Параметры модели',
  'Up to 4 sequences, separated by commas. The answer stops when one appears.': 'До 4 последовательностей через запятую. Ответ останавливается, когда появляется одна из них.',
  'Stop sequences': 'Стоп-последовательности',
  'System prompt for this connection (added to every request, after the mode’s instructions)':
    'Системный запрос для этого подключения (добавляется к каждому запросу после инструкций режима)',
  'System prompt': 'Системный запрос',
  'GPU offload, quantization and the number of loaded models are set in LM Studio itself; the chat API cannot change them, so they are not offered here.':
    'Выгрузка на GPU, квантование и число загруженных моделей настраиваются в самой LM Studio; чат-API не может их изменить, поэтому здесь их нет.',
  'Context 8,192 tokens, temperature 0.3, answers up to 2,048 tokens': 'Контекст 8192 токена, температура 0,3, ответы до 2048 токенов',
  'Use suggested values for a local 30B model': 'Рекомендуемые значения для локальной модели 30B',
  'Reset to server defaults': 'Сбросить к значениям сервера',
  'The suggestion is a starting point, not a measured optimum. Lower the context if the model runs out of memory.':
    'Рекомендация — отправная точка, а не измеренный оптимум. Если модели не хватает памяти, уменьшите контекст.',

  // Modes
  'Mode name': 'Название режима',
  'Mode temperature': 'Температура режима',
  'Remove {name}': 'Убрать «{name}»',
  'Instructions for this mode, for example: Answer as a strict code reviewer.': 'Инструкции для этого режима, например: «Отвечай как строгий ревьюер кода».',
  'Mode instructions': 'Инструкции режима',
  '{name} (my version)': '{name} (моя версия)',
  'Modes and privacy': 'Режимы и конфиденциальность',
  'A mode adds instructions (and sometimes a temperature) to your requests. No mode gives the model web access, files or control of the browser.':
    'Режим добавляет к вашим запросам инструкции (а иногда и температуру). Ни один режим не даёт модели доступа к интернету, файлам или управления браузером.',
  'New mode from a preset': 'Новый режим на основе готового',
  'New mode from a preset…': 'Новый режим на основе готового…',
  'My mode': 'Мой режим',
  'New mode': 'Новый режим',
  'Mode for new chats': 'Режим для новых чатов',
  'Remove sensitive values before sending': 'Удалять конфиденциальные данные перед отправкой',
  'Card numbers, API keys and tokens, passwords written as “password: …”, IBANs and private keys in page text and attached files are replaced with placeholders. You always see the result before sending.':
    'Номера карт, API-ключи и токены, пароли вида «password: …», IBAN и закрытые ключи в тексте страниц и приложенных файлах заменяются заглушками. Перед отправкой вы всегда видите результат.',
  General: 'Общие',
  'Everyday questions and writing.': 'Повседневные вопросы и тексты.',
  Coding: 'Программирование',
  'Code, debugging and reviews, with a low temperature for steadier answers.': 'Код, отладка и ревью, с низкой температурой для более стабильных ответов.',
  Study: 'Учёба',
  'Explains step by step and checks understanding.': 'Объясняет шаг за шагом и проверяет понимание.',
  Research: 'Исследование',
  'Structured analysis of what you provide. It does not search the web.': 'Структурированный анализ того, что вы предоставили. Поиск в интернете не выполняется.',
  Summarize: 'Кратко пересказать',
  'Short summaries of pages, files and text.': 'Краткое изложение страниц, файлов и текста.',
  'Translate to Russian': 'Перевод на русский',
  'Translates the text you send into Russian.': 'Переводит отправленный текст на русский.',
  'Translate to English': 'Перевод на английский',
  'Translates the text you send into English.': 'Переводит отправленный текст на английский.',
  'Translate to Uzbek': 'Перевод на узбекский',
  'Translates the text you send into Uzbek (Latin script).': 'Переводит отправленный текст на узбекский (латиница).',
  'Your mode.': 'Ваш режим.',

  // Removed sensitive values
  '{n} card numbers': { one: '{n} номер карты', few: '{n} номера карт', many: '{n} номеров карт', other: '{n} номера карт' },
  '{n} API key or tokens': {
    one: '{n} API-ключ или токен',
    few: '{n} API-ключа или токена',
    many: '{n} API-ключей или токенов',
    other: '{n} API-ключа или токена',
  },
  '{n} passwords': { one: '{n} пароль', few: '{n} пароля', many: '{n} паролей', other: '{n} пароля' },
  '{n} private keys': { one: '{n} закрытый ключ', few: '{n} закрытых ключа', many: '{n} закрытых ключей', other: '{n} закрытых ключа' },
  '{n} IBANs': { one: '{n} IBAN', few: '{n} IBAN', many: '{n} IBAN', other: '{n} IBAN' },

  // Page context menu actions
  'Ask about the selection': 'Спросить о выделенном',
  'Explain the selection': 'Объяснить выделенное',
  'Explain this code': 'Объяснить этот код',
  'Summarize the selection': 'Кратко изложить выделенное',
  'Translate into Russian': 'Перевести на русский',
  'Translate into English': 'Перевести на английский',
  'Translate into Uzbek': 'Перевести на узбекский',
  'Explain this page': 'Объяснить эту страницу',
  'Summarize this article': 'Кратко изложить эту статью',
  'Find the key ideas': 'Найти ключевые идеи',
  'Make study notes': 'Составить учебный конспект',
  'Summarize the article': 'Кратко изложить статью',
  'Key ideas': 'Ключевые идеи',
  'Explain with AI': 'Объяснить с помощью ИИ',
  'Analyze this documentation': 'Проанализировать эту документацию',

  // Errors from the AI service and connection checks
  'Save the connection with a valid server address before adding its key.': 'Сначала сохраните подключение с правильным адресом сервера, затем добавьте ключ.',
  'Empty key': 'Пустой ключ',
  'Key is too long': 'Ключ слишком длинный',
  'The system keychain is not available, so the key cannot be stored securely.': 'Системная связка ключей недоступна, поэтому ключ нельзя надёжно сохранить.',
  'The server did not answer.': 'Сервер не ответил.',
  'Provider not found. Add it in Settings → AI assistant.': 'Провайдер не найден. Добавьте его в «Настройки → ИИ-ассистент».',
  'The server address is not valid.': 'Неверный адрес сервера.',
  'Enter a full server address, for example http://127.0.0.1:1234/v1.': 'Введите полный адрес сервера, например http://127.0.0.1:1234/v1.',
  'Put the API token in the token field, not in the address.': 'Укажите API-токен в поле токена, а не в адресе.',
  'Use an http:// or https:// address.': 'Используйте адрес http:// или https://.',
  'Use an https:// address for servers on the internet (http:// is only allowed on this computer and private networks).':
    'Для серверов в интернете используйте адрес https:// (http:// разрешён только на этом компьютере и в частных сетях).',
  'Provider error': 'Ошибка провайдера',
  'LM Studio is running but lists no models. Load a model in LM Studio (or run "lms load"), or turn on just-in-time model loading.':
    'LM Studio работает, но не показывает ни одной модели. Загрузите модель в LM Studio (или выполните «lms load») либо включите загрузку моделей по требованию (just-in-time).',
  '{name} is running but lists no models.': 'Сервер {name} работает, но не показывает ни одной модели.',
  'Choose a model for {name} first.': 'Сначала выберите модель для {name}.',
  'The model ran out of memory. In LM Studio, load it again with a shorter context length, fewer layers offloaded to the GPU or a smaller quantization, then try again.':
    'Модели не хватило памяти. Загрузите её в LM Studio заново с меньшей длиной контекста, меньшим числом слоёв на GPU или более сильным квантованием и попробуйте снова.',
  'The server ran out of memory for this model. Use a smaller model or a shorter context, then try again.':
    'Серверу не хватило памяти для этой модели. Выберите модель поменьше или более короткий контекст и попробуйте снова.',
  'The conversation is longer than the context the model was loaded with. Start a new chat, send less page text, or load the model with a longer context in LM Studio.':
    'Разговор длиннее контекста, с которым загружена модель. Начните новый чат, отправьте меньше текста страницы или загрузите модель в LM Studio с более длинным контекстом.',
  "The conversation is longer than the model's context window. Start a new chat or send less page text.":
    'Разговор длиннее контекстного окна модели. Начните новый чат или отправьте меньше текста страницы.',
  'No model is loaded in LM Studio. Load one in LM Studio (or run "lms load"), or turn on just-in-time model loading in its server settings.':
    'В LM Studio не загружена ни одна модель. Загрузите модель в LM Studio (или выполните «lms load») либо включите загрузку моделей по требованию (just-in-time) в настройках её сервера.',
  'The model "{model}" is not available on {name}. Download or load it in LM Studio, or pick another model from the list.':
    'Модель «{model}» недоступна на сервере {name}. Скачайте или загрузите её в LM Studio либо выберите другую модель из списка.',
  'The model "{model}" is not available on {name}. Pick another model from the list.': 'Модель «{model}» недоступна на сервере {name}. Выберите другую модель из списка.',
  "LM Studio refused the request ({status}) because it requires an API token. Create one in LM Studio's server settings and paste it in Settings → AI assistant.":
    'LM Studio отклоняет запрос ({status}): требуется API-токен. Создайте его в настройках сервера LM Studio и вставьте в «Настройки → ИИ-ассистент».',
  '{name} refused the request ({status}). Check the API key in Settings → AI assistant.': 'Сервер {name} отклонил запрос ({status}). Проверьте API-ключ в «Настройки → ИИ-ассистент».',
  '{name} has no model "{model}" or no chat API at {baseUrl}. Check the model and the address (it usually ends in /v1).':
    'У {name} нет модели «{model}» или чат-API по адресу {baseUrl}. Проверьте модель и адрес (обычно он заканчивается на /v1).',
  '{name} has no API at {baseUrl}. Check the address (for LM Studio it is usually http://127.0.0.1:1234/v1).':
    'У {name} нет API по адресу {baseUrl}. Проверьте адрес (для LM Studio это обычно http://127.0.0.1:1234/v1).',
  '{name} is limiting requests (429). Wait a moment and try again.': 'Сервер {name} ограничивает число запросов (429). Подождите немного и попробуйте снова.',
  '{name} had an error ({status}): {text}': 'Ошибка на стороне {name} ({status}): {text}',
  '{name} had an error ({status}).': 'Ошибка на стороне {name} ({status}).',
  '{name} answered {status}: {text}': 'Сервер {name} ответил {status}: {text}',
  '{name} answered {status}.': 'Сервер {name} ответил {status}.',
  '{name} did not answer within {seconds} s at {host}. Check that the server is running and reachable.':
    'Сервер {name} не ответил за {seconds} с по адресу {host}. Проверьте, что сервер запущен и доступен.',
  'The model did not start answering within {seconds} s. A large model may still be loading in LM Studio: wait and try again, or raise the limit in Settings → AI assistant.':
    'Модель не начала отвечать за {seconds} с. Возможно, большая модель ещё загружается в LM Studio: подождите и попробуйте снова или увеличьте лимит в «Настройки → ИИ-ассистент».',
  'The model did not start answering within {seconds} s. A large model may still be loading: wait and try again, or raise the limit in Settings → AI assistant.':
    'Модель не начала отвечать за {seconds} с. Возможно, большая модель ещё загружается: подождите и попробуйте снова или увеличьте лимит в «Настройки → ИИ-ассистент».',
  'The answer stopped for {seconds} s, so Aether ended the request.': 'Ответ не поступал {seconds} с, поэтому Aether завершил запрос.',
  'LM Studio is not answering at {host}. Open LM Studio, start the server in the Developer tab (or run "lms server start"), then check again.':
    'LM Studio не отвечает по адресу {host}. Откройте LM Studio, запустите сервер на вкладке Developer (или выполните «lms server start») и проверьте снова.',
  'Nothing is answering at {host}. Make sure {name} is running and the address is right.': 'По адресу {host} никто не отвечает. Убедитесь, что {name} запущен и адрес верный.',
  'The address {host} could not be found. Check the server address, and that your private network (for example Tailscale) is connected.':
    'Адрес {host} не найден. Проверьте адрес сервера и подключение к частной сети (например, Tailscale).',
  'The connection to {host} timed out. Check that the server is running and reachable.': 'Время подключения к {host} истекло. Проверьте, что сервер запущен и доступен.',
  'The certificate of {host} is not trusted, so Aether did not connect. Aether never skips certificate checks.':
    'Сертификату {host} нет доверия, поэтому Aether не стал подключаться. Aether никогда не пропускает проверку сертификатов.',
  'This computer is offline.': 'Этот компьютер не подключён к сети.',
  'The request failed.': 'Запрос не выполнен.',
  '{name} has no model API at {baseUrl}: the server answered, but not with a model list. Check the address (for LM Studio it is usually http://127.0.0.1:1234/v1).':
    'У {name} нет API моделей по адресу {baseUrl}: сервер ответил, но не списком моделей. Проверьте адрес (для LM Studio это обычно http://127.0.0.1:1234/v1).',
  '{name} has no chat API at {baseUrl}: the server answered, but not with a reply. Check the address (for LM Studio it is usually http://127.0.0.1:1234/v1).':
    'У {name} нет API чата по адресу {baseUrl}: сервер ответил, но без ответа модели. Проверьте адрес (для LM Studio это обычно http://127.0.0.1:1234/v1).',
  '{name} sent back an empty answer. Try again, or check the model in {name}.': '{name} вернул пустой ответ. Попробуйте ещё раз или проверьте модель в {name}.',
  'Magnitude could not get enough memory to load this model. Close other programs that use the GPU (for example LM Studio with a model loaded), stop other models in Magnitude, or pick a smaller quant, then try again.':
    'Magnitude не хватило памяти, чтобы загрузить эту модель. Закройте другие программы, которые используют видеокарту (например, LM Studio с загруженной моделью), остановите другие модели в Magnitude или выберите квант поменьше, затем попробуйте снова.',
  'The graphics card stopped responding while {name} ran the model. Try again; if it keeps happening, update the GPU driver or use a smaller model.':
    'Видеокарта перестала отвечать, пока {name} запускал модель. Попробуйте снова; если это повторяется, обновите драйвер видеокарты или выберите модель поменьше.',
  'Magnitude is not answering at {host}. Open the Magnitude app (or run "magnitude serve"), then check again. From another computer, turn on Network access in Magnitude first.':
    'Magnitude не отвечает по адресу {host}. Откройте приложение Magnitude (или выполните «magnitude serve»), затем проверьте снова. С другого компьютера сначала включите в Magnitude доступ по сети (Network access).',
  'Requires a DeepSeek API key.':
    'Нужен API-ключ DeepSeek.',
  'Local engine from magnitude.dev. Nothing leaves your computer.':
    'Локальный движок от magnitude.dev. Ничего не покидает ваш компьютер.',
  'Magnitude on this computer (the app or "magnitude serve").':
    'Magnitude на этом компьютере (приложение или «magnitude serve»).',
  'Hosted, paid by your DeepSeek key.':
    'Облачный сервис, оплата по вашему ключу DeepSeek.',
  'prompt {speed} tok/s':
    'запрос {speed} ток/с',
  'generation {speed} tok/s':
    'генерация {speed} ток/с',
  'images':
    'изображения',
  'Never open Magnitude’s port (10100) to the internet. For another computer, turn on Network access in Magnitude and use a private network such as Tailscale, with its API key.':
    'Никогда не открывайте порт Magnitude (10100) в интернет. Для другого компьютера включите в Magnitude доступ по сети (Network access) и используйте частную сеть, например Tailscale, с API-ключом Magnitude.',
  'Attached image {n}':
    'Прикреплённое изображение {n}',
  'You can attach up to {count} images to one message.':
    'К одному сообщению можно прикрепить не больше {count} изображений.',
  '{file} is too large or not a PNG, JPEG, WebP or GIF image.':
    '{file} слишком большой или это не изображение PNG, JPEG, WebP или GIF.',
  '{file}: only text files (code, Markdown, CSV, JSON, logs…) and images (PNG, JPEG, WebP, GIF) can be attached.':
    '{file}: можно прикреплять только текстовые файлы (код, Markdown, CSV, JSON, журналы…) и изображения (PNG, JPEG, WebP, GIF).',
  'Images to send':
    'Изображения для отправки',
  'Remove image {n}':
    'Убрать изображение {n}',
  '{model} does not accept images, according to the server. Choose a model that does, or the Vision mode with one.':
    'По данным сервера, {model} не принимает изображения. Выберите модель, которая их принимает, или режим Vision с такой моделью.',
  'This mode uses its own connection or model: {name} · {model}':
    'У этого режима своё подключение или модель: {name} · {model}',
  'the server’s model':
    'модель сервера',
  'Attach images':
    'Прикрепить изображения',
  'Attach images for a model that accepts them (or paste or drop them here)':
    'Прикрепить изображения для модели, которая их принимает (или вставьте или перетащите их сюда)',
  'Top K':
    'Top K',
  '1 to 1000. Sent only to Magnitude, LM Studio and OpenAI-compatible servers.':
    'От 1 до 1000. Отправляется только в Magnitude, LM Studio и OpenAI-совместимые серверы.',
  'For reasoning models that accept it. Not sent to DeepSeek, Ollama, Anthropic or Gemini.':
    'Для моделей с рассуждением, которые это принимают. Не отправляется в DeepSeek, Ollama, Anthropic и Gemini.',
  'Reasoning effort':
    'Глубина рассуждения',
  'Off asks for the whole answer at once. Speed figures then cover the whole answer.':
    'Если выключено, ответ приходит целиком. Тогда скорость считается по всему ответу сразу.',
  'Stream the answer as it is written':
    'Показывать ответ по мере написания',
  'GPU offload, Flash Attention, quantization and the number of loaded models are set in the engine itself (LM Studio, Magnitude); the chat API cannot change them, so they are not offered here.':
    'Выгрузка на GPU, Flash Attention, квантизация и число загруженных моделей настраиваются в самом движке (LM Studio, Magnitude); API чата не может их менять, поэтому здесь их нет.',
  'Model for each mode':
    'Модель для каждого режима',
  'Give a mode its own connection, model and values, for example a small model for Fast and a reasoning model for Deep thinking. Empty fields use the chat’s connection. Nothing switches to a paid service unless you choose it here.':
    'Задайте режиму своё подключение, модель и значения, например маленькую модель для Fast и модель с рассуждением для Deep thinking. Пустые поля берутся из подключения чата. На платный сервис ничего не переключается, если вы сами не выбрали его здесь.',
  '{mode}: {field} is out of range.':
    '{mode}: значение «{field}» вне допустимого диапазона.',
  'Chat’s connection':
    'Подключение чата',
  'Uses the chat’s connection':
    'Использует подключение чата',
  'Connection for {mode}':
    'Подключение для режима {mode}',
  'Connection’s model':
    'Модель подключения',
  'Model for {mode}':
    'Модель для режима {mode}',
  'Use the chat’s connection again':
    'Снова использовать подключение чата',
  'Most tasks: everyday questions and writing.':
    'Большинство задач: повседневные вопросы и тексты.',
  'Fast':
    'Fast (быстро)',
  'Short, quick answers. Give it a small model for speed.':
    'Короткие быстрые ответы. Для скорости назначьте ему маленькую модель.',
  'Deep thinking':
    'Deep thinking (глубокое размышление)',
  'Careful reasoning for hard questions. Slower; works best with a reasoning model.':
    'Тщательное рассуждение для сложных вопросов. Медленнее; лучше всего с моделью, умеющей рассуждать.',
  'Math':
    'Math (математика)',
  'Step-by-step solutions with formulas, a check of the answer and of the domain.':
    'Пошаговые решения с формулами, проверкой ответа и ОДЗ.',
  'Vision':
    'Vision (изображения)',
  'Questions about pictures you attach. Needs a model that accepts images.':
    'Вопросы о прикреплённых изображениях. Нужна модель, которая принимает изображения.',
  '{n} images': { one: '{n} изображение', few: '{n} изображения', many: '{n} изображений', other: '{n} изображения' },
  'Prompt speed (server)':
    'Скорость запроса (сервер)',
  'How fast the server read the prompt, as it reports itself. Only some servers (Magnitude, llama.cpp) report it.':
    'Как быстро сервер обработал запрос, по его собственным данным. Это сообщают только некоторые серверы (Magnitude, llama.cpp).',
  'Context used':
    'Занято контекста',
  'Tokens of the last request (prompt and answer) as a share of the context the server reports for the model.':
    'Токены последнего запроса (запрос и ответ) как доля контекста, который сервер указывает для модели.',
  'Generation speed reported by the server':
    'Скорость генерации по данным сервера',
  'Measured by Aether':
    'Измерено Aether',
  'Figures measured by Aether for requests in this session. “Prompt” and “generation” speeds are shown only when the server reports them itself (Magnitude, llama.cpp).':
    'Показатели, которые Aether измерил для запросов этого сеанса. Скорость обработки запроса и генерации показывается, только если сервер сообщает её сам (Magnitude, llama.cpp).',
  'What the operating system and Chromium report. The AI server’s own memory and VRAM use are not available through its API, so they are not shown.':
    'То, что сообщают операционная система и Chromium. Память и VRAM, которые занимает сам AI-сервер, через его API недоступны, поэтому не показываются.',
  'Memory (RAM)':
    'Память (RAM)',
  '{free} free of {total}':
    'свободно {free} из {total}',
  'Graphics card':
    'Видеокарта',
  'Not reported':
    'Не сообщается',
  'VRAM in use':
    'Занято VRAM',
  'Not available':
    'Недоступно',
  'Measurement history':
    'История измерений',
  'Averages per model over the requests saved on this computer (up to 500). Only figures and model names are kept, never what was asked or answered.':
    'Средние по каждой модели для запросов, сохранённых на этом компьютере (до 500). Хранятся только числа и названия моделей, но не вопросы и ответы.',
  'Clear history':
    'Очистить историю',
  'Requests':
    'Запросы',
  'Prompt (server)':
    'Запрос (сервер)',
  'Generation (server)':
    'Генерация (сервер)',
  'No measurements yet. Ask the assistant something, or run the benchmark below.':
    'Измерений пока нет. Задайте вопрос ассистенту или запустите бенчмарк ниже.',
  'AI Benchmark':
    'AI Benchmark',
  'The same short tasks with the same settings (temperature 0, up to 1,024 tokens) for each connection, one request at a time. Every answer is checked against the known result, so speed is shown next to accuracy. Results stay on this computer.':
    'Одни и те же короткие задачи с одинаковыми настройками (temperature 0, до 1024 токенов) для каждого подключения, по одному запросу за раз. Каждый ответ сверяется с известным результатом, поэтому рядом со скоростью видна точность. Результаты остаются на этом компьютере.',
  'Add a connection in Settings → AI assistant first.':
    'Сначала добавьте подключение в Настройках → AI-ассистент.',
  'Connections to test':
    'Подключения для проверки',
  'no model chosen':
    'модель не выбрана',
  'paid':
    'платно',
  'Task categories':
    'Категории задач',
  'Run benchmark':
    'Запустить бенчмарк',
  '{done} of {total} tasks':
    '{done} из {total} задач',
  'A paid service is ticked: its requests are billed to your key.':
    'Отмечен платный сервис: его запросы оплачиваются по вашему ключу.',
  'Earlier runs:':
    'Прошлые запуски:',
  'Delete this run':
    'Удалить этот запуск',
  'Connection and model':
    'Подключение и модель',
  'Correct':
    'Верно',
  '{correct} of {total}':
    '{correct} из {total}',
  'stopped before the end':
    'остановлен до конца',
  'Wrong':
    'Неверно',
  'Skipped: the server says this model does not accept images.':
    'Пропущено: по данным сервера, модель не принимает изображения.',
  'Skipped: the server does not say whether this model accepts images.':
    'Пропущено: сервер не сообщает, принимает ли модель изображения.',
  'expected: {answer}':
    'ожидалось: {answer}',
  'Algebra':
    'Алгебра',
  'Geometry':
    'Геометрия',
  'Logic':
    'Логика',
  'Programming':
    'Программирование',
  'Reading comprehension':
    'Понимание текста',
  'Images (Vision)':
    'Изображения (Vision)',
  'A benchmark is already running.':
    'Бенчмарк уже запущен.',
  'Show {n} answers': { one: 'Показать {n} ответ', few: 'Показать {n} ответа', many: 'Показать {n} ответов', other: 'Показать {n} ответа' },
  'Explain the difficult terms':
    'Объяснить сложные термины',
  'Make flashcards':
    'Сделать учебные карточки',
  'Ask about this page':
    'Спросить об этой странице',
  'Make flashcards from this page':
    'Сделать карточки по этой странице',
  'Analyze the tables on this page':
    'Проанализировать таблицы на странице',
  'Compare with other open pages':
    'Сравнить с другими открытыми страницами',
};
