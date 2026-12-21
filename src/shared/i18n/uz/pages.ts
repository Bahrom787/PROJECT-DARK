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

  // Downloads (page, list item and progress text)
  'Search downloads': 'Yuklanmalardan qidirish',
  'Open folder': 'Jildni ochish',
  'Clear finished': 'Tugaganlarini tozalash',
  'No downloads': 'Yuklanmalar yoʻq',
  'Can run programs': 'Dasturlarni ishga tushira oladi',
  Pause: 'Pauza',
  Resume: 'Davom ettirish',
  'Show in folder': 'Jildda koʻrsatish',
  'Remove from list': 'Roʻyxatdan olib tashlash',
  'This file can run programs on your computer. Open it only if you trust {source}.':
    'Bu fayl kompyuteringizda dasturlarni ishga tushira oladi. Uni faqat {source} ishonchli boʻlsa oching.',
  'its source': 'uning manbasi',
  'It came over an unencrypted (http) connection, so it may have been changed on the way.':
    'Fayl shifrlanmagan (http) ulanish orqali kelgan, shuning uchun yoʻlda oʻzgartirilgan boʻlishi mumkin.',
  'Saved as “{name}” because “{original}” was already in the folder.':
    'Jildda «{original}» allaqachon bor edi, shuning uchun «{name}» nomi bilan saqlandi.',
  'Open a file that can run programs': 'Dasturlarni ishga tushira oladigan faylni ochish',
  'Open “{name}”? It can make changes to your computer.': '«{name}» ochilsinmi? U kompyuteringizga oʻzgartirishlar kiritishi mumkin.',
  'Open anyway': 'Baribir ochish',
  '{minutes} min {seconds} s': '{minutes} daq. {seconds} s',
  '{minutes} min': '{minutes} daq.',
  '{hours} h {minutes} min': '{hours} soat {minutes} daq.',
  '{size} B': '{size} B',
  '{size} KB': '{size} KB',
  '{size} MB': '{size} MB',
  '{size} GB': '{size} GB',
  '{size} TB': '{size} TB',
  '{received} of {total}': '{received} / {total}',
  '{speed}/s': '{speed}/s',
  '{time} left': '{time} qoldi',
  'Paused · {size}': 'Pauzada · {size}',
  Cancelled: 'Bekor qilindi',
  Failed: 'Yuklab boʻlmadi',

  // About
  'Aether only looks for updates when you ask it to.': 'Aether yangilanishlarni faqat siz soʻraganingizda qidiradi.',
  'Updates are not available in this build.': 'Bu yigʻmada yangilanishlar mavjud emas.',
  'Checking…': 'Tekshirilmoqda…',
  'You have the latest version.': 'Sizda eng soʻnggi versiya.',
  'Version {version} is available.': '{version} versiyasi mavjud.',
  'Downloading version {version}… {percent}%': '{version} versiyasi yuklab olinmoqda… {percent}%',
  'Version {version} is ready. Aether restarts to install it.':
    '{version} versiyasi tayyor. Uni oʻrnatish uchun Aether qayta ishga tushadi.',
  'The update check failed: {message}': 'Yangilanishlarni tekshirib boʻlmadi: {message}',
  'unknown error': 'nomaʼlum xato',
  Updates: 'Yangilanishlar',
  Download: 'Yuklab olish',
  'Restart and install': 'Qayta ishga tushirish va oʻrnatish',
  'Check for updates': 'Yangilanishlarni tekshirish',
  'Version {version}': 'Versiya {version}',
  'Under the hood': 'Ichki tuzilishi',
  Platform: 'Platforma',
  'Profile folder': 'Profil jildi',
  'Good to know': 'Bilish foydali',
  'Aether is built on Electron, which ships its own copy of Chromium. It updates when Aether updates.':
    'Aether Electron asosida qurilgan, unda Chromiumning oʻz nusxasi bor. U Aether bilan birga yangilanadi.',
  'Extensions are limited to what Electron supports. Many Chrome Web Store extensions will not work.':
    'Kengaytmalar Electron qoʻllab-quvvatlaydigan imkoniyatlar bilan cheklangan. Chrome Web Store kengaytmalarining koʻpchiligi ishlamaydi.',
  'Web pages run in Chromium’s sandbox with context isolation; Aether does not turn these protections off.':
    'Veb-sahifalar Chromium qum qutisida (sandbox) kontekst izolyatsiyasi bilan ishlaydi; Aether bu himoyalarni oʻchirmaydi.',
  'The AI assistant only talks to the providers you configure, and only sees a page when you choose to share it.':
    'AI yordamchi faqat siz sozlagan provayderlar bilan bogʻlanadi va sahifani faqat siz uni ulashishni tanlaganingizda koʻradi.',

  // Bookmarks
  'Bookmarks bar': 'Xatchoʻplar paneli',
  'Other bookmarks': 'Boshqa xatchoʻplar',
  'Imported {n} bookmarks.': '{n} ta xatchoʻp import qilindi.',
  '{n} links were left out because they are not a web address.': '{n} ta havola qoʻshilmadi, chunki ular veb-manzil emas.',
  'The file was larger than the import limit, so only its first part was read.':
    'Fayl import chegarasidan katta, shuning uchun faqat uning birinchi qismi oʻqildi.',
  'No bookmarks were found in that file.': 'Bu faylda xatchoʻplar topilmadi.',
  'New folder': 'Yangi jild',
  'Search bookmarks and tags': 'Xatchoʻplar va teglardan qidirish',
  'Import from HTML': 'HTML fayldan import qilish',
  'Export to HTML': 'HTML faylga eksport qilish',
  'Find duplicates': 'Takrorlarni topish',
  Sort: 'Saralash',
  'Sort bookmarks': 'Xatchoʻplarni saralash',
  'Your order': 'Sizning tartibingiz',
  'Newest first': 'Avval yangilari',
  Address: 'Manzil',
  'No duplicate bookmarks.': 'Takroriy xatchoʻplar yoʻq.',
  '{n} duplicate bookmarks.': '{n} ta takroriy xatchoʻp.',
  'The oldest copy of each page stays and keeps the tags of the others.':
    'Har bir sahifaning eng eski nusxasi qoladi va boshqalarining teglarini oladi.',
  'Removed {n} duplicate bookmarks.': '{n} ta takroriy xatchoʻp oʻchirildi.',
  'Remove duplicates': 'Takrorlarni oʻchirish',
  Favorites: 'Saralanganlar',
  Tags: 'Teglar',
  'Add bookmark': 'Xatchoʻp qoʻshish',
  'Add folder': 'Jild qoʻshish',
  'Tags, separated by commas': 'Teglar, vergul bilan ajratilgan',
  'No matching bookmarks': 'Mos xatchoʻplar yoʻq',
  'This folder is empty': 'Bu jild boʻsh',
  Untitled: 'Nomsiz',
  'Remove from favorites': 'Saralanganlardan olib tashlash',
  'Add to favorites': 'Saralanganlarga qoʻshish',

  // History
  'Last hour': 'Soʻnggi bir soat',
  'Last 24 hours': 'Soʻnggi 24 soat',
  'Last 7 days': 'Soʻnggi 7 kun',
  'Last 30 days': 'Soʻnggi 30 kun',
  'All time': 'Butun vaqt davomida',
  'Any time': 'Istalgan vaqt',
  'Choose dates': 'Sanalarni tanlash',
  Visits: 'Tashriflar',
  'Remove from history': 'Tarixdan oʻchirish',
  'Search history': 'Tarixdan qidirish',
  'Clear browsing data': 'Koʻrish tarixini tozalash',
  Date: 'Sana',
  From: 'Dan',
  To: 'Gacha',
  'Group by site': 'Saytlar boʻyicha guruhlash',
  'Nothing matches your search': 'Hech narsa topilmadi',
  'No history yet': 'Tarix hozircha boʻsh',
  '{n} pages': '{n} ta sahifa',

  // Error page
  'This connection is not private': 'Bu ulanish maxfiy emas',
  'The site’s security certificate could not be verified, so Aether stopped loading it.':
    'Saytning xavfsizlik sertifikatini tekshirib boʻlmadi, shuning uchun Aether uni yuklashni toʻxtatdi.',
  'No internet connection': 'Internetga ulanish yoʻq',
  'Check your network connection and try again.': 'Tarmoqqa ulanishni tekshiring va qayta urinib koʻring.',
  'This site can’t be found': 'Sayt topilmadi',
  'The server address could not be found. Check the address for typos.': 'Server manzili topilmadi. Manzilda xato yoʻqligini tekshiring.',
  'This site can’t be reached': 'Saytga kirib boʻlmadi',
  'The server refused the connection or took too long to respond.': 'Server ulanishni rad etdi yoki juda uzoq javob bermadi.',
  'This page couldn’t be loaded': 'Sahifani yuklab boʻlmadi',
  'Something went wrong while loading the page.': 'Sahifani yuklashda nimadir notoʻgʻri ketdi.',

  // JSON formatter
  'JSON formatter': 'JSON formatlash',
  Indent: 'Chekinish',
  Minified: 'Siqilgan',
  '{n} spaces': '{n} ta boʻshliq',
  'Copy result': 'Natijani nusxalash',
  'Paste JSON here': 'JSONni shu yerga joylang',

  // Extensions page and panel
  'Turned off': 'Oʻchirilgan',
  'Manifest v{version}': 'Manifest v{version}',
  'Turn on {name}': 'Yoqish: {name}',
  'Unpin {name} from the toolbar': 'Asboblar panelidan ajratish: {name}',
  'Pin {name} to the toolbar': 'Asboblar paneliga mahkamlash: {name}',
  'Unpin from the toolbar': 'Asboblar panelidan ajratish',
  'Pin to the toolbar': 'Asboblar paneliga mahkamlash',
  'This extension has no popup to open from the toolbar': 'Bu kengaytmada asboblar panelidan ochiladigan qalqib chiquvchi oyna yoʻq',
  '{name} options': '{name} parametrlari',
  'Options (open in the extensions panel)': 'Parametrlar (kengaytmalar panelida ochiladi)',
  'Remove {name}': '«{name}»ni olib tashlash',
  'Remove from Aether (the folder stays on disk)': 'Aetherdan olib tashlash (jild diskda qoladi)',
  'Did not load: {error}': 'Yuklanmadi: {error}',
  'Permissions: {list}': 'Ruxsatlar: {list}',
  'Site access: {list}': 'Saytlarga kirish: {list}',
  'Load unpacked extension…': 'Arxivlanmagan kengaytmani yuklash…',
  'Aether runs on Electron, which supports only part of the Chrome extensions API. Unpacked extensions with content scripts, background workers and popups usually work: open a popup from the extensions panel (Ctrl+Shift+X, or ⌘⇧X on a Mac) or pin it to the toolbar. The panel also works in Immersive and Pure modes. Each extension lists the permissions and manifest keys that Electron does not document as supported, so you can see in advance what may not work. Installing from the Chrome Web Store is not supported.':
    'Aether Electron asosida ishlaydi, Electron esa Chrome kengaytmalari API imkoniyatlarining faqat bir qismini qoʻllab-quvvatlaydi. Kontent skriptlari, fon jarayonlari va qalqib chiquvchi oynalari bor arxivlanmagan kengaytmalar odatda ishlaydi: qalqib chiquvchi oynani kengaytmalar panelidan oching (Ctrl+Shift+X yoki Mac kompyuterda ⌘⇧X) yoki uni asboblar paneliga mahkamlang. Panel Immersive va Pure rejimlarida ham ishlaydi. Har bir kengaytma uchun Electron qoʻllab-quvvatlashini hujjatlashtirmagan ruxsatlar va manifest kalitlari koʻrsatiladi, shuning uchun nima ishlamasligi mumkinligini oldindan bilasiz. Chrome Web Store orqali oʻrnatish qoʻllab-quvvatlanmaydi.',
  'Search extensions': 'Kengaytmalarni qidirish',
  'No extensions loaded': 'Kengaytmalar yuklanmagan',
  'No extension matches “{query}”.': '«{query}» boʻyicha kengaytma topilmadi.',
  'Back to extensions': 'Kengaytmalarga qaytish',
  Options: 'Parametrlar',
  'Close extensions panel': 'Kengaytmalar panelini yopish',
  'No extensions loaded.': 'Kengaytmalar yuklanmagan.',
  'Load unpacked…': 'Arxivlanmaganini yuklash…',
  'Open {name}': 'Ochish: {name}',
  'The page underneath keeps running. Clicking here moves the keyboard to the panel, just like clicking any other window.':
    'Ostidagi sahifa ishlashda davom etadi. Bu yerni bosish klaviaturani panelga oʻtkazadi, xuddi boshqa oynani bosgandek.',

  // New tab dashboard
  Greeting: 'Salomlashish',
  Clock: 'Soat',
  'Quick links': 'Tezkor havolalar',
  Recent: 'Soʻnggilar',
  Notes: 'Qaydlar',
  'To do': 'Vazifalar',
  Calendar: 'Taqvim',
  Pomodoro: 'Pomodoro',
  Continue: 'Davom ettirish',
  Workspaces: 'Ish maydonlari',
  'AI server': 'AI server',
  'Local projects': 'Mahalliy loyihalar',
  'Good night': 'Xayrli tun',
  'Good morning': 'Xayrli tong',
  'Good afternoon': 'Xayrli kun',
  'Good evening': 'Xayrli kech',
  '{seconds}s': '{seconds} s',
  'Search with {engine} or type an address': '{engine} orqali qidiring yoki manzil kiriting',
  'Search or address': 'Qidiruv yoki manzil',
  'Add quick link': 'Tezkor havola qoʻshish',
  'Bookmarks on your bookmarks bar show up here.': 'Xatchoʻplar panelidagi xatchoʻplar shu yerda koʻrinadi.',
  'Pages you visit will show up here.': 'Siz kirgan sahifalar shu yerda koʻrinadi.',
  'Write something…': 'Biror narsa yozing…',
  'Add a task': 'Vazifa qoʻshish',
  'New task': 'Yangi vazifa',
  'Nothing to do.': 'Vazifalar yoʻq.',
  'Delete task': 'Vazifani oʻchirish',
  'Previous month': 'Oldingi oy',
  'Next month': 'Keyingi oy',
  Focus: 'Diqqat',
  Break: 'Tanaffus',
  Start: 'Boshlash',
  'Tabs you close and workspaces you archive show here, so you can pick up where you left off.':
    'Yopilgan varaqlar va arxivlangan ish maydonlari shu yerda koʻrinadi, shunda toʻxtagan joyingizdan davom ettirishingiz mumkin.',
  '{n} tabs': '{n} ta varaq',
  'Manage workspaces and saved sets': 'Ish maydonlari va saqlangan toʻplamlarni boshqarish',
  'No AI connection yet.': 'AI ulanishi hali yoʻq.',
  'Set one up': 'Sozlash',
  'Open AI chat': 'AI suhbatini ochish',
  'Check now': 'Hozir tekshirish',
  'Add your local dev servers in Dev Studio, on the Local tab, and they show here.':
    'Mahalliy ishlab chiqish serverlaringizni Dev Studio ichidagi «Mahalliy» boʻlimida qoʻshing, ular shu yerda koʻrinadi.',
  'Resize {name}': 'Oʻlchamini oʻzgartirish: {name}',
  Customize: 'Moslashtirish',
  'Minimal: only the search box, no widgets': 'Minimal: faqat qidiruv maydoni, vidjetlarsiz',
  'Your name for the greeting': 'Salomlashish uchun ismingiz',
  'Add widget': 'Vidjet qoʻshish',
  Wallpaper: 'Fon rasmi',
  Liquid: 'Suyuq',
  Gradient: 'Gradiyent',
  Solid: 'Bir rang',
  'Image or video…': 'Rasm yoki video…',
  Dim: 'Qoraytirish',
  'Show wallpaper on new tabs': 'Yangi varaqlarda fon rasmini koʻrsatish',
  'Reset dashboard layout': 'Vidjetlar joylashuvini asliga qaytarish',
  'Your dashboard is empty. Use {customize} to add widgets.': 'Panel boʻsh. Vidjet qoʻshish uchun {customize} tugmasini bosing.',

  // Reader mode and reading list
  Summarize: 'Qisqacha bayon qilish',
  'Key ideas': 'Asosiy gʻoyalar',
  'Translate into Russian': 'Rus tiliga tarjima qilish',
  'Translate into English': 'Ingliz tiliga tarjima qilish',
  'Translate into Uzbek': 'Oʻzbek tiliga tarjima qilish',
  'Ask about the article': 'Maqola haqida soʻrash',
  'Text size': 'Matn oʻlchami',
  'Line height': 'Qatorlar oraligʻi',
  'Text width': 'Matn kengligi',
  Sepia: 'Sepiya',
  Serif: 'Serifli',
  Sans: 'Serifsiz',
  Mono: 'Mono',
  'Reading list': 'Oʻqish roʻyxati',
  'Articles you saved in reader mode. They open without a connection. Notes are kept with them.':
    'Oʻqish rejimida saqlangan maqolalar. Ular internetsiz ochiladi. Qaydlar ular bilan birga saqlanadi.',
  'Nothing saved yet': 'Hozircha hech narsa saqlanmagan',
  'Open an article, press the reader button in the address bar (or Ctrl+Alt+R), then Save offline.':
    'Maqolani oching, manzil satridagi oʻqish rejimi tugmasini bosing (yoki Ctrl+Alt+R), soʻng «Oflayn saqlash»ni bosing.',
  'saved {date}': 'saqlangan: {date}',
  notes: 'qaydlar',
  'This article is no longer open': 'Bu maqola endi ochiq emas',
  'Articles you did not save are kept only while the browser runs. Go back to the page and open reader mode again.':
    'Saqlanmagan maqolalar faqat brauzer ishlayotganda saqlanadi. Sahifaga qayting va oʻqish rejimini qayta oching.',
  'Saved for offline reading.': 'Oflayn oʻqish uchun saqlandi.',
  'Removed from the reading list.': 'Oʻqish roʻyxatidan olib tashlandi.',
  'Original page': 'Asl sahifa',
  Contents: 'Mundarija',
  'Search in article': 'Maqoladan qidirish',
  'Text and colours': 'Matn va ranglar',
  'Ask AI': 'AIdan soʻrash',
  'Summary or translation with your AI connection': 'AI ulanishingiz orqali qisqacha bayon yoki tarjima',
  'Opens the assistant with the article attached. Nothing is sent until you press Send.':
    'Yordamchini maqola biriktirilgan holda ochadi. «Yuborish» tugmasini bosmaguningizcha hech narsa yuborilmaydi.',
  Bookmark: 'Xatchoʻplarga qoʻshish',
  'Bookmark the original page': 'Asl sahifani xatchoʻplarga qoʻshish',
  'Bookmarked.': 'Xatchoʻplarga qoʻshildi.',
  'This site asks browsers not to keep copies of its pages.': 'Bu sayt brauzerlardan sahifalarining nusxasini saqlamaslikni soʻraydi.',
  'Keep a copy to read without a connection': 'Internetsiz oʻqish uchun nusxasini saqlash',
  Saved: 'Saqlangan',
  'Save offline': 'Oflayn saqlash',
  'Show the interface': 'Interfeysni koʻrsatish',
  'Focus: hide the interface': 'Diqqat: interfeysni yashirish',
  Dismiss: 'Yopish',
  'Your notes on this article': 'Bu maqola boʻyicha qaydlaringiz',
  'Saved with the article.': 'Maqola bilan birga saqlanadi.',
  'Kept while the browser runs. Save the article to keep them.':
    'Brauzer ishlayotganda saqlanadi. Ularni saqlab qolish uchun maqolani saqlang.',
  'Reader theme': 'Oʻqish rejimi mavzusi',
  Font: 'Shrift',
  '{minutes} min read': '{minutes} daqiqalik oʻqish',
  'Shown in reader mode from {site}. The content belongs to its authors and publisher.':
    '{site} saytidan oʻqish rejimida koʻrsatilgan. Kontent mualliflari va nashriyotiga tegishli.',
  'A photo needs a model that accepts images (for example in the Vision or Math mode settings).':
    'Rasm uchun rasm qabul qiladigan model kerak (masalan, Vision yoki Math rejimi sozlamalarida).',
  'Check an answer yourself':
    'Javobni o‘zingiz tekshiring',
  'Check my solution':
    'Yechimimni tekshirish',
  'Checked numerically for real x from −100 to 100.':
    '−100 dan 100 gacha haqiqiy x uchun sonli tekshirildi.',
  'Correct: it matches the derivative at 60 sample points.':
    'To‘g‘ri: 60 ta nazorat nuqtasida hosila bilan mos keladi.',
  'Derivative of f(x), to check':
    'Tekshirish uchun f(x) hosilasi',
  'Derivative to check':
    'Tekshiriladigan hosila',
  'Derivatives':
    'Hosilalar',
  'Domain':
    'Aniqlanish sohasi',
  'Equation':
    'Tenglama',
  'Equations':
    'Tenglamalar',
  'Explain the topic':
    'Mavzuni tushuntirish',
  'Function to draw':
    'Grafik uchun funksiya',
  'Functions':
    'Funksiyalar',
  'Give a similar problem':
    'O‘xshash masala berish',
  'Grades 10–11 and SAT. The assistant explains; Aether’s math engine checks the answers.':
    '10–11-sinflar va SAT. Yordamchi tushuntiradi, Aether matematik dvigateli javoblarni tekshiradi.',
  'Graph':
    'Grafik',
  'Hint':
    'Maslahat',
  'Inequalities':
    'Tengsizliklar',
  'Inequality':
    'Tengsizlik',
  'Irrational equations':
    'Irratsional tenglamalar',
  'Loading the graph…':
    'Grafik yuklanmoqda…',
  'Logarithms':
    'Logarifmlar',
  'Math Tutor':
    'Math Tutor (matematika)',
  'Math engine check':
    'Matematik dvigatel tekshiruvi',
  'Method of intervals':
    'Oraliqlar usuli',
  'Missed roots: {roots}':
    'Tushirib qoldirilgan ildizlar: {roots}',
  'My answer':
    'Mening javobim',
  'My solution':
    'Mening yechimim',
  'My solution (for “Check my solution”)':
    'Mening yechimim («Yechimimni tekshirish» uchun)',
  'No “Answer:” line to check.':
    '«Answer:» qatori yo‘q, tekshiriladigan narsa yo‘q.',
  'Not correct. The engine gets: {expected}':
    'Noto‘g‘ri. Dvigatel natijasi: {expected}',
  'Photo of the task':
    'Topshiriq rasmi',
  'Photo of the task {n}':
    'Topshiriq rasmi {n}',
  'Probability':
    'Ehtimollar nazariyasi',
  'Progressions':
    'Progressiyalar',
  'Roots found by the engine':
    'Dvigatel topgan ildizlar',
  'SAT Math':
    'SAT Math',
  'Sends to {name} at {host} · {model}':
    '{name} ({host}) ga yuboriladi · {model}',
  'Show the answer':
    'Javobni ko‘rsatish',
  'Show the answer to this problem':
    'Bu masala javobini ko‘rsatish',
  'Solution by the method of intervals':
    'Oraliqlar usuli bilan yechim',
  'Solve step by step':
    'Bosqichma-bosqich yechish',
  'Systems of equations':
    'Tenglamalar sistemalari',
  'Task':
    'Topshiriq',
  'The answer could not be read as intervals, so it was not checked.':
    'Javobni oraliqlar sifatida o‘qib bo‘lmadi, shuning uchun tekshirilmadi.',
  'The answer {answer} does not match.':
    '{answer} javobi mos kelmaydi.',
  'The answer {answer} matches.':
    '{answer} javobi mos keladi.',
  'The math engine could not read “{task}”: {message}':
    'Matematik dvigatel «{task}» ni o‘qiy olmadi: {message}',
  'This sends the photo of the task to {name} at {host}, which is not this computer. Send it?':
    'Topshiriq rasmi {name} ({host}) ga yuboriladi, bu shu kompyuter emas. Yuborilsinmi?',
  'Topic':
    'Mavzu',
  'Trigonometry':
    'Trigonometriya',
  'Type a function or a task to see its graph.':
    'Grafikni ko‘rish uchun funksiya yoki topshiriq kiriting.',
  'Type the task or attach a photo of it first.':
    'Avval topshiriqni kiriting yoki uning rasmini biriktiring.',
  'Type the task, for example: sqrt(x + 3) = x - 3, or (x - 2)/(x + 1) >= 0':
    'Topshiriqni kiriting, masalan: sqrt(x + 3) = x - 3 yoki (x - 2)/(x + 1) >= 0',
  'Uses the task above. Type your values separated by commas, or intervals for an inequality.':
    'Yuqoridagi topshiriq olinadi. Qiymatlarni vergul bilan yoki tengsizlik uchun oraliqlarni kiriting.',
  'correct, the equation holds':
    'to‘g‘ri, tenglik bajariladi',
  'f(x), for example x^2 - 4x + 3 (empty: both sides of the task)':
    'f(x), masalan x^2 - 4x + 3 (bo‘sh: topshiriqning ikki tomoni)',
  'for example 6 or (-inf; -1) U [2; +inf)':
    'masalan 6 yoki (-inf; -1) U [2; +inf)',
  'outside the domain (an extraneous root)':
    'aniqlanish sohasidan tashqarida (begona ildiz)',
  'the equation does not hold':
    'tenglik bajarilmaydi',
  'The equation has very many roots (it looks periodic), so the engine only checks the given answers, not whether any are missing.':
    'Tenglamaning ildizlari juda ko‘p (davriy ko‘rinadi), shuning uchun dvigatel faqat berilgan javoblarni tekshiradi, barcha ildizlar topilganini emas.',
  'AI Studio':
    'AI Studio',
  'AI code assistant':
    'Kod bo‘yicha AI yordamchi',
  'Applied to the editor. Ctrl+Z (⌘Z) undoes it.':
    'O‘zgarish muharrirga kiritildi. Ctrl+Z (⌘Z) uni bekor qiladi.',
  'Ask about this file, or describe a component to generate…':
    'Bu fayl haqida so‘rang yoki yaratiladigan komponentni tasvirlang…',
  'Changes to save in {file} (left: on disk, right: new)':
    '{file} faylida saqlanadigan o‘zgarishlar (chapda — diskda, o‘ngda — yangi)',
  'Close the comparison':
    'Taqqoslashni yopish',
  'Coding mode · {name} at {host}':
    '«Kod» rejimi · {name}, {host}',
  'Compare changes':
    'O‘zgarishlarni taqqoslash',
  'Explain':
    'Tushuntirish',
  'Export file…':
    'Faylni eksport qilish…',
  'File name, for example component.tsx':
    'Fayl nomi, masalan component.tsx',
  'Find bugs':
    'Xatolarni topish',
  'Folder: {name}':
    'Jild: {name}',
  'Generate':
    'Yaratish',
  'Loading the editor…':
    'Muharrir yuklanmoqda…',
  'New file':
    'Yangi fayl',
  'New file name':
    'Yangi fayl nomi',
  'No file open.':
    'Fayl ochilmagan.',
  'Open folder…':
    'Jildni ochish…',
  'Preview':
    'Ko‘rib chiqish',
  'Proposed change for {file} (left: now, right: proposed)':
    '{file} uchun taklif qilingan o‘zgarish (chapda — hozir, o‘ngda — taklif)',
  'Request to the assistant':
    'Yordamchiga so‘rov',
  'Review change {n} for {file}':
    '{file} uchun {n}-o‘zgarishni ko‘rish',
  'Save to disk…':
    'Diskka saqlash…',
  'Saved {file}.':
    '{file} saqlandi.',
  'Scratch workspace on this computer. Open a folder to work on a project.':
    'Bu kompyuterdagi qoralama maydon. Loyiha bilan ishlash uchun jildni oching.',
  'Suggest a refactoring':
    'Refaktoring taklif qilish',
  'The save of {file} was undone.':
    '{file} saqlanishi bekor qilindi.',
  'This sends {file} to {name} at {host}, which is not this computer. Send it?':
    '{file} fayli {name} ({host}) ga yuboriladi, bu sizning kompyuteringiz emas. Yuborilsinmi?',
  'Undo the save':
    'Saqlashni bekor qilish',
  'Write what you want first.':
    'Avval nima qilish kerakligini yozing.',
  '{n} files were left out (not text, too large or too many).':
    '{n} ta fayl o‘tkazib yuborildi (matn emas, juda katta yoki juda ko‘p).',
  'AI connection in this workspace':
    'Bu maydondagi AI ulanishi',
  'AI mode in this workspace':
    'Bu maydondagi AI rejimi',
  'AI: the connection from Settings':
    'AI: sozlamalardagi ulanish',
  'AI: the default mode':
    'AI: standart rejim',
  'Always on':
    'Doim yoqilgan',
  'Battery Saver':
    'Batareyani tejash',
  'Battery Saver: on battery only':
    'Batareyani tejash: faqat batareyada',
  'Blue':
    'Ko‘k',
  'Change place':
    'Joyni o‘zgartirish',
  'City for the weather':
    'Ob-havo uchun shahar',
  'Clear sky':
    'Ochiq osmon',
  'Close anyway':
    'Baribir yopish',
  'Cyan':
    'Moviy',
  'Drizzle':
    'Mayda yomg‘ir',
  'Energy Saver':
    'Energiyani tejash',
  'Exit fullscreen':
    'To‘liq ekrandan chiqish',
  'Feels like {n}':
    '{n} kabi seziladi',
  'Find':
    'Topish',
  'Fog':
    'Tuman',
  'Green':
    'Yashil',
  'Group colour':
    'Guruh rangi',
  'If you close them, the text is lost.':
    'Yopilsa, bu matn yo‘qoladi.',
  'Keep open':
    'Ochiq qoldirish',
  'Mainly clear':
    'Asosan ochiq',
  'Memory Saver: sleep inactive tabs after':
    'Xotirani tejash: faol bo‘lmagan varaqlarni uxlatish vaqti',
  'New tab opens: start page':
    'Yangi varaq: boshlang‘ich sahifa',
  'No place found with this name.':
    'Bunday nomli joy topilmadi.',
  'Only the place you choose is sent to Open-Meteo, not your location.':
    'Open-Meteo’ga faqat siz tanlagan joy yuboriladi, joylashuvingiz emas.',
  'Overcast':
    'Bulutli',
  'Page a new tab opens in this workspace':
    'Bu maydonda yangi varaq ochadigan sahifa',
  'Partly cloudy':
    'Qisman bulutli',
  'Pink':
    'Pushti',
  'Purple':
    'Binafsha',
  'Rain':
    'Yomg‘ir',
  'Rain showers':
    'Jala',
  'Red':
    'Qizil',
  'Snow':
    'Qor',
  'Snow showers':
    'Qor yog‘ishi',
  'Still background, less blur, no tab pictures for the palette, and inactive tabs sleep after 10 minutes at most. Battery Saver turns it on only while the computer runs on battery.':
    'Harakatsiz fon, kamroq xiralik, palitra uchun varaq rasmlari yo‘q, faol bo‘lmagan varaqlar ko‘pi bilan 10 daqiqada uxlaydi. Batareyani tejash buni faqat kompyuter batareyada ishlaganda yoqadi.',
  'Tab layout in this workspace':
    'Bu maydonda varaqlar joylashuvi',
  'Tabs on the left':
    'Varaqlar chapda',
  'Tabs on the right':
    'Varaqlar o‘ngda',
  'Tabs: as in Aether Studio':
    'Varaqlar: Aether Studio’dagidek',
  'This AI connection does not exist any more.':
    'Bu AI ulanishi endi mavjud emas.',
  'This address cannot be a start page.':
    'Bu manzil boshlang‘ich sahifa bo‘la olmaydi.',
  'Thunderstorm':
    'Momaqaldiroq',
  'Unknown weather':
    'Ob-havo noma’lum',
  'Weather':
    'Ob-havo',
  'Weather data by Open-Meteo.com':
    'Ob-havo ma’lumotlari: Open-Meteo.com',
  'Weather is not available right now. Check the connection and try again.':
    'Ob-havo hozir mavjud emas. Ulanishni tekshirib, qayta urinib ko‘ring.',
  'Wind {n} km/h':
    'Shamol {n} km/soat',
  'Yellow':
    'Sariq',
  '{title} and {n} more tabs in the same process':
    '{title} va shu jarayondagi yana {n} ta varaq',
};
