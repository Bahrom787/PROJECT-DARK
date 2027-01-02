/**
 * The words of the iPhone app. Aether's texts are shared with the desktop; here are the strings
 * only the phone has, and the phone's wording where the desktop's would be wrong (Electron,
 * windows, a mouse). Checked together with the desktop's by tests/unit/i18n.test.ts.
 */
import type { Locale, PhoneTexts } from '@shared/i18n';
import { RU_PHONE } from './ru';
import { UZ_PHONE } from './uz';

/** A desktop text and what the phone shows instead. */
export const INSTEAD: Record<string, string> = {
  'Aether is built on Electron, which ships its own copy of Chromium. It updates when Aether updates.': 'On iPhone every browser shows pages with WebKit, the engine of iOS, and so does Aether. It updates with iOS.',
  'Extensions are limited to what Electron supports. Many Chrome Web Store extensions will not work.': 'Extensions need iOS 18.4 or later and are limited to what WebKit supports. Many Chrome Web Store extensions will not work.',
  'Web pages run in Chromium’s sandbox with context isolation; Aether does not turn these protections off.': 'Web pages run in WebKit’s own processes, apart from Aether; Aether does not turn these protections off.',
  'Web pages run in Chromium’s sandbox with context isolation and no Node.js access.': 'Web pages run in WebKit’s own processes, apart from Aether; Aether does not turn these protections off.',
  'Aether runs on Electron, which supports only part of the Chrome extensions API. Unpacked extensions with content scripts, background workers and popups usually work: open a popup from the extensions panel (Ctrl+Shift+X, or ⌘⇧X on a Mac) or pin it to the toolbar. The panel also works in Immersive and Pure modes. Each extension lists the permissions and manifest keys that Electron does not document as supported, so you can see in advance what may not work. Installing from the Chrome Web Store is not supported.':
    'Extensions run in WebKit, which supports part of what Chrome’s can do, and need iOS 18.4 or later. Put the unpacked folder of an extension into the Files app and choose it here. Open its popup from Extensions in the menu. Installing from the Chrome Web Store or the App Store is not supported.',
  'Manifest V2: Chrome no longer runs these extensions, and newer versions of Electron may stop loading them.': 'Manifest V2: an older kind of extension that Chrome no longer runs.',
  'Not documented as supported by Electron: {list}. These may or may not work.': 'Not checked on iPhone: {list}. These may or may not work.',
  'This file can run programs on your computer. Open it only if you trust {source}.': 'This file is a program for a computer. iPhone does not run it; pass it on only if you trust {source}.',
  'Open “{name}”? It can make changes to your computer.': 'Open “{name}”? It is a program for a computer, and iPhone can only show what is in it.',
  'What Aether uses on this computer, as Electron reports it, refreshed every 2 seconds.': 'What Aether itself uses, as iOS reports it, refreshed every 2 seconds. iOS does not tell an app what its pages use.',
  'Still background, less blur, no tab pictures for the palette, and inactive tabs sleep after 10 minutes at most. Battery Saver turns it on only while the computer runs on battery.': 'Still background, less blur, no tab pictures for the palette, and inactive tabs sleep after 10 minutes at most. Battery Saver turns it on only while iPhone is not charging.',
  'When the computer is short of memory': 'When iPhone is short of memory',
  'For computers with little memory: no animations or WebGL effects, simple glass, no moving wallpaper, slower widgets, at most 4 background tabs awake for 10 minutes. Sites, bookmarks and your data stay as they are.': 'For older iPhones: no animations or WebGL effects, simple glass, no moving wallpaper, slower widgets, at most 4 background tabs awake for 10 minutes. Sites, bookmarks and your data stay as they are.',
  'What the operating system and Chromium report. The AI server’s own memory and VRAM use are not available through its API, so they are not shown.': 'What iOS reports. The AI server’s own memory and VRAM use are not available through its API, so they are not shown.',
  'Its memory use (VRAM) is not shown: neither Chromium nor the model servers report it reliably.': 'Its memory use (VRAM) is not shown: the model servers do not report it reliably.',
  'Not shown: Chromium and Electron report no reliable figure for graphics memory, so Aether does not guess one.': 'Not shown: iOS gives no figure for graphics memory, so Aether does not guess one.',
  'whole computer': 'whole iPhone',
  'Keyboard media keys and the system media controls go to the page through Chromium’s Media Session support. Tabs are not put to sleep while they play.': 'The controls in Control Center and on the lock screen go to the page that plays. Tabs are not put to sleep while they play.',
  'Blocks requests to advertising and tracking servers listed by EasyList and EasyPrivacy. It never changes the page you open and does not turn off any of Chromium’s protections. Some adverts can still show: those served from a site’s own domain, inside videos, or by rules Aether does not apply.':
    'WebKit blocks requests to advertising and tracking servers listed by EasyList and EasyPrivacy. iOS does not tell Aether how many it blocked, so there is no count. Some adverts can still show: those served from a site’s own domain, inside videos, or by rules Aether does not apply.',
  'Press the keys in any program: Aether takes one picture of the screen and shows it to you. After you press Send, a model that reads pictures explains the tasks step by step, or gives short numbered answers, in a small window on top.':
    'Take the open page, a photo or a screenshot from any app: Aether shows the picture to you first. After you press Send, a model that reads pictures explains the tasks step by step, or gives short numbered answers.',
  'Off until you turn it on: the keys are free for other programs and nothing is captured. Turning it off also stops a picture that is being taken.': 'Off until you turn it on. iOS lets no app look at the screen by itself: you choose every picture.',
  'One picture for each press. It stays in memory and is overwritten when the window closes.': 'One picture at a time. It stays in memory and is overwritten when the assistant closes.',
  'For studying on your own, practice and everyday work. The window is visible in screen sharing and recordings, and pictures protected by a program stay black: Aether does not get around either.': 'For studying on your own, practice and everyday work. Aether does not get around the protection of other apps.',
  'The window shows every picture first, also when the model is on this computer. You can send only a part of it, paint over what is private, and see the exact address it goes to. Consent holds for that one picture and that address, and ends when the connection changes.': 'You see every picture first. You can send only a part of it, paint over what is private, and see the exact address it goes to. Consent holds for that one picture and that address, and ends when the connection changes.',
  '“Find text and personal details” reads the picture on this computer (English, Russian and Uzbek, without the internet) and suggests what to hide: e-mail addresses, phone and card numbers, keys and passwords. It does not find everything.': '“Find text and personal details” reads the picture on this iPhone, without the internet, and suggests what to hide: e-mail addresses, phone and card numbers, keys and passwords. It does not find everything.',
  'You can also move the window by its top bar and resize it by its corner.': 'How the answer looks.',
  'You can switch in the window; the same picture is used.': 'You can switch while you look at it; the same picture is used.',
  'The server does not say whether this model reads pictures. If it cannot, the window tells you.': 'The server does not say whether this model reads pictures. If it cannot, the assistant tells you.',
  'Keep every picture on this computer': 'Keep every picture on this iPhone',
  'New picture of the screen': 'Another picture',
  'Reading the screen…': 'Opening the picture…',
  'The picture of the screen': 'The picture',
  'Save the picture of the screen': 'Save the picture',
  'The system gave no picture of the screen. Try again; if it keeps happening, check the screen recording permission.': 'No picture was chosen.',
  'AI Screen Assistant': 'Pictures and AI',
  'AI Screen Assistant (in any program)': 'Ask about a picture',
  'Your system Downloads folder': 'Downloads, in Aether’s folder in the Files app',
  'Mouse & keyboard': 'Keyboard',
  'Change it in Mouse & keyboard (command “AI HUD over the page”).': 'For a connected keyboard. Change it in Keyboard.',
  'A small assistant over the page. It does not shrink the page or switch the tab, and the page keeps the keyboard until you click the HUD.': 'A small assistant over the page. It does not shrink the page or switch the tab.',
  'Off: the HUD only appears, and you click it to type.': 'Off: the HUD only appears, and you tap it to type.',
  'Click a shortcut and press the new keys. Esc cancels. Aether warns when keys are also used by another command or usually by the system.': 'For a keyboard connected to iPhone. Tap a shortcut and press the new keys. Esc cancels.',
  'Window fullscreen, a page’s own fullscreen (like a video) and the interface mode are separate. You can always get back with Esc pressed twice or the exit shortcut.': 'How much of the interface stays on the screen. Tap the strip at the edge to bring it back.',
  'Panels hide and appear at the screen edge or on a hotkey.': 'The bars hide. Tap the strip at the edge to bring them back.',
  'Also enter window fullscreen': 'Also hide the clock and the battery',
  'Window background': 'Background',
  'Shown behind the glass panels and on the new tab page.': 'Shown on the new tab page.',
  'Pause animated backgrounds when the window is not in focus': 'Pause animated backgrounds when Aether is not in front',
  'Scratch workspace on this computer. Open a folder to work on a project.': 'A place to try things, kept on this iPhone. Open a folder to work on a project.',
  'Applied to the editor. Ctrl+Z (⌘Z) undoes it.': 'Applied to the editor. Shake iPhone to undo it.',
  'Open an article, press the reader button in the address bar (or Ctrl+Alt+R), then Save offline.': 'Open an article, choose Reader in the menu, then Save offline.',
  'LM Studio’s local server.': 'LM Studio on your computer. Turn on “Serve on Local Network” there and use the computer’s address in your network.',
  'Magnitude on this computer (the app or "magnitude serve").': 'Magnitude on your computer. Turn on Network access there and use the computer’s address in your network.',
  'Ollama on this computer.': 'Ollama on your computer. Let it listen on the network (OLLAMA_HOST=0.0.0.0) and use the computer’s address.',
  'Local engine from magnitude.dev. Nothing leaves your computer.': 'An AI server on your own computer (magnitude.dev), reached over your network.',
  'Local models. Nothing leaves your computer.': 'AI models on your own computer, reached over your network.',
  'The page underneath keeps running. Clicking here moves the keyboard to the panel, just like clicking any other window.': 'The page underneath keeps running.',
  'Updates are not available in this build.': 'On iPhone a new version is installed the same way as this one was.',
  'Opened by the Home button and new windows.': 'Opened by the Home button.',
};

