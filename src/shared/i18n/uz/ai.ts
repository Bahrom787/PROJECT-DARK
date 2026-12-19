import type { Dictionary } from '../index';

/** The AI assistant: chat, saved chats, connections, modes and AI error messages. */
export const ai: Dictionary = {
  // Chat page and side panel
  'AI performance': 'AI unumdorligi',
  'Resize chat list': 'Suhbatlar roʻyxati kengligini oʻzgartirish',
  'Show chat list': 'Suhbatlar roʻyxatini koʻrsatish',
  'Connection settings': 'Ulanish sozlamalari',
  'Add another connection': 'Yana bir ulanish qoʻshish',

  // Connection bar
  Connection: 'Ulanish',
  Model: 'Model',
  '{model} (not on the server)': '{model} (serverda yoʻq)',
  'Choose a model': 'Modelni tanlang',
  'Model name': 'Model nomi',
  'Check the connection and reload the model list': 'Ulanishni tekshirish va modellar roʻyxatini yangilash',
  'Check connection': 'Ulanishni tekshirish',
  'Connection status': 'Ulanish holati',
  'Check again': 'Qayta tekshirish',
  'Edit connection': 'Ulanishni tahrirlash',
  'Use another connection:': 'Boshqa ulanish:',
  '(paid service)': '(pullik xizmat)',

  // Connection status
  'Checking the connection…': 'Ulanish tekshirilmoqda…',
  'Not checked yet': 'Hali tekshirilmagan',
  'last connected {time}': 'oxirgi ulanish: {time}',
  'Connected · {n} models': 'Ulangan · {n} ta model',
  '{ms} ms': '{ms} ms',
  'Connected, but no models are available': 'Ulangan, lekin mavjud model yoʻq',
  'Not reachable': 'Ulanib boʻlmadi',
  'Needs an API token': 'API token kerak',
  'Connection problem': 'Ulanishda muammo',
  'Open LM Studio on the computer at {host}.': '{host} kompyuterida LM Studioʼni oching.',
  'In the Developer tab, turn on {button} (or run {command}).': 'Developer boʻlimida {button}ni yoqing (yoki {command} buyrugʻini bajaring).',
  'Load a model (or run {command}), or turn on just-in-time loading.': 'Modelni yuklang (yoki {command} buyrugʻini bajaring) yoki talab boʻyicha yuklashni (just-in-time) yoqing.',
  'Make sure the port matches the address above (LM Studio uses 1234 by default).': 'Port yuqoridagi manzilga mos ekanini tekshiring (LM Studio odatda 1234 portidan foydalanadi).',
  'Start Ollama (or run {command}).': 'Ollamaʼni ishga tushiring (yoki {command} buyrugʻini bajaring).',
  'Download a model with {command} if you have none.': 'Agar model boʻlmasa, uni {command} buyrugʻi bilan yuklab oling.',
  'Start the server and check that the address and port are right.': 'Serverni ishga tushiring va manzil hamda port toʻgʻriligini tekshiring.',
  'Invalid address': 'Notoʻgʻri manzil',
  'This computer': 'Bu kompyuter',
  Internet: 'Internet',
  'Private network (Tailscale, encrypted by Tailscale)': 'Xususiy tarmoq (Tailscale, Tailscale tomonidan shifrlangan)',
  'Private network (Tailscale)': 'Xususiy tarmoq (Tailscale)',
  'Private network, not encrypted (use https or a VPN such as Tailscale)': 'Xususiy tarmoq, shifrlanmagan (https yoki Tailscale kabi VPN dan foydalaning)',
  'Private network': 'Xususiy tarmoq',

  // Messages
  Reasoning: 'Mulohaza',
  'Edit message': 'Xabarni tahrirlash',
  'Save and send': 'Saqlash va yuborish',
  'Thinking…': 'Oʻylamoqda…',
  'Waiting for the model…': 'Model kutilmoqda…',
  Regenerate: 'Qayta yaratish',
  'Waiting for the previous answer to finish…': 'Oldingi javob tugashi kutilmoqda…',
  'Stopped.': 'Toʻxtatildi.',
  '{n} older messages were left out to fit the model’s context.': 'Model kontekstiga sigʻishi uchun {n} ta eski xabar yuborilmadi.',
  'first token {seconds} s': 'birinchi token {seconds} s',
  'total {seconds} s': 'jami {seconds} s',
  '{speed} tok/s': '{speed} token/s',
  '{n} tokens': '{n} ta token',
  'cut off at the token limit': 'token chegarasida kesildi',
  loaded: 'yuklangan',
  'not loaded': 'yuklanmagan',
  code: 'kod',
  'Copy code': 'Kodni nusxalash',
  image: 'rasm',

  // Composer and attachments
  'Ask anything': 'Istalgan narsani soʻrang',
  'Mode: {name}.': 'Rejim: {name}.',
  'You can attach a page or text files; you will see what is sent first.':
    'Sahifa yoki matnli fayllarni biriktirishingiz mumkin — yuborishdan oldin nima ketishini koʻrasiz.',
  'Remove {label}': '«{label}»ni olib tashlash',
  '{n} characters': '{n} ta belgi',
  'Removed before sending: {list}.': 'Yuborishdan oldin olib tashlandi: {list}.',
  'This text contains lines that look like instructions to an AI (for example “{example}”). It is sent as untrusted data and the assistant is told not to follow it, but check the answer with care.':
    'Bu matnda AI uchun koʻrsatmaga oʻxshash qatorlar bor (masalan, «{example}»). Matn ishonchsiz maʼlumot sifatida yuboriladi va yordamchiga ularni bajarmaslik aytilgan, lekin javobni diqqat bilan tekshiring.',
  'Show exactly what will be sent': 'Aynan nima yuborilishini koʻrsatish',
  'Selected text from {host}': '{host} saytidan belgilangan matn',
  'Selected text': 'Belgilangan matn',
  'This page has no text that can be read.': 'Bu sahifada oʻqib boʻladigan matn yoʻq.',
  'Page: {title} (shortened)': 'Sahifa: {title} (qisqartirilgan)',
  'Page: {title}': 'Sahifa: {title}',
  'You can attach up to {count} files to one message.': 'Bitta xabarga koʻpi bilan {count} ta fayl biriktirish mumkin.',
  '{file}: only text files (code, Markdown, CSV, JSON, logs…) can be attached. Images and binary files are not sent.':
    '{file}: faqat matnli fayllarni (kod, Markdown, CSV, JSON, loglar…) biriktirish mumkin. Rasmlar va ikkilik fayllar yuborilmaydi.',
  '{file} is larger than {size} KB.': '{file} hajmi {size} KB dan katta.',
  'File: {name}': 'Fayl: {name}',
  'Confirm sending': 'Yuborishni tasdiqlash',
  'This sends {items} to {provider} at {host}, a computer on your private network. It leaves this computer, so check that your organization allows sending this content there. Send it?':
    '{items} {host} manzilidagi {provider} ga yuboriladi — bu xususiy tarmogʻingizdagi kompyuter. Maʼlumot bu kompyuterdan chiqib ketadi, shuning uchun tashkilotingiz uni u yerga yuborishga ruxsat berishini tekshiring. Yuborilsinmi?',
  'This sends {items} to {provider} at {host}, a service on the internet. It leaves this computer, so check that your organization allows sending this content there. Send it?':
    '{items} {host} manzilidagi {provider} ga yuboriladi — bu internetdagi xizmat. Maʼlumot bu kompyuterdan chiqib ketadi, shuning uchun tashkilotingiz uni u yerga yuborishga ruxsat berishini tekshiring. Yuborilsinmi?',
  Send: 'Yuborish',
  Dismiss: 'Yopish',
  'Message {model}…': '{model} uchun xabar…',
  'Connect a model first': 'Avval modelni ulang',
  Message: 'Xabar',
  'Attach text files': 'Matnli fayllarni biriktirish',
  'Attach text files (or drop them here)': 'Matnli fayllarni biriktirish (yoki shu yerga tashlang)',
  'Attach a page': 'Sahifani biriktirish',
  'Attach a page…': 'Sahifani biriktirish…',
  'Attach the text of {host}': '{host} sahifasi matnini biriktirish',
  'Open a web page to attach it': 'Biriktirish uchun veb-sahifani oching',
  'Include this page': 'Bu sahifani biriktirish',
  'Generating…': 'Yaratilmoqda…',
  'Stop the answer': 'Javobni toʻxtatish',

  // Saved chats
  'New chat': 'Yangi suhbat',
  'Untitled chat': 'Nomsiz suhbat',
  'Actions for {title}': '«{title}» suhbati uchun amallar',
  'Chat name': 'Suhbat nomi',
  Folder: 'Jild',
  'No folder': 'Jildsiz',
  Text: 'Matn',
  'Delete for good': 'Butunlay oʻchirish',
  'Folder name': 'Jild nomi',
  'Delete the folder; its chats are kept': 'Jildni oʻchirish; undagi suhbatlar saqlanib qoladi',
  'New folder': 'Yangi jild',
  'New folder name': 'Yangi jild nomi',
  'Search chats': 'Suhbatlardan qidirish',
  'No chats match.': 'Mos suhbat topilmadi.',
  'Your chats are saved here, separately for each profile.': 'Suhbatlaringiz shu yerda, har bir profil uchun alohida saqlanadi.',

  // Chat export
  'Exported from Aether, chat started {time} UTC.': 'Aetherʼdan eksport qilindi, suhbat {time} UTC da boshlangan.',
  Attachment: 'Ilova',
  You: 'Siz',
  Assistant: 'Yordamchi',
  '(no answer)': '(javob yoʻq)',

  // AI performance monitor
  'Active requests': 'Faol soʻrovlar',
  Waiting: 'Navbatda',
  'Server latency': 'Server kechikishi',
  'Time the last connection check took.': 'Oxirgi ulanish tekshiruvi qancha vaqt olgani.',
  'Avg. first token': 'Oʻrt. birinchi token',
  'Avg. speed': 'Oʻrt. tezlik',
  'Completion tokens per second, from token counts the server reported.': 'Server xabar bergan token soni boʻyicha sekundiga javob tokenlari.',
  'Errors (recent)': 'Xatolar (soʻnggi)',
  'First token': 'Birinchi token',
  Total: 'Jami',
  'Tokens in/out': 'Tokenlar kirish/chiqish',
  Speed: 'Tezlik',
  Result: 'Natija',
  'Error ({code})': 'Xato ({code})',
  Stopped: 'Toʻxtatildi',
  'No requests yet in this session.': 'Bu seansda hali soʻrov boʻlmadi.',
  'Measured by Aether for this session. Token counts come from the server; “—” means the server did not report them. GPU and memory use are not shown because Aether cannot measure them on the AI server.':
    'Bu seans uchun Aether oʻlchagan. Token sonini server beradi; «—» server uni bermaganini bildiradi. GPU va xotira sarfi koʻrsatilmaydi, chunki Aether ularni AI serverida oʻlchay olmaydi.',

  // Adding a connection
  'Connect an AI model': 'AI modelini ulash',
  'Connection template': 'Ulanish shabloni',
  'Looking on this computer…': 'Bu kompyuterda qidirilmoqda…',
  'Find LM Studio or Ollama on this computer': 'Bu kompyuterda LM Studio yoki Ollamaʼni topish',
  'No local server answered on the usual ports. Start the server in LM Studio or Ollama, or enter the address below.':
    'Odatiy portlarda hech bir mahalliy server javob bermadi. LM Studio yoki Ollamaʼda serverni ishga tushiring yoki quyida manzilni kiriting.',
  '{name} at {address}': '{name}, manzil: {address}',
  '{n} models: {list}': '{n} ta model: {list}',
  'No models listed yet': 'Roʻyxatda hali model yoʻq',
  'Server type': 'Server turi',
  'Server address': 'Server manzili',
  'Enter the address of the server.': 'Server manzilini kiriting.',
  'Never open LM Studio’s port to the internet; use a private network for remote access.':
    'LM Studio portini hech qachon internetga ochmang; masofaviy kirish uchun xususiy tarmoqdan foydalaning.',
  'Model (leave empty to pick from the server’s list)': 'Model (server roʻyxatidan tanlash uchun boʻsh qoldiring)',
  'Chosen from the server’s list': 'Server roʻyxatidan tanlanadi',
  'API key': 'API kaliti',
  'API token (only if LM Studio requires authentication)': 'API tokeni (faqat LM Studio autentifikatsiya talab qilsa)',
  'API key (optional)': 'API kaliti (ixtiyoriy)',
  'Leave empty to keep the saved key': 'Saqlangan kalitni qoldirish uchun boʻsh qoldiring',
  'Stored encrypted with your system keychain, never in settings files.': 'Tizim kalitlar zanjiri yordamida shifrlangan holda saqlanadi, hech qachon sozlamalar fayllarida emas.',
  'System encryption is unavailable, so keys cannot be saved on this computer.': 'Tizim shifrlashi mavjud emas, shuning uchun kalitlarni bu kompyuterda saqlab boʻlmaydi.',
  'This is a paid cloud service. Aether only uses it when you choose this connection; it never switches to it by itself.':
    'Bu pullik bulutli xizmat. Aether undan faqat siz shu ulanishni tanlaganingizda foydalanadi va hech qachon unga oʻzi oʻtmaydi.',

  // Server types and connection templates
  'One key for many hosted models.': 'Koʻplab bulutli modellar uchun bitta kalit.',
  'Requires an OpenAI API key.': 'OpenAI API kaliti kerak.',
  'Requires an Anthropic API key.': 'Anthropic API kaliti kerak.',
  'Requires a Gemini API key.': 'Gemini API kaliti kerak.',
  'Local models. Nothing leaves your computer.': 'Mahalliy modellar. Hech narsa kompyuteringizdan chiqmaydi.',
  'Local server started from LM Studio.': 'LM Studioʼdan ishga tushirilgan mahalliy server.',
  'OpenAI-compatible': 'OpenAI bilan mos',
  'Any server that speaks the OpenAI chat API.': 'OpenAI chat API formatida ishlaydigan istalgan server.',
  'Home PC (this computer)': 'Uy kompyuteri (shu kompyuter)',
  'LM Studio running on this computer. Nothing leaves it.': 'Shu kompyuterda ishlayotgan LM Studio. Hech narsa undan chiqmaydi.',
  'Home PC (remote)': 'Uy kompyuteri (masofadan)',
  'LM Studio on your home computer, reached over a private network such as Tailscale. See the remote access guide.':
    'Uy kompyuteringizdagi LM Studio, Tailscale kabi xususiy tarmoq orqali ulaniladi. Masofaviy kirish qoʻllanmasiga qarang.',
  'LM Studio’s local server.': 'LM Studio mahalliy serveri.',
  'Ollama on this computer.': 'Shu kompyuterdagi Ollama.',
  'llama-server from llama.cpp, OpenAI-compatible API.': 'llama.cpp dagi llama-server, OpenAI bilan mos API.',
  'Hosted models, paid by your OpenRouter key.': 'Bulutli modellar, OpenRouter kalitingiz orqali toʻlanadi.',
  'Hosted, paid by your OpenAI key.': 'Bulutda, OpenAI kalitingiz orqali toʻlanadi.',
  'Hosted, paid by your Anthropic key.': 'Bulutda, Anthropic kalitingiz orqali toʻlanadi.',
  'Hosted, paid by your Gemini key.': 'Bulutda, Gemini kalitingiz orqali toʻlanadi.',
  'Any server with an OpenAI-compatible chat API.': 'OpenAI bilan mos chat API ga ega istalgan server.',

  // Model parameters
  Temperature: 'Harorat',
  '0 to 2. Lower is steadier; empty uses the server’s default.': '0 dan 2 gacha. Qanchalik past boʻlsa, shunchalik barqaror; boʻsh boʻlsa, server qiymati ishlatiladi.',
  'Max tokens in an answer': 'Javobdagi maksimal tokenlar',
  'Empty lets the server decide.': 'Boʻsh boʻlsa, server oʻzi hal qiladi.',
  'Top P': 'Top P',
  '0 to 1. Empty uses the server’s default.': '0 dan 1 gacha. Boʻsh boʻlsa, server qiymati ishlatiladi.',
  'Context to fit into (tokens)': 'Sigʻdiriladigan kontekst (token)',
  'Aether leaves out the oldest messages to stay within it. It does not change the model: set the context length in LM Studio when loading the model. Empty uses the length LM Studio reports.':
    'Unga sigʻish uchun Aether eng eski xabarlarni yubormaydi. Bu modelni oʻzgartirmaydi: kontekst uzunligini modelni yuklashda LM Studioʼda belgilang. Boʻsh boʻlsa, LM Studio bergan uzunlik ishlatiladi.',
  Seed: 'Seed',
  'The same seed and prompt can repeat an answer, if the server supports it.': 'Server qoʻllab-quvvatlasa, bir xil seed va soʻrov javobni takrorlashi mumkin.',
  'Repeat penalty': 'Takrorlash jarimasi',
  'Sent only to LM Studio and OpenAI-compatible servers.': 'Faqat LM Studio va OpenAI bilan mos serverlarga yuboriladi.',
  'Value out of range': 'Qiymat ruxsat etilgan oraliqdan tashqarida',
  'Model parameters': 'Model parametrlari',
  'Up to 4 sequences, separated by commas. The answer stops when one appears.': 'Vergul bilan ajratilgan 4 tagacha ketma-ketlik. Ulardan biri paydo boʻlganda javob toʻxtaydi.',
  'Stop sequences': 'Toʻxtatish ketma-ketliklari',
  'System prompt for this connection (added to every request, after the mode’s instructions)':
    'Bu ulanish uchun tizim soʻrovi (har bir soʻrovga rejim koʻrsatmalaridan keyin qoʻshiladi)',
  'System prompt': 'Tizim soʻrovi',
  'GPU offload, quantization and the number of loaded models are set in LM Studio itself; the chat API cannot change them, so they are not offered here.':
    'GPU ga yuklash, kvantlash va yuklangan modellar soni LM Studioʼning oʻzida sozlanadi; chat API ularni oʻzgartira olmaydi, shuning uchun ular bu yerda yoʻq.',
  'Context 8,192 tokens, temperature 0.3, answers up to 2,048 tokens': 'Kontekst 8192 token, harorat 0,3, javoblar 2048 tokengacha',
  'Use suggested values for a local 30B model': 'Mahalliy 30B model uchun tavsiya etilgan qiymatlar',
  'Reset to server defaults': 'Server qiymatlariga qaytarish',
  'The suggestion is a starting point, not a measured optimum. Lower the context if the model runs out of memory.':
    'Tavsiya — boshlangʻich nuqta, oʻlchangan eng yaxshi qiymat emas. Modelga xotira yetmasa, kontekstni kamaytiring.',

  // Modes
  'Mode name': 'Rejim nomi',
  'Mode temperature': 'Rejim harorati',
  'Remove {name}': '«{name}»ni olib tashlash',
  'Instructions for this mode, for example: Answer as a strict code reviewer.': 'Bu rejim uchun koʻrsatmalar, masalan: «Qatʼiy kod tekshiruvchisi sifatida javob ber».',
  'Mode instructions': 'Rejim koʻrsatmalari',
  '{name} (my version)': '{name} (mening variantim)',
  'Modes and privacy': 'Rejimlar va maxfiylik',
  'A mode adds instructions (and sometimes a temperature) to your requests. No mode gives the model web access, files or control of the browser.':
    'Rejim soʻrovlaringizga koʻrsatmalar (baʼzan harorat ham) qoʻshadi. Hech bir rejim modelga internet, fayllar yoki brauzerni boshqarish imkonini bermaydi.',
  'New mode from a preset': 'Tayyor rejim asosida yangi rejim',
  'New mode from a preset…': 'Tayyor rejim asosida yangi rejim…',
  'My mode': 'Mening rejimim',
  'New mode': 'Yangi rejim',
  'Mode for new chats': 'Yangi suhbatlar uchun rejim',
  'Remove sensitive values before sending': 'Yuborishdan oldin maxfiy qiymatlarni olib tashlash',
  'Card numbers, API keys and tokens, passwords written as “password: …”, IBANs and private keys in page text and attached files are replaced with placeholders. You always see the result before sending.':
    'Sahifa matni va biriktirilgan fayllardagi karta raqamlari, API kalitlar va tokenlar, «password: …» koʻrinishidagi parollar, IBAN va maxfiy kalitlar oʻrinbosarlar bilan almashtiriladi. Yuborishdan oldin natijani doim koʻrasiz.',
  General: 'Umumiy',
  'Everyday questions and writing.': 'Kundalik savollar va matnlar.',
  Coding: 'Dasturlash',
  'Code, debugging and reviews, with a low temperature for steadier answers.': 'Kod, nosozliklarni tuzatish va koʻrib chiqish, barqarorroq javoblar uchun past harorat bilan.',
  Study: 'Oʻqish',
  'Explains step by step and checks understanding.': 'Bosqichma-bosqich tushuntiradi va tushunganingizni tekshiradi.',
  Research: 'Tadqiqot',
  'Structured analysis of what you provide. It does not search the web.': 'Siz bergan maʼlumotlarni tizimli tahlil qiladi. Internetdan qidirmaydi.',
  Summarize: 'Qisqacha bayon qilish',
  'Short summaries of pages, files and text.': 'Sahifalar, fayllar va matnning qisqacha bayoni.',
  'Translate to Russian': 'Rus tiliga tarjima',
  'Translates the text you send into Russian.': 'Yuborgan matningizni rus tiliga tarjima qiladi.',
  'Translate to English': 'Ingliz tiliga tarjima',
  'Translates the text you send into English.': 'Yuborgan matningizni ingliz tiliga tarjima qiladi.',
  'Translate to Uzbek': 'Oʻzbek tiliga tarjima',
  'Translates the text you send into Uzbek (Latin script).': 'Yuborgan matningizni oʻzbek tiliga (lotin yozuvida) tarjima qiladi.',
  'Your mode.': 'Sizning rejimingiz.',

  // Removed sensitive values
  '{n} card numbers': '{n} ta karta raqami',
  '{n} API key or tokens': '{n} ta API kalit yoki token',
  '{n} passwords': '{n} ta parol',
  '{n} private keys': '{n} ta maxfiy kalit',
  '{n} IBANs': '{n} ta IBAN',

  // Page context menu actions
  'Ask about the selection': 'Belgilangan matn haqida soʻrash',
  'Explain the selection': 'Belgilangan matnni tushuntirish',
  'Explain this code': 'Bu kodni tushuntirish',
  'Summarize the selection': 'Belgilangan matnni qisqacha bayon qilish',
  'Translate into Russian': 'Rus tiliga tarjima qilish',
  'Translate into English': 'Ingliz tiliga tarjima qilish',
  'Translate into Uzbek': 'Oʻzbek tiliga tarjima qilish',
  'Explain this page': 'Bu sahifani tushuntirish',
  'Summarize this article': 'Bu maqolani qisqacha bayon qilish',
  'Find the key ideas': 'Asosiy gʻoyalarni topish',
  'Make study notes': 'Oʻquv konspekti tuzish',
  'Summarize the article': 'Maqolani qisqacha bayon qilish',
  'Key ideas': 'Asosiy gʻoyalar',
  'Explain with AI': 'AI yordamida tushuntirish',
  'Analyze this documentation': 'Bu hujjatlarni tahlil qilish',

  // Errors from the AI service and connection checks
  'Save the connection with a valid server address before adding its key.': 'Kalitni qoʻshishdan oldin ulanishni toʻgʻri server manzili bilan saqlang.',
  'Empty key': 'Kalit boʻsh',
  'Key is too long': 'Kalit juda uzun',
  'The system keychain is not available, so the key cannot be stored securely.': 'Tizim kalitlar zanjiri mavjud emas, shuning uchun kalitni xavfsiz saqlab boʻlmaydi.',
  'The server did not answer.': 'Server javob bermadi.',
  'Provider not found. Add it in Settings → AI assistant.': 'Provayder topilmadi. Uni «Sozlamalar → AI yordamchi» boʻlimida qoʻshing.',
  'The server address is not valid.': 'Server manzili notoʻgʻri.',
  'Enter a full server address, for example http://127.0.0.1:1234/v1.': 'Server manzilini toʻliq kiriting, masalan http://127.0.0.1:1234/v1.',
  'Put the API token in the token field, not in the address.': 'API tokenni manzilga emas, token maydoniga yozing.',
  'Use an http:// or https:// address.': 'http:// yoki https:// manzilidan foydalaning.',
  'Use an https:// address for servers on the internet (http:// is only allowed on this computer and private networks).':
    'Internetdagi serverlar uchun https:// manzilidan foydalaning (http:// faqat shu kompyuterda va xususiy tarmoqlarda ruxsat etiladi).',
  'Provider error': 'Provayder xatosi',
  'LM Studio is running but lists no models. Load a model in LM Studio (or run "lms load"), or turn on just-in-time model loading.':
    'LM Studio ishlayapti, lekin birorta model koʻrsatmayapti. LM Studioʼda modelni yuklang («lms load» buyrugʻini bajaring) yoki modellarni talab boʻyicha yuklashni (just-in-time) yoqing.',
  '{name} is running but lists no models.': '{name} ishlayapti, lekin birorta model koʻrsatmayapti.',
  'Choose a model for {name} first.': 'Avval {name} uchun modelni tanlang.',
  'The model ran out of memory. In LM Studio, load it again with a shorter context length, fewer layers offloaded to the GPU or a smaller quantization, then try again.':
    'Modelga xotira yetmadi. LM Studioʼda uni qisqaroq kontekst, GPU ga kamroq qatlam yoki kichikroq kvantlash bilan qayta yuklang va yana urinib koʻring.',
  'The server ran out of memory for this model. Use a smaller model or a shorter context, then try again.':
    'Serverda bu model uchun xotira yetmadi. Kichikroq model yoki qisqaroq kontekstdan foydalaning va yana urinib koʻring.',
  'The conversation is longer than the context the model was loaded with. Start a new chat, send less page text, or load the model with a longer context in LM Studio.':
    'Suhbat model yuklangan kontekstdan uzunroq. Yangi suhbat boshlang, kamroq sahifa matni yuboring yoki LM Studioʼda modelni uzunroq kontekst bilan yuklang.',
  "The conversation is longer than the model's context window. Start a new chat or send less page text.":
    'Suhbat model kontekst oynasidan uzunroq. Yangi suhbat boshlang yoki kamroq sahifa matni yuboring.',
  'No model is loaded in LM Studio. Load one in LM Studio (or run "lms load"), or turn on just-in-time model loading in its server settings.':
    'LM Studioʼda birorta model yuklanmagan. LM Studioʼda modelni yuklang («lms load» buyrugʻini bajaring) yoki server sozlamalarida modellarni talab boʻyicha yuklashni (just-in-time) yoqing.',
  'The model "{model}" is not available on {name}. Download or load it in LM Studio, or pick another model from the list.':
    '«{model}» modeli {name} serverida mavjud emas. Uni LM Studioʼda yuklab oling yoki yuklang yoki roʻyxatdan boshqa modelni tanlang.',
  'The model "{model}" is not available on {name}. Pick another model from the list.': '«{model}» modeli {name} serverida mavjud emas. Roʻyxatdan boshqa modelni tanlang.',
  "LM Studio refused the request ({status}) because it requires an API token. Create one in LM Studio's server settings and paste it in Settings → AI assistant.":
    'LM Studio soʻrovni rad etdi ({status}), chunki API token talab qilinadi. Uni LM Studio server sozlamalarida yarating va «Sozlamalar → AI yordamchi» boʻlimiga joylashtiring.',
  '{name} refused the request ({status}). Check the API key in Settings → AI assistant.': '{name} soʻrovni rad etdi ({status}). «Sozlamalar → AI yordamchi» boʻlimida API kalitni tekshiring.',
  '{name} has no model "{model}" or no chat API at {baseUrl}. Check the model and the address (it usually ends in /v1).':
    '{name} da «{model}» modeli yoki {baseUrl} manzilida chat API yoʻq. Model va manzilni tekshiring (odatda u /v1 bilan tugaydi).',
  '{name} has no API at {baseUrl}. Check the address (for LM Studio it is usually http://127.0.0.1:1234/v1).':
    '{name} da {baseUrl} manzilida API yoʻq. Manzilni tekshiring (LM Studio uchun odatda http://127.0.0.1:1234/v1).',
  '{name} is limiting requests (429). Wait a moment and try again.': '{name} soʻrovlarni cheklamoqda (429). Biroz kutib, yana urinib koʻring.',
  '{name} had an error ({status}): {text}': '{name} da xato yuz berdi ({status}): {text}',
  '{name} had an error ({status}).': '{name} da xato yuz berdi ({status}).',
  '{name} answered {status}: {text}': '{name} javobi {status}: {text}',
  '{name} answered {status}.': '{name} javobi {status}.',
  '{name} did not answer within {seconds} s at {host}. Check that the server is running and reachable.':
    '{name} {host} manzilida {seconds} s ichida javob bermadi. Server ishlayotgani va unga ulanish mumkinligini tekshiring.',
  'The model did not start answering within {seconds} s. A large model may still be loading in LM Studio: wait and try again, or raise the limit in Settings → AI assistant.':
    'Model {seconds} s ichida javob berishni boshlamadi. Katta model hali LM Studioʼda yuklanayotgan boʻlishi mumkin: kutib, yana urinib koʻring yoki «Sozlamalar → AI yordamchi» boʻlimida chegarani oshiring.',
  'The model did not start answering within {seconds} s. A large model may still be loading: wait and try again, or raise the limit in Settings → AI assistant.':
    'Model {seconds} s ichida javob berishni boshlamadi. Katta model hali yuklanayotgan boʻlishi mumkin: kutib, yana urinib koʻring yoki «Sozlamalar → AI yordamchi» boʻlimida chegarani oshiring.',
  'The answer stopped for {seconds} s, so Aether ended the request.': 'Javob {seconds} s davomida kelmadi, shuning uchun Aether soʻrovni tugatdi.',
  'LM Studio is not answering at {host}. Open LM Studio, start the server in the Developer tab (or run "lms server start"), then check again.':
    'LM Studio {host} manzilida javob bermayapti. LM Studioʼni oching, Developer boʻlimida serverni ishga tushiring («lms server start» buyrugʻini bajaring) va qayta tekshiring.',
  'Nothing is answering at {host}. Make sure {name} is running and the address is right.': '{host} manzilida hech narsa javob bermayapti. {name} ishlayotgani va manzil toʻgʻriligini tekshiring.',
  'The address {host} could not be found. Check the server address, and that your private network (for example Tailscale) is connected.':
    '{host} manzili topilmadi. Server manzilini va xususiy tarmogʻingiz (masalan, Tailscale) ulanganini tekshiring.',
  'The connection to {host} timed out. Check that the server is running and reachable.': '{host} ga ulanish vaqti tugadi. Server ishlayotgani va unga ulanish mumkinligini tekshiring.',
  'The certificate of {host} is not trusted, so Aether did not connect. Aether never skips certificate checks.':
    '{host} sertifikati ishonchli emas, shuning uchun Aether ulanmadi. Aether sertifikat tekshiruvini hech qachon oʻtkazib yubormaydi.',
  'This computer is offline.': 'Bu kompyuter tarmoqqa ulanmagan.',
  'The request failed.': 'Soʻrov bajarilmadi.',
  '{name} has no model API at {baseUrl}: the server answered, but not with a model list. Check the address (for LM Studio it is usually http://127.0.0.1:1234/v1).':
    '{name} da {baseUrl} manzilida modellar API yoʻq: server javob berdi, lekin modellar roʻyxati bilan emas. Manzilni tekshiring (LM Studio uchun odatda http://127.0.0.1:1234/v1).',
  '{name} has no chat API at {baseUrl}: the server answered, but not with a reply. Check the address (for LM Studio it is usually http://127.0.0.1:1234/v1).':
    '{name} da {baseUrl} manzilida chat API yoʻq: server javob berdi, lekin model javobisiz. Manzilni tekshiring (LM Studio uchun odatda http://127.0.0.1:1234/v1).',
  '{name} sent back an empty answer. Try again, or check the model in {name}.': '{name} boʻsh javob qaytardi. Yana urinib koʻring yoki {name} dagi modelni tekshiring.',
  'Magnitude could not get enough memory to load this model. Close other programs that use the GPU (for example LM Studio with a model loaded), stop other models in Magnitude, or pick a smaller quant, then try again.':
    'Magnitude bu modelni yuklash uchun yetarli xotira ololmadi. Videokartadan foydalanadigan boshqa dasturlarni yoping (masalan, model yuklangan LM Studio), Magnitude’dagi boshqa modellarni to‘xtating yoki kichikroq kvantni tanlang, so‘ng qayta urinib ko‘ring.',
  'The graphics card stopped responding while {name} ran the model. Try again; if it keeps happening, update the GPU driver or use a smaller model.':
    '{name} modelni ishga tushirayotganda videokarta javob bermay qoldi. Qayta urinib ko‘ring; takrorlansa, videokarta drayverini yangilang yoki kichikroq modelni tanlang.',
  'Magnitude is not answering at {host}. Open the Magnitude app (or run "magnitude serve"), then check again. From another computer, turn on Network access in Magnitude first.':
    'Magnitude {host} manzilida javob bermayapti. Magnitude ilovasini oching (yoki «magnitude serve» buyrug‘ini bajaring), so‘ng qayta tekshiring. Boshqa kompyuterdan ulanish uchun avval Magnitude’da tarmoq orqali kirishni (Network access) yoqing.',
  'Requires a DeepSeek API key.':
    'DeepSeek API kaliti kerak.',
  'Local engine from magnitude.dev. Nothing leaves your computer.':
    'magnitude.dev’dan mahalliy dvigatel. Hech narsa kompyuteringizdan chiqmaydi.',
  'Magnitude on this computer (the app or "magnitude serve").':
    'Shu kompyuterdagi Magnitude (ilova yoki «magnitude serve»).',
  'Hosted, paid by your DeepSeek key.':
    'Bulutli xizmat, DeepSeek kalitingiz orqali to‘lanadi.',
  'prompt {speed} tok/s':
    'so‘rov {speed} token/s',
  'generation {speed} tok/s':
    'generatsiya {speed} token/s',
  'images':
    'rasmlar',
  'Never open Magnitude’s port (10100) to the internet. For another computer, turn on Network access in Magnitude and use a private network such as Tailscale, with its API key.':
    'Magnitude portini (10100) hech qachon internetga ochmang. Boshqa kompyuter uchun Magnitude’da tarmoq orqali kirishni (Network access) yoqing va Tailscale kabi xususiy tarmoqdan Magnitude API kaliti bilan foydalaning.',
  'Attached image {n}':
    'Biriktirilgan rasm {n}',
  'You can attach up to {count} images to one message.':
    'Bitta xabarga ko‘pi bilan {count} ta rasm biriktirish mumkin.',
  '{file} is too large or not a PNG, JPEG, WebP or GIF image.':
    '{file} juda katta yoki PNG, JPEG, WebP yoki GIF rasm emas.',
  '{file}: only text files (code, Markdown, CSV, JSON, logs…) and images (PNG, JPEG, WebP, GIF) can be attached.':
    '{file}: faqat matnli fayllar (kod, Markdown, CSV, JSON, jurnallar…) va rasmlar (PNG, JPEG, WebP, GIF) biriktirilishi mumkin.',
  'Images to send':
    'Yuboriladigan rasmlar',
  'Remove image {n}':
    '{n}-rasmni olib tashlash',
  '{model} does not accept images, according to the server. Choose a model that does, or the Vision mode with one.':
    'Server ma’lumotiga ko‘ra, {model} rasmlarni qabul qilmaydi. Rasm qabul qiladigan modelni yoki shunday modelli Vision rejimini tanlang.',
  'This mode uses its own connection or model: {name} · {model}':
    'Bu rejimning o‘z ulanishi yoki modeli bor: {name} · {model}',
  'the server’s model':
    'server modeli',
  'Attach images':
    'Rasm biriktirish',
  'Attach images for a model that accepts them (or paste or drop them here)':
    'Rasm qabul qiladigan model uchun rasm biriktirish (yoki shu yerga qo‘ying yoki sudrab tashlang)',
  'Top K':
    'Top K',
  '1 to 1000. Sent only to Magnitude, LM Studio and OpenAI-compatible servers.':
    '1 dan 1000 gacha. Faqat Magnitude, LM Studio va OpenAI bilan mos serverlarga yuboriladi.',
  'For reasoning models that accept it. Not sent to DeepSeek, Ollama, Anthropic or Gemini.':
    'Buni qabul qiladigan fikrlovchi modellar uchun. DeepSeek, Ollama, Anthropic va Gemini’ga yuborilmaydi.',
  'Reasoning effort':
    'Fikrlash chuqurligi',
  'Off asks for the whole answer at once. Speed figures then cover the whole answer.':
    'O‘chirilsa, javob birdaniga to‘liq keladi. Unda tezlik butun javob bo‘yicha hisoblanadi.',
  'Stream the answer as it is written':
    'Javobni yozilishi bilan ko‘rsatish',
  'GPU offload, Flash Attention, quantization and the number of loaded models are set in the engine itself (LM Studio, Magnitude); the chat API cannot change them, so they are not offered here.':
    'GPU’ga yuklash, Flash Attention, kvantlash va yuklangan modellar soni dvigatelning o‘zida (LM Studio, Magnitude) sozlanadi; chat API ularni o‘zgartira olmaydi, shuning uchun bu yerda yo‘q.',
  'Model for each mode':
    'Har bir rejim uchun model',
  'Give a mode its own connection, model and values, for example a small model for Fast and a reasoning model for Deep thinking. Empty fields use the chat’s connection. Nothing switches to a paid service unless you choose it here.':
    'Rejimga o‘z ulanishi, modeli va qiymatlarini bering, masalan Fast uchun kichik model va Deep thinking uchun fikrlovchi model. Bo‘sh maydonlar chat ulanishidan olinadi. Bu yerda o‘zingiz tanlamaguningizcha hech narsa pullik xizmatga o‘tmaydi.',
  '{mode}: {field} is out of range.':
    '{mode}: «{field}» qiymati ruxsat etilgan oraliqdan tashqarida.',
  'Chat’s connection':
    'Chat ulanishi',
  'Uses the chat’s connection':
    'Chat ulanishidan foydalanadi',
  'Connection for {mode}':
    '{mode} rejimi uchun ulanish',
  'Connection’s model':
    'Ulanish modeli',
  'Model for {mode}':
    '{mode} rejimi uchun model',
  'Use the chat’s connection again':
    'Yana chat ulanishidan foydalanish',
  'Most tasks: everyday questions and writing.':
    'Ko‘pchilik vazifalar: kundalik savollar va matnlar.',
  'Fast':
    'Fast (tez)',
  'Short, quick answers. Give it a small model for speed.':
    'Qisqa va tez javoblar. Tezlik uchun unga kichik model bering.',
  'Deep thinking':
    'Deep thinking (chuqur fikrlash)',
  'Careful reasoning for hard questions. Slower; works best with a reasoning model.':
    'Qiyin savollar uchun puxta fikrlash. Sekinroq; fikrlovchi model bilan eng yaxshi ishlaydi.',
  'Math':
    'Math (matematika)',
  'Step-by-step solutions with formulas, a check of the answer and of the domain.':
    'Formulalar bilan bosqichma-bosqich yechim, javob va aniqlanish sohasini tekshirish.',
  'Vision':
    'Vision (rasmlar)',
  'Questions about pictures you attach. Needs a model that accepts images.':
    'Biriktirilgan rasmlar haqida savollar. Rasm qabul qiladigan model kerak.',
  '{n} images': '{n} ta rasm',
  'Prompt speed (server)':
    'So‘rov tezligi (server)',
  'How fast the server read the prompt, as it reports itself. Only some servers (Magnitude, llama.cpp) report it.':
    'Server so‘rovni qanchalik tez qayta ishlagani, o‘z ma’lumotiga ko‘ra. Buni faqat ayrim serverlar (Magnitude, llama.cpp) bildiradi.',
  'Context used':
    'Band kontekst',
  'Tokens of the last request (prompt and answer) as a share of the context the server reports for the model.':
    'Oxirgi so‘rov tokenlari (so‘rov va javob) server model uchun ko‘rsatgan kontekstga nisbatan.',
  'Generation speed reported by the server':
    'Server bildirgan generatsiya tezligi',
  'Measured by Aether':
    'Aether o‘lchagan',
  'Figures measured by Aether for requests in this session. “Prompt” and “generation” speeds are shown only when the server reports them itself (Magnitude, llama.cpp).':
    'Aether ushbu seansdagi so‘rovlar uchun o‘lchagan ko‘rsatkichlar. So‘rov va generatsiya tezligi faqat server o‘zi bildirsa ko‘rsatiladi (Magnitude, llama.cpp).',
  'What the operating system and Chromium report. The AI server’s own memory and VRAM use are not available through its API, so they are not shown.':
    'Operatsion tizim va Chromium bildirgan ma’lumotlar. AI serverning o‘zi egallagan xotira va VRAM uning API orqali mavjud emas, shuning uchun ko‘rsatilmaydi.',
  'Memory (RAM)':
    'Xotira (RAM)',
  '{free} free of {total}':
    '{total} dan {free} bo‘sh',
  'Graphics card':
    'Videokarta',
  'Not reported':
    'Bildirilmagan',
  'VRAM in use':
    'Band VRAM',
  'Not available':
    'Mavjud emas',
  'Measurement history':
    'O‘lchovlar tarixi',
  'Averages per model over the requests saved on this computer (up to 500). Only figures and model names are kept, never what was asked or answered.':
    'Ushbu kompyuterda saqlangan so‘rovlar (500 tagacha) bo‘yicha har bir model uchun o‘rtacha qiymatlar. Faqat raqamlar va model nomlari saqlanadi, savol va javoblar emas.',
  'Clear history':
    'Tarixni tozalash',
  'Requests':
    'So‘rovlar',
  'Prompt (server)':
    'So‘rov (server)',
  'Generation (server)':
    'Generatsiya (server)',
  'No measurements yet. Ask the assistant something, or run the benchmark below.':
    'Hozircha o‘lchovlar yo‘q. Yordamchiga savol bering yoki quyidagi benchmarkni ishga tushiring.',
  'AI Benchmark':
    'AI Benchmark',
  'The same short tasks with the same settings (temperature 0, up to 1,024 tokens) for each connection, one request at a time. Every answer is checked against the known result, so speed is shown next to accuracy. Results stay on this computer.':
    'Har bir ulanish uchun bir xil sozlamalar (temperature 0, 1024 tokengacha) bilan bir xil qisqa vazifalar, bir vaqtda bitta so‘rov. Har bir javob ma’lum natija bilan solishtiriladi, shuning uchun tezlik yonida aniqlik ham ko‘rinadi. Natijalar shu kompyuterda qoladi.',
  'Add a connection in Settings → AI assistant first.':
    'Avval Sozlamalar → AI yordamchi bo‘limida ulanish qo‘shing.',
  'Connections to test':
    'Tekshiriladigan ulanishlar',
  'no model chosen':
    'model tanlanmagan',
  'paid':
    'pullik',
  'Task categories':
    'Vazifa toifalari',
  'Run benchmark':
    'Benchmarkni boshlash',
  '{done} of {total} tasks':
    '{total} tadan {done} ta vazifa',
  'A paid service is ticked: its requests are billed to your key.':
    'Pullik xizmat belgilangan: uning so‘rovlari kalitingiz hisobidan to‘lanadi.',
  'Earlier runs:':
    'Oldingi ishga tushirishlar:',
  'Delete this run':
    'Bu ishga tushirishni o‘chirish',
  'Connection and model':
    'Ulanish va model',
  'Correct':
    'To‘g‘ri',
  '{correct} of {total}':
    '{total} tadan {correct}',
  'stopped before the end':
    'oxirigacha yetmay to‘xtatilgan',
  'Wrong':
    'Noto‘g‘ri',
  'Skipped: the server says this model does not accept images.':
    'O‘tkazib yuborildi: server ma’lumotiga ko‘ra, model rasm qabul qilmaydi.',
  'Skipped: the server does not say whether this model accepts images.':
    'O‘tkazib yuborildi: server model rasm qabul qilish-qilmasligini bildirmaydi.',
  'expected: {answer}':
    'kutilgan: {answer}',
  'Algebra':
    'Algebra',
  'Geometry':
    'Geometriya',
  'Logic':
    'Mantiq',
  'Programming':
    'Dasturlash',
  'Reading comprehension':
    'Matnni tushunish',
  'Images (Vision)':
    'Rasmlar (Vision)',
  'A benchmark is already running.':
    'Benchmark allaqachon ishlamoqda.',
  'Show {n} answers': '{n} ta javobni ko‘rsatish',
  'Explain the difficult terms':
    'Murakkab atamalarni tushuntirish',
  'Make flashcards':
    'O‘quv kartochkalari tuzish',
  'Ask about this page':
    'Bu sahifa haqida so‘rash',
  'Make flashcards from this page':
    'Bu sahifadan kartochkalar tuzish',
  'Analyze the tables on this page':
    'Sahifadagi jadvallarni tahlil qilish',
  'Compare with other open pages':
    'Boshqa ochiq sahifalar bilan solishtirish',
};
