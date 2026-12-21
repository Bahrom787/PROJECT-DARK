import type { Dictionary } from '../index';

export const settings: Dictionary = {
  // Sections
  General: 'Umumiy',
  'Interface modes': 'Interfeys rejimlari',
  'Workspaces & profiles': 'Ish maydonlari va profillar',
  'Privacy & security': 'Maxfiylik va xavfsizlik',
  'AI assistant': 'AI yordamchi',
  'Keyboard shortcuts': 'Tezkor tugmalar',
  Developer: 'Dasturchilar uchun',
  'Find a section': 'Boʻlimni topish',

  // General
  'Applies to all browser pages, menus and messages. Websites are not translated.':
    'Brauzerning barcha sahifalari, menyulari va xabarlariga taʼsir qiladi. Saytlar tarjima qilinmaydi.',
  'On startup': 'Ishga tushganda',
  'Restore tabs from last time': 'Oldingi seans varaqlarini tiklash',
  'Home page': 'Bosh sahifa',
  'Opened by the Home button and new windows.': '«Bosh sahifa» tugmasi va yangi oynalarda ochiladi.',
  'Search engine': 'Qidiruv tizimi',
  'Used by the address bar and the new tab page.': 'Manzil satri va yangi varaq sahifasida ishlatiladi.',
  'Custom…': 'Maxsus…',
  'Custom search address': 'Maxsus qidiruv manzili',
  'Use %s where the search words go, e.g. https://search.example/?q=%s':
    'Qidiruv soʻzlari turadigan joyga %s qoʻying, masalan https://search.example/?q=%s',
  'Show history and bookmark suggestions while typing': 'Yozayotganda tarix va xatchoʻplardan takliflar koʻrsatish',
  Appearance: 'Koʻrinish',
  'Themes, colours, transparency, layout and more live in Aether Studio.':
    'Mavzular, ranglar, shaffoflik, joylashuv va boshqalar Aether Studioʼda sozlanadi.',
  'Open Aether Studio': 'Aether Studioʼni ochish',
  Layout: 'Joylashuv',
  'Show sidebar': 'Yon panelni koʻrsatish',
  'Show bookmarks bar': 'Xatchoʻplar panelini koʻrsatish',
  'Sidebar side': 'Yon panel tomoni',
  Left: 'Chapda',
  Right: 'Oʻngda',

  // Interface modes
  'Interface mode': 'Interfeys rejimi',
  'Window fullscreen, a page’s own fullscreen (like a video) and the interface mode are separate. You can always get back with Esc pressed twice or the exit shortcut.':
    'Oynaning toʻliq ekrani, sahifaning oʻz toʻliq ekrani (masalan, video) va interfeys rejimi bir-biridan alohida. Esc tugmasini ikki marta bosib yoki chiqish tugmalari bilan har doim qaytishingiz mumkin.',
  'Exit fullscreen and restore the interface': 'Toʻliq ekrandan chiqish va interfeysni tiklash',
  'Always works, in every mode.': 'Har doim, istalgan rejimda ishlaydi.',
  'Reveal hidden panels': 'Yashirin panellarni koʻrsatish',
  'Toggle window fullscreen': 'Oynani toʻliq ekranga oʻtkazish',
  Behaviour: 'Xatti-harakat',
  'Reveal delay': 'Paydo boʻlish kechikishi',
  'How long the pointer rests at the screen edge before panels appear in Immersive mode.':
    'Chuqur rejimda panellar paydo boʻlishi uchun koʻrsatkich ekran chetida qancha turishi kerakligi.',
  '{value} ms': '{value} ms',
  'Edge sensitivity': 'Chet sezgirligi',
  'Panel opacity': 'Panellar xiraligi',
  Animation: 'Animatsiya',
  Slide: 'Siljish',
  Fade: 'Erish',
  Scale: 'Kattalashish',
  'Remember the mode for each site': 'Har bir sayt uchun rejimni eslab qolish',
  'Restore the standard interface after leaving window fullscreen':
    'Oynaning toʻliq ekranidan chiqqach odatiy interfeysni tiklash',
  'Show a reminder of how to exit': 'Qanday chiqishni eslatib turish',
  'Custom presets': 'Maxsus toʻplamlar',
  'New preset': 'Yangi toʻplam',
  'Add preset': 'Toʻplam qoʻshish',
  Preset: 'Toʻplam',
  'Use now': 'Hozir yoqish',
  'Delete preset': 'Toʻplamni oʻchirish',
  'Show tabs': 'Varaqlarni koʻrsatish',
  'Show address bar': 'Manzil satrini koʻrsatish',
  'Hide panels until revealed': 'Panellarni chaqirilguncha yashirish',
  'Floating panels': 'Suzuvchi panellar',
  'Also enter window fullscreen': 'Oynani ham toʻliq ekranga oʻtkazish',
  'Reveal from edges': 'Chetlardan koʻrsatish',
  top: 'yuqorida',
  bottom: 'pastda',
  left: 'chapda',
  right: 'oʻngda',
  Hotkey: 'Tezkor tugma',
  'Remembered sites': 'Eslab qolingan saytlar',
  'Forget {host}': '{host} saytini unutish',

  // Workspaces and profiles
  Workspaces: 'Ish maydonlari',
  'Each workspace keeps its own tabs, groups, colour, icon and, if you like, theme.':
    'Har bir ish maydonining oʻz varaqlari, guruhlari, rangi, belgisi va xohlasangiz, mavzusi boʻladi.',
  'Add from template': 'Shablondan qoʻshish',
  'Add from template…': 'Shablondan qoʻshish…',
  'Workspace {n}': 'Ish maydoni {n}',
  'Add workspace': 'Ish maydoni qoʻshish',
  Icon: 'Belgi',
  'Workspace colour': 'Ish maydoni rangi',
  Theme: 'Mavzu',
  'Global theme': 'Umumiy mavzu',
  Profile: 'Profil',
  '{n} tabs': '{n} ta varaq',
  'Save these tabs as a set': 'Bu varaqlarni toʻplam sifatida saqlash',
  'Save tabs of {name}': '«{name}» varaqlarini saqlash',
  'Archive: keep the tabs as a set and close the workspace': 'Arxivlash: varaqlarni toʻplam sifatida saqlab, ish maydonini yopish',
  'Archive {name}': '«{name}»ni arxivlash',
  'Delete {name}': '«{name}»ni oʻchirish',
  'Changing a workspace’s profile applies to tabs opened afterwards. Tabs that are already open keep their session.':
    'Ish maydoni profilini oʻzgartirish keyin ochilgan varaqlarga taʼsir qiladi. Allaqachon ochiq varaqlar oʻz seansini saqlab qoladi.',
  Profiles: 'Profillar',
  'Profiles keep cookies, logins, cache and site storage completely separate.':
    'Profillar cookie fayllari, hisobga kirishlar, kesh va sayt maʼlumotlarini butunlay alohida saqlaydi.',
  'Clear data': 'Maʼlumotlarni tozalash',
  'New profile name': 'Yangi profil nomi',
  'Add profile': 'Profil qoʻshish',

  // Saved and archived tabs
  'Saved and archived tabs': 'Saqlangan va arxivlangan varaqlar',
  'A saved set keeps the addresses, titles and pins of a workspace’s tabs. Cookies and logins stay in the profile, and a set opens again in the profile it came from.':
    'Saqlangan toʻplam ish maydoni varaqlarining manzillari, sarlavhalari va mahkamlanganini saqlaydi. Cookie fayllari va hisobga kirishlar profilda qoladi, toʻplam esa oʻzi kelgan profilda qayta ochiladi.',
  'Default (profile was deleted)': 'Standart (profil oʻchirilgan)',
  'Imported {n} spaces as saved sets.': '{n} ta ish maydoni saqlangan toʻplam sifatida import qilindi.',
  'Spaces exported.': 'Ish maydonlari eksport qilindi.',
  'Search saved sets by name, page title or address': 'Toʻplamlarni nomi, sahifa sarlavhasi yoki manzili boʻyicha qidirish',
  'Search saved sets': 'Saqlangan toʻplamlardan qidirish',
  'No saved sets match.': 'Mos toʻplam topilmadi.',
  'Nothing saved yet. Use the save or archive button on a workspace.':
    'Hali hech narsa saqlanmagan. Ish maydonidagi saqlash yoki arxivlash tugmasini bosing.',
  'Set name': 'Toʻplam nomi',
  archived: 'arxivda',
  'Open as workspace': 'Ish maydoni sifatida ochish',
  'Delete saved set {name}': '«{name}» saqlangan toʻplamini oʻchirish',

  // Privacy and security
  Privacy: 'Maxfiylik',
  'Ask sites not to sell or share my data': 'Saytlardan maʼlumotlarimni sotmaslik va ulashmaslikni soʻrash',
  'Sends the Global Privacy Control signal.': 'Global Privacy Control signalini yuboradi.',
  'Warn before opening sites without HTTPS': 'HTTPSʼsiz saytlarni ochishdan oldin ogohlantirish',
  'Clear cookies and site data when Aether closes': 'Aether yopilganda cookie fayllari va sayt maʼlumotlarini tozalash',
  'Cookies and cached files': 'Cookie fayllari va kesh',
  Cookies: 'Cookie fayllari',
  '{n} cookies stored': '{n} ta cookie saqlangan',
  'Clear cookies': 'Cookie fayllarini tozalash',
  'Cookies cleared': 'Cookie fayllari tozalandi',
  'Cached images and files': 'Keshdagi rasmlar va fayllar',
  'Clear cache': 'Keshni tozalash',
  'Cache cleared': 'Kesh tozalandi',
  'Browsing history': 'Koʻrish tarixi',
  'Manage history': 'Tarixni boshqarish',
  'Site permissions': 'Sayt ruxsatlari',
  'Sites ask before using your camera, microphone, location or notifications. Your answers are listed here.':
    'Saytlar kamera, mikrofon, joylashuv yoki bildirishnomalardan foydalanishdan oldin soʻraydi. Javoblaringiz shu yerda.',
  'Reset all': 'Hammasini tiklash',
  'No saved permissions.': 'Saqlangan ruxsatlar yoʻq.',
  Allow: 'Ruxsat berish',
  Block: 'Bloklash',
  Ask: 'Soʻrash',
  'Protections that are always on': 'Har doim yoqiq himoya',
  'Web pages run in Chromium’s sandbox with context isolation and no Node.js access.':
    'Veb-sahifalar Chromium qum qutisida kontekst izolyatsiyasi bilan va Node.jsʼga kirishsiz ishlaydi.',
  'Certificate errors stop the page; Aether has no option to ignore them.':
    'Sertifikat xatosi sahifani toʻxtatadi; Aetherʼda uni eʼtiborsiz qoldirib boʻlmaydi.',
  'Pop-ups and new windows can only open web addresses, never local programs.':
    'Qalqib chiquvchi va yangi oynalar faqat veb-manzillarni ochadi, kompyuterdagi dasturlarni hech qachon.',
  'API keys are encrypted with your system keychain.': 'API kalitlari tizimning kalitlar omborida shifrlanadi.',

  // Downloads
  'Ask where to save each file': 'Har bir faylni qayerga saqlashni soʻrash',
  'Download folder': 'Yuklanmalar jildi',
  'Your system Downloads folder': 'Tizimdagi «Yuklanmalar» jildi',
  'Use default': 'Standartini ishlatish',

  // AI assistant
  'You pick the provider and the model. Aether only sends what you type, and a page’s text only when you choose to include it.':
    'Provayder va modelni oʻzingiz tanlaysiz. Aether faqat siz yozgan narsani, sahifa matnini esa faqat oʻzingiz qoʻshishni tanlaganingizda yuboradi.',
  'Ask before sending page content off this computer': 'Sahifa mazmunini bu kompyuterdan tashqariga yuborishdan oldin soʻrash',
  'Applies to servers on your private network (for example your home PC over Tailscale) and on the internet. A server on this computer keeps everything here.':
    'Shaxsiy tarmogʻingizdagi (masalan, Tailscale orqali uy kompyuteringiz) va internetdagi serverlarga taʼsir qiladi. Bu kompyuterdagi server hamma narsani shu yerda saqlaydi.',
  'Longest page text to send': 'Yuboriladigan sahifa matnining eng katta hajmi',
  '{n} characters': '{n} ta belgi',
  'System encryption is not available, so API keys cannot be stored on this computer.':
    'Tizim shifrlashi mavjud emas, shuning uchun API kalitlarini bu kompyuterda saqlab boʻlmaydi.',
  Connections: 'Ulanishlar',
  'Find local servers': 'Mahalliy serverlarni topish',
  'Add provider': 'Provayder qoʻshish',
  'Add provider…': 'Provayder qoʻshish…',
  'No LM Studio, Ollama or llama.cpp server answered on this computer’s usual ports.':
    'Bu kompyuterning odatiy portlarida birorta LM Studio, Ollama yoki llama.cpp serveri javob bermadi.',
  '{name} at {address}': '{name}, manzil: {address}',
  '{n} models': '{n} ta model',
  Added: 'Qoʻshilgan',
  'No providers yet.': 'Hali provayderlar yoʻq.',
  'Use this provider': 'Shu provayderdan foydalanish',
  'Remove {name}': '«{name}»ni olib tashlash',
  'Server address': 'Server manzili',
  Model: 'Model',
  'Choose a model': 'Modelni tanlang',
  'Checking…': 'Tekshirilmoqda…',
  'Check connection': 'Ulanishni tekshirish',
  'Time limits (seconds):': 'Vaqt chegaralari (soniyada):',
  Connect: 'Ulanish',
  'First token': 'Birinchi token',
  'Pause in answer': 'Javobdagi pauza',
  '{label} time limit in seconds': '«{label}» vaqt chegarasi, soniyada',
  'Key saved. Type a new one to replace it.': 'Kalit saqlangan. Almashtirish uchun yangisini kiriting.',
  'API key': 'API kaliti',
  'API token (only if LM Studio requires authentication)': 'API tokeni (faqat LM Studio autentifikatsiya talab qilsa)',
  'API key (optional)': 'API kaliti (ixtiyoriy)',
  'Save key': 'Kalitni saqlash',
  'Remove key': 'Kalitni oʻchirish',

  // Keyboard shortcuts
  'Click a shortcut and press the new keys. Esc cancels.': 'Tugmalar birikmasini bosing va yangi tugmalarni kiriting. Esc — bekor qilish.',
  Filter: 'Filtr',
  'Press keys…': 'Tugmalarni bosing…',
  'Not set': 'Belgilanmagan',
  'Clear shortcut': 'Tugmalar birikmasini oʻchirish',
  'Also used by: {commands}': 'Bunda ham ishlatiladi: {commands}',
  'Restore default': 'Standartga qaytarish',

  // Developer
  'Adds the Dev Studio button to the toolbar. The panel has page info with SEO and Open Graph tags, console errors, speed figures, an accessibility check, temporary CSS, responsive sizes, visual comparison, colour tools and more.':
    'Asboblar paneliga Dev Studio tugmasini qoʻshadi. Panelda SEO va Open Graph teglari bilan sahifa maʼlumotlari, konsol xatolari, tezlik koʻrsatkichlari, qulaylik tekshiruvi, vaqtinchalik CSS, moslashuvchan oʻlchamlar, vizual taqqoslash, rang vositalari va boshqalar bor.',
  'Show Dev Studio': 'Dev Studioʼni koʻrsatish',

  // Import, export and reset
  'Import, export and reset': 'Import, eksport va tiklash',
  'Export…': 'Eksport…',
  'Import…': 'Import…',
  'Reset all settings': 'Barcha sozlamalarni tiklash',
  'Tabs, history and bookmarks are kept.': 'Varaqlar, tarix va xatchoʻplar saqlanib qoladi.',
  'Reset all settings to their defaults?': 'Barcha sozlamalar standart qiymatlarga qaytarilsinmi?',
  'Settings reset': 'Sozlamalar tiklandi',

  // Backup and restore
  "Backup, import & reset": "Zaxira nusxa, import va tiklash",
  "Backup and restore": "Zaxira nusxa va qayta tiklash",
  "A backup is one file saved on this computer. It is not sync: nothing is uploaded, and changes you make later are not added to the file. Make a new backup when you want a newer copy.": "Zaxira nusxa — bu kompyuteringizda saqlanadigan bitta fayl. Bu sinxronlash emas: hech narsa internetga yuborilmaydi, keyin kiritilgan oʻzgarishlar esa faylga qoʻshilmaydi. Yangiroq nusxa kerak boʻlsa, yangi zaxira nusxa yarating.",
  "What to include": "Nimalar kiritilsin",
  "Interface settings": "Interfeys sozlamalari",
  "Language, appearance values, interface modes, layout, search, start-up, new tab page, reader and assistant options.": "Til, koʻrinish qiymatlari, interfeys rejimlari, joylashuv, qidiruv, ishga tushirish, yangi varaq sahifasi, oʻqish rejimi va yordamchi parametrlari.",
  "Custom themes and themes saved in Aether Studio.": "Oʻzingiz yaratgan mavzular va Aether Studioda saqlangan mavzular.",
  "The shortcuts you changed.": "Siz oʻzgartirgan tezkor tugmalar.",
  "AI modes": "AI rejimlari",
  "Assistant modes you wrote, and the mode for new chats.": "Siz yozgan yordamchi rejimlari va yangi suhbatlar uchun rejim.",
  "AI connections": "AI ulanishlari",
  "Name, type, address, model and parameters of each connection. Never the key.": "Har bir ulanishning nomi, turi, manzili, modeli va parametrlari. Kalit hech qachon kiritilmaydi.",
  "Open workspaces and saved sets: names, icons, colours and tab addresses.": "Ochiq ish maydonlari va saqlangan toʻplamlar: nomlar, belgilar, ranglar va varaq manzillari.",
  "Bookmarks of this profile, with folders, tags and favourites.": "Shu profilning xatchoʻplari: jildlar, teglar va saralanganlar bilan.",
  "API keys and tokens are never included. History, cookies, passwords, downloads, open pages and chats are not included either. After restoring, enter the keys again in the AI assistant settings.": "API kalitlari va tokenlar hech qachon kiritilmaydi. Tarix, cookie fayllari, parollar, yuklanmalar, ochiq sahifalar va suhbatlar ham kiritilmaydi. Qayta tiklagandan soʻng kalitlarni AI yordamchi sozlamalarida qaytadan kiriting.",
  "Create backup": "Zaxira nusxa yaratish",
  "Saves the parts you ticked to a file you choose.": "Belgilangan qismlarni siz tanlagan faylga saqlaydi.",
  "Create backup…": "Zaxira nusxa yaratish…",
  "Restore from backup": "Zaxira nusxadan tiklash",
  "You see what the file holds and choose what to restore before anything changes.": "Avval fayl ichida nima borligini koʻrasiz va nimani tiklashni tanlaysiz; ungacha hech narsa oʻzgarmaydi.",
  "Restore from backup…": "Zaxira nusxadan tiklash…",
  "Backup from {date}": "{date} sanasidagi zaxira nusxa",
  "Backup file {name}": "Zaxira nusxa fayli {name}",
  "Themes, AI modes and connections with the same id are updated, new ones are added, and nothing is removed. Workspaces are added as saved sets. Bookmarks go into a new folder. Interface settings and shortcuts replace the current ones; you can undo that.": "Identifikatori bir xil boʻlgan mavzular, AI rejimlari va ulanishlar yangilanadi, yangilari qoʻshiladi, hech narsa oʻchirilmaydi. Ish maydonlari saqlangan toʻplam sifatida qoʻshiladi. Xatchoʻplar yangi jildga tushadi. Interfeys sozlamalari va tezkor tugmalar joriylarini almashtiradi; buni bekor qilish mumkin.",
  "replaces current values": "joriy qiymatlarni almashtiradi",
  "adds, keeps what you have": "qoʻshadi, borlari saqlanadi",
  "These connections had a key, which is not in the backup. Enter it again after restoring: {names}": "Bu ulanishlarda kalit bor edi, lekin u zaxira nusxaga kirmaydi. Tiklagandan soʻng uni qaytadan kiriting: {names}",
  "Some parts of the file could not be read and will be skipped: {parts}": "Faylning baʼzi qismlarini oʻqib boʻlmadi, ular tashlab ketiladi: {parts}",
  "Restore": "Qayta tiklash",
  "Restore finished.": "Qayta tiklash tugadi.",
  "Keyboard shortcuts replaced.": "Tezkor tugmalar almashtirildi.",
  "{part}: {added} added, {updated} updated, {unchanged} already the same.": "{part}: {added} ta qoʻshildi, {updated} ta yangilandi, {unchanged} ta oʻzgarmagan.",
  "{part}: {n} skipped because the list is full or the id belongs to a built-in item.": "{part}: {n} ta tashlab ketildi, chunki roʻyxat toʻlgan yoki identifikator oʻrnatilgan elementga tegishli.",
  "Enter the key again for: {names}": "Kalitni qaytadan kiriting: {names}",
  "Backup saved.": "Zaxira nusxa saqlandi.",
  "Undo restore": "Tiklashni bekor qilish",
  "Puts back all settings as they were before the last restore ({date}), including themes, AI modes and connections. Settings changed since then go back too. Bookmarks and workspaces added by the restore stay; remove them by hand if you do not want them.": "Barcha sozlamalarni oxirgi tiklashdan oldingi holatiga qaytaradi ({date}), jumladan mavzular, AI rejimlari va ulanishlar. Undan keyin oʻzgartirilgan sozlamalar ham qaytadi. Tiklash qoʻshgan xatchoʻplar va ish maydonlari qoladi, kerak boʻlmasa ularni qoʻlda oʻchiring.",
  "The settings from before the restore are back.": "Tiklashdan oldingi sozlamalar qaytarildi.",
  "{n} sections": "{n} ta boʻlim",
  "{n} themes": "{n} ta mavzu",
  "{n} changed shortcuts": "{n} ta oʻzgartirilgan tezkor tugma",
  "{n} modes": "{n} ta rejim",
  "{n} connections": "{n} ta ulanish",
  "{n} workspaces or sets": "{n} ta ish maydoni yoki toʻplam",
  "{n} bookmarks": "{n} ta xatchoʻp",
  "{n} sections of interface settings replaced.": "Interfeys sozlamalarining {n} ta boʻlimi almashtirildi.",
  "{n} saved sets added under Workspaces.": "Ish maydonlariga {n} ta saqlangan toʻplam qoʻshildi.",
  "{n} bookmarks added to the folder “{folder}”.": "“{folder}” jildiga {n} ta xatchoʻp qoʻshildi.",
  "{n} items in the file are invalid and will be skipped.": "Fayldagi {n} ta element notoʻgʻri va tashlab ketiladi.",
  "{n} fields that looked like keys or passwords were ignored.": "Kalit yoki parolga oʻxshagan {n} ta maydon eʼtiborsiz qoldirildi.",
  "Export appearance to a file": "Koʻrinishni faylga eksport qilish",
  "Theme, colours, layout and interface modes, as an Aether Studio file. Use a backup for everything else.": "Mavzu, ranglar, joylashuv va interfeys rejimlari Aether Studio fayli sifatida. Qolgan hamma narsa uchun zaxira nusxadan foydalaning.",
  "Appearance exported.": "Koʻrinish eksport qilindi.",
  "Import appearance from a file": "Koʻrinishni fayldan import qilish",
  "Replaces the current appearance with the one in an Aether Studio file.": "Joriy koʻrinishni Aether Studio faylidagi koʻrinish bilan almashtiradi.",
  "Appearance imported.": "Koʻrinish import qilindi.",
  'No Magnitude, LM Studio, Ollama or llama.cpp server answered on this computer’s usual ports.':
    'Bu kompyuterning odatiy portlarida Magnitude, LM Studio, Ollama yoki llama.cpp serveri javob bermadi.',
  'A laptop can use the AI server of your home computer (LM Studio, Magnitude, Ollama) over a private network you trust, such as your home Wi-Fi or a VPN like Tailscale: add a connection in AI assistant settings with the home computer’s private address. Never open these servers to the public internet. Connections and keys are not synced; add them on each computer.':
    'Noutbuk uy kompyuteringizning AI serveridan (LM Studio, Magnitude, Ollama) siz ishonadigan xususiy tarmoq orqali foydalanishi mumkin: uy Wi-Fi yoki Tailscale kabi VPN. AI yordamchi sozlamalarida uy kompyuterining xususiy manzili bilan ulanish qo‘shing. Bu serverlarni hech qachon ommaviy internetga ochmang. Ulanishlar va kalitlar sinxronlanmaydi: ularni har bir kompyuterda qo‘shing.',
  'Aether keeps bookmarks, workspaces, settings, themes, AI modes and the list of open tabs the same on your computers through a folder they share, such as a OneDrive, iCloud Drive, Google Drive, Dropbox or Syncthing folder. There is no account. Files are encrypted with your passphrase before they reach the folder. AI keys, passwords, cookies and history are never synced.':
    'Aether xatcho‘plar, ish maydonlari, sozlamalar, mavzular, AI rejimlari va ochiq varaqlar ro‘yxatini kompyuterlaringizda umumiy jild orqali bir xil saqlaydi: OneDrive, iCloud Drive, Google Drive, Dropbox yoki Syncthing. Hisob kerak emas. Fayllar jildga tushishidan oldin parol iborangiz bilan shifrlanadi. AI kalitlari, parollar, cookie va tarix hech qachon sinxronlanmaydi.',
  'Also sync AI chats':
    'AI suhbatlarini ham sinxronlash',
  'At least 10 characters. Use the same one on every computer. It is not stored; if you forget it, set up sync again in a new folder.':
    'Kamida 10 belgi. Har bir kompyuterda bir xil. U saqlanmaydi: unutsangiz, sinxronlashni yangi jildda qaytadan sozlang.',
  'Choose a folder.':
    'Jildni tanlang.',
  'Choose folder…':
    'Jildni tanlash…',
  'Choose the sync folder':
    'Sinxronlash jildini tanlang',
  'For example, Home PC':
    'Masalan, Uy kompyuteri',
  'If the folder already holds Aether sync files, this computer joins them and takes their settings. Deleting something is not synced: it stays on the other computers.':
    'Agar jildda Aether sinxron fayllari bo‘lsa, bu kompyuter ularga qo‘shiladi va sozlamalarini oladi. O‘chirish sinxronlanmaydi: boshqa kompyuterlarda qoladi.',
  'Last sync':
    'Oxirgi sinxronlash',
  'Last written {time}':
    'Oxirgi yozuv: {time}',
  'Name of this computer':
    'Bu kompyuter nomi',
  'No folder chosen':
    'Jild tanlanmagan',
  'Not yet':
    'Hali bo‘lmagan',
  'Off by default. Chats go to your other computers that also have this on, without the page or file text attached to messages. Deleting a chat on one computer does not delete it on the others.':
    'Odatda o‘chiq. Suhbatlar buni ham yoqgan boshqa kompyuterlaringizga xabarlarga biriktirilgan sahifa va fayl matnisiz boradi. Bir kompyuterda suhbatni o‘chirish uni boshqalarida o‘chirmaydi.',
  'Open tabs as of each computer’s last sync. They open here only when you choose one.':
    'Har bir kompyuterning oxirgi sinxronlashidagi ochiq varaqlar. Bu yerda faqat siz tanlaganingizda ochiladi.',
  'Other computers':
    'Boshqa kompyuterlar',
  'Passphrase':
    'Parol iborasi',
  'Setting up…':
    'Sozlanmoqda…',
  'Stop syncing here':
    'Bu yerda sinxronlashni to‘xtatish',
  'Stop syncing on this computer? Its file is removed from the folder; your data here and on the other computers stays.':
    'Bu kompyuterda sinxronlash to‘xtatilsinmi? Uning fayli jilddan o‘chiriladi, bu yerdagi va boshqa kompyuterlardagi ma’lumotlaringiz qoladi.',
  'Sync':
    'Sinxronlash',
  'Sync between computers':
    'Kompyuterlar orasida sinxronlash',
  'Sync is not set up on this computer.':
    'Bu kompyuterda sinxronlash sozlanmagan.',
  'Sync now':
    'Hozir sinxronlash',
  'Syncing…':
    'Sinxronlanmoqda…',
  'Tabs on other computers':
    'Boshqa kompyuterlardagi varaqlar',
  'The passphrase does not match the one this sync folder was set up with.':
    'Parol iborasi bu jild sozlangan ibora bilan mos emas.',
  'The same folder on every computer. Aether puts aether-sync.json and a devices folder in it.':
    'Har bir kompyuterda bir xil jild. Aether unga aether-sync.json va devices jildini joylaydi.',
  'The sync folder has a damaged aether-sync.json. Choose another folder or repair it from a copy.':
    'Sinxronlash jildida aether-sync.json shikastlangan. Boshqa jild tanlang yoki uni nusxadan tiklang.',
  'This computer cannot keep the sync key safely, so sync cannot be turned on.':
    'Bu kompyuter sinxron kalitini xavfsiz saqlay olmaydi, shuning uchun sinxronlashni yoqib bo‘lmaydi.',
  'Turn on sync':
    'Sinxronlashni yoqish',
  'Use a passphrase of at least 10 characters.':
    'Kamida 10 belgidan iborat parol iborasidan foydalaning.',
  'Your home computer’s AI on a laptop':
    'Uy kompyuteri AI’si noutbukda',
  '{n} AI chats added': { one: '{n} ta AI suhbat qo‘shildi', other: '{n} ta AI suhbat qo‘shildi' },
  '{n} AI modes added or updated': { one: '{n} ta AI rejimi qo‘shildi yoki yangilandi', other: '{n} ta AI rejimi qo‘shildi yoki yangilandi' },
  '{n} bookmarks added': { one: '{n} ta xatcho‘p qo‘shildi', other: '{n} ta xatcho‘p qo‘shildi' },
  '{n} files could not be read': { one: '{n} ta faylni o‘qib bo‘lmadi', other: '{n} ta faylni o‘qib bo‘lmadi' },
  '{n} other computers': { one: '{n} ta boshqa kompyuter', other: '{n} ta boshqa kompyuter' },
  '{n} settings sections taken': { one: '{n} ta sozlamalar bo‘limi olindi', other: '{n} ta sozlamalar bo‘limi olindi' },
  '{n} themes added or updated': { one: '{n} ta mavzu qo‘shildi yoki yangilandi', other: '{n} ta mavzu qo‘shildi yoki yangilandi' },
  '{n} workspaces added': { one: '{n} ta ish maydoni qo‘shildi', other: '{n} ta ish maydoni qo‘shildi' },
};