const RULES: Record<Locale, [RegExp, string][]> = {
  en: [
    [/\b([Tt])his computer/g, '$1his iPhone'],
    [/\b(on|your|other|between) computers\b/g, '$1 devices'],
    [/\b(every|each|one) computer\b/g, '$1 device'],
    [/\bClick\b/g, 'Tap'],
    [/\bclick\b/g, 'tap'],
  ],
  ru: [
    [/([Ээ])том компьютере/g, '$1том iPhone'],
    [/([Ээ])того компьютера/g, '$1того iPhone'],
    [/([Ээ])тот компьютер/g, '$1тот iPhone'],
    [/([Ээ])тому компьютеру/g, '$1тому iPhone'],
    [/([Ээ])тим компьютером/g, '$1тим iPhone'],
    [/компьютерами/g, 'устройствами'],
    [/компьютерах/g, 'устройствах'],
    [/компьютерам/g, 'устройствам'],
    [/компьютеров/g, 'устройств'],
    [/компьютеры/g, 'устройства'],
    [/(каждом|одном) компьютере/g, '$1 устройстве'],
    [/каждого компьютера/g, 'каждого устройства'],
  ],
  uz: [
    [/\b([Ss]hu|[Uu]shbu|[Bb]u) kompyuter/g, '$1 iPhone'],
    [/\biPhone(da|dan|ga|ni|ning|dagi)\b/g, 'iPhoneʼ$1'],
    [/kompyuterlar/g, 'qurilmalar'],
  ],
};

export function adjust(locale: Locale, text: string): string {
  return RULES[locale].reduce((now, [from, to]) => now.replace(from, to), text);
}

export const PHONE_TEXTS: PhoneTexts = { instead: INSTEAD, ru: RU_PHONE, uz: UZ_PHONE, adjust };
