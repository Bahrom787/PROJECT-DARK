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
};
