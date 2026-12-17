import type { Dictionary } from '../index';

export const pages: Dictionary = {
  // Page titles
  'AI Chat': 'AI bilan suhbat',
  'About Aether': 'Aether haqida',
  'Aether Studio': 'Aether Studio',
  History: 'Tarix',
  Bookmarks: 'Xatchoʻplar',
  Downloads: 'Yuklanmalar',
  Performance: 'Unumdorlik',
  Extensions: 'Kengaytmalar',
  Reader: 'Oʻqish rejimi',

  // Performance Center
  High: 'Yuqori',
  Medium: 'Oʻrtacha',
  Low: 'Past',
  'Effects off': 'Effektlar oʻchirilgan',
  'What Aether uses on this computer, as Electron reports it, refreshed every 2 seconds.':
    'Aether bu kompyuterda qancha resurs ishlatayotgani, Electron maʼlumotlariga koʻra. Har 2 soniyada yangilanadi.',
  Memory: 'Xotira',
  'All Aether processes': 'Aetherning barcha jarayonlari',
  CPU: 'Protsessor',
  'Sum over processes; 100% is one core': 'Jarayonlar yigʻindisi; 100% — bitta yadro',
  Processes: 'Jarayonlar',
  Tabs: 'Varaqlar',
  '{count} awake': 'faol: {count}',
  '{count} sleeping': 'uxlayotgan: {count}',
  'Start-up': 'Ishga tushish',
  '{seconds} s': '{seconds} s',
  'Launch until the window was ready': 'Ishga tushirishdan oyna tayyor boʻlguncha',
  'Playing media': 'Media ijro etilmoqda',
  'Never put to sleep': 'Hech qachon uxlatilmaydi',
  'Running or paused': 'Davom etmoqda yoki pauzada',
  'Need attention': 'Eʼtibor talab qiladi',
  'Stuck or crashed pages': 'Qotib qolgan yoki ishdan chiqqan sahifalar',
  'Pages that need attention': 'Eʼtibor talab qiladigan sahifalar',
  'A page that stopped responding can be closed without waiting for it. A crashed page can be loaded again.':
    'Javob bermay qolgan sahifani kutmasdan yopish mumkin. Ishdan chiqqan sahifani qayta yuklash mumkin.',
  Crashed: 'Ishdan chiqdi',
  'Not responding': 'Javob bermayapti',
  'Close page': 'Sahifani yopish',
  Mode: 'Rejim',
  'Sleeping tabs free memory and keep their place and history. Tabs playing audio or video, downloading, or with DevTools open never sleep.':
    'Uxlayotgan varaqlar xotirani boʻshatadi, lekin oʻz joyi va tarixini saqlaydi. Audio yoki video ijro etayotgan, fayl yuklayotgan yoki DevTools ochiq varaqlar uxlatilmaydi.',
  'Performance mode': 'Unumdorlik rejimi',
  'Tabs never sleep and effects stay at High under Auto.':
    'Varaqlar uxlatilmaydi, «Avto» rejimida effektlar yuqori sifatda qoladi.',
  'Unused tabs sleep after 30 minutes; effects are High, or Medium on battery, under Auto.':
    'Ishlatilmayotgan varaqlar 30 daqiqadan keyin uxlaydi; «Avto» rejimida effektlar yuqori, batareyada esa oʻrtacha.',
  'Unused tabs sleep after 10 minutes, effects drop to Low under Auto, and no tab pictures are taken for the command palette.':
    'Ishlatilmayotgan varaqlar 10 daqiqadan keyin uxlaydi, «Avto» rejimida effektlar pastga tushadi va buyruqlar palitrasi uchun varaq rasmlari olinmaydi.',
  Balanced: 'Muvozanatli',
  Eco: 'Tejamkor',
  'Sleep tabs after': 'Varaqlarni uxlatish vaqti',
  'Overrides the mode. Leave on Automatic to use the mode’s value.':
    'Rejim qiymatini almashtiradi. Rejim qiymatidan foydalanish uchun «Avtomatik»da qoldiring.',
  '{n} minutes': '{n} daqiqa',
  '{n} hours': '{n} soat',
  Never: 'Hech qachon',
  'Visual effects': 'Vizual effektlar',
  'In use: {quality}': 'Hozir: {quality}',
  'High: animated background and liquid glass. Medium: slower, lighter background. Low: still background, less blur. Off: no blur or glass.':
    'Yuqori: animatsiyali fon va «suyuq shisha». Oʻrtacha: sekinroq va yengilroq fon. Past: harakatsiz fon, kamroq xiralik. Oʻchiq: xiralik va shishasiz.',
  'Visual effects quality': 'Vizual effektlar sifati',
  'Pause background animation when Aether is not focused': 'Aether faol boʻlmaganda fon animatsiyasini toʻxtatish',
  'Hardware acceleration': 'Apparat tezlatish',
  'Takes effect after restarting Aether.': 'Aether qayta ishga tushirilgandan keyin kuchga kiradi.',
  'Most demanding tabs': 'Eng koʻp resurs talab qiladigan varaqlar',
  'Awake tabs by CPU, then memory. A sleeping tab keeps its place in the tab bar and loads again when you open it.':
    'Faol varaqlar protsessor yuklamasi, keyin xotira boʻyicha. Uxlayotgan varaq panelda oʻz joyida qoladi va ochganingizda qayta yuklanadi.',
  '{n} tabs put to sleep.': '{n} ta varaq uxlatildi.',
  'No tab could sleep: the others are visible, playing, downloading or already asleep.':
    'Hech bir varaqni uxlatib boʻlmadi: qolganlari ekranda koʻrinmoqda, media ijro etmoqda, fayl yuklamoqda yoki allaqachon uxlayapti.',
  'Sleep inactive tabs now': 'Nofaol varaqlarni hozir uxlatish',
  'No awake tabs with their own process.': 'Alohida jarayonga ega faol varaqlar yoʻq.',
  'Put {title} to sleep': '«{title}» varagʻini uxlatish',
  tab: 'varaq',
  'Put to sleep': 'Uxlatish',
  'That tab cannot sleep now: it is visible, playing, has DevTools open, or has unsaved changes.':
    'Bu varaqni hozir uxlatib boʻlmaydi: u ekranda koʻrinmoqda, media ijro etmoqda, DevTools ochiq yoki saqlanmagan oʻzgarishlar bor.',
  Type: 'Turi',
  Tab: 'Varaq',

  // Reasons for the automatic effects quality
  'heavy effects are turned off': 'ogʻir effektlar oʻchirilgan',
  'the system asks for less transparency': 'tizim kamroq shaffoflik soʻraydi',
  'no graphics acceleration for animation': 'animatsiya uchun grafik tezlatish yoʻq',
  'Eco mode': 'tejamkor rejim',
  'running on battery': 'batareyadan ishlamoqda',
  'Balanced mode on mains power': 'tarmoqdan muvozanatli rejim',
};
