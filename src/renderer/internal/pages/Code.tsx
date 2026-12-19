/**
 * aether://code — AI Studio: a code workspace with Monaco Editor, a sandboxed HTML/CSS/JS
 * preview, Markdown preview and an AI code assistant. The assistant only answers; a change it
 * proposes is shown as a diff and applied to the editor only when the user presses Apply, where
 * Ctrl+Z undoes it. Files on disk change only when the user saves a file of a folder they opened,
 * after seeing what changes, and the save can be undone. The model never reads or writes files
 * by itself and gets no tools.
 */
import { Bug, Download, Eye, FilePlus, FolderOpen, MessageSquare, Save, Send, Sparkles, Square, Trash2, Undo2, Wand2, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { formatStats, type AiRequestStats } from '@shared/ai';
import { findMode, resolveModeRequest, systemPromptFor } from '@shared/ai-modes';
import { wrapUntrusted } from '@shared/ai-context';
import { codeBlocks, languageOf, previewDocument, type CodeProject } from '@shared/code';
import { networkOfUrl } from '@shared/network';
import { hostOf } from '@shared/url';
import { call, on } from '@common/api';
import { useT } from '@common/i18n';
import { useCore } from '@common/store';
import { PageHeader, errorText } from '../Shell';
import type { DiffRequest } from './code/Editor';

const Editor = lazy(() => import('./code/Editor'));
const Markdown = lazy(() => import('@common/chat/Markdown').then((m) => ({ default: m.Markdown })));

interface FileState {
  path: string;
  content: string;
  /** Content on disk when it was opened or last saved (files of an opened folder only). */
  disk?: string;
}

const SCRATCH_KEY = 'aether.code.scratch';
const STARTER: FileState[] = [
  { path: 'index.html', content: '<!doctype html>\n<html>\n  <head>\n    <link rel="stylesheet" href="style.css">\n  </head>\n  <body>\n    <h1>Hello from AI Studio</h1>\n    <button id="b">Click</button>\n    <script src="app.js"></script>\n  </body>\n</html>\n' },
  { path: 'style.css', content: 'body {\n  font-family: system-ui, sans-serif;\n  padding: 2rem;\n}\n' },
  { path: 'app.js', content: "document.getElementById('b').addEventListener('click', () => {\n  document.querySelector('h1').textContent = 'Clicked';\n});\n" },
];

type Action = 'explain' | 'bugs' | 'refactor' | 'generate' | 'ask';
const ACTION_PROMPTS: Record<Action, string> = {
  explain: 'Explain what this file does, part by part, in simple words.',
  bugs: 'Find bugs and risky code in this file. For each: the line, what goes wrong, and the fix. If you propose a corrected file, give the whole file in one fenced code block.',
  refactor: 'Suggest a refactoring that keeps the behaviour the same and makes the code clearer. Give the whole new file in one fenced code block, then list what changed.',
  generate: 'Write the code the user asks for. Give the whole result in one fenced code block with the language named.',
  ask: '',
};

function loadScratch(): FileState[] {
  try {
    const saved = JSON.parse(localStorage.getItem(SCRATCH_KEY) ?? 'null') as FileState[] | null;
    return Array.isArray(saved) && saved.every((f) => typeof f.path === 'string' && typeof f.content === 'string') && saved.length ? saved : STARTER;
  } catch {
    return STARTER;
  }
}

export default function CodePage() {
  const settings = useCore((s) => s.settings);
  const tr = useT();
  const { t } = tr;
  const [project, setProject] = useState<Pick<CodeProject, 'id' | 'name' | 'skipped'> | null>(null);
  const [files, setFiles] = useState<FileState[]>(loadScratch);
  const [active, setActive] = useState<string>(() => loadScratch()[0]?.path ?? 'index.html');
  const [preview, setPreview] = useState(false);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [stats, setStats] = useState<AiRequestStats | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [diff, setDiff] = useState<DiffRequest | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  const [undoSave, setUndoSave] = useState<{ path: string; previous: string | null } | null>(null);
  const target = useRef<string | null>(null);
  const frame = useRef<HTMLIFrameElement | null>(null);

  // The scratch workspace (no folder opened) is kept in this page's local storage.
  useEffect(() => {
    if (!project) localStorage.setItem(SCRATCH_KEY, JSON.stringify(files.map(({ path, content }) => ({ path, content }))));
  }, [files, project]);

  useEffect(
    () =>
      on('ai:stream', (event) => {
        if (event.requestId !== target.current) return;
        if (event.type === 'delta') setAnswer((a) => a + event.text);
        else if (event.type === 'error' || event.type === 'done') {
          if (event.type === 'error') setMessage(event.message);
          if (event.stats) setStats(event.stats);
          target.current = null;
          setRunning(null);
        }
      }),
    [],
  );

  const file = files.find((f) => f.path === active) ?? files[0] ?? null;
  const language = file ? languageOf(file.path) : 'plaintext';
  const blocks = useMemo(() => codeBlocks(answer), [answer]);
  const entry = files.find((f) => f.path === active && languageOf(f.path) === 'html')?.path ?? files.find((f) => /(^|\/)index\.html?$/.test(f.path))?.path ?? file?.path ?? '';
  const html = useMemo(() => (preview && entry ? previewDocument(files, entry) : ''), [preview, entry, files]);

  // The sandboxed preview frame asks for the document once it is ready.
  useEffect(() => {
    if (!preview) return;
    const listener = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && (e.data as { ready?: boolean })?.ready) frame.current?.contentWindow?.postMessage({ html }, '*');
    };
    addEventListener('message', listener);
    return () => removeEventListener('message', listener);
  }, [preview, html]);

  if (!settings) return null;
  const mode = findMode('coding', settings.ai.customModes);
  const current = settings.ai.providers.find((p) => p.id === settings.ai.activeProviderId) ?? settings.ai.providers[0] ?? null;
  const request = current ? resolveModeRequest(mode, current.id, settings.ai.providers, settings.ai.modeSettings['coding']) : null;
  const provider = request ? settings.ai.providers.find((p) => p.id === request.providerId) ?? null : null;
  const offDevice = provider ? networkOfUrl(provider.baseUrl) !== 'this-device' : false;

  const update = (path: string, content: string) => setFiles((list) => list.map((f) => (f.path === path ? { ...f, content } : f)));

  const ask = async (action: Action) => {
    if (!provider || !file || running) return;
    if ((action === 'generate' || action === 'ask') && !question.trim()) {
      setMessage(t('Write what you want first.'));
      return;
    }
    if (offDevice && settings.ai.confirmBeforeSendingPage && !confirm(t('This sends {file} to {name} at {host}, which is not this computer. Send it?', { file: file.path, name: provider.name, host: hostOf(provider.baseUrl) }))) return;
    setMessage(null);
    setAnswer('');
    setStats(null);
    const requestId = `code-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    target.current = requestId;
    setRunning(requestId);
    const ask = [ACTION_PROMPTS[action], question.trim()].filter(Boolean).join('\n\n');
    try {
      await call('ai:chat', {
        requestId,
        providerId: request!.providerId,
        messages: [
          { role: 'system', content: systemPromptFor(mode) },
          { role: 'user', content: wrapUntrusted('file', { 'File name': file.path, Language: language }, file.content.slice(0, 200_000)) },
          { role: 'user', content: ask },
        ],
        ...(request!.model ? { model: request!.model } : {}),
        ...(Object.keys(request!.params).length ? { params: request!.params } : {}),
      });
    } catch (e) {
      setMessage(errorText(e));
      target.current = null;
      setRunning(null);
    }
  };

  const openFolder = async () => {
    setMessage(null);
    try {
      const opened = await call('code:openFolder');
      if (!opened) return;
      if (project) void call('code:close', project.id);
      setProject({ id: opened.id, name: opened.name, skipped: opened.skipped });
      const list = opened.files.map((f) => ({ path: f.path, content: f.content, disk: f.content }));
      setFiles(list.length ? list : [{ path: 'README.md', content: '' }]);
      setActive(list.find((f) => /(^|\/)index\.html?$/.test(f.path))?.path ?? list[0]?.path ?? 'README.md');
      setUndoSave(null);
    } catch (e) {
      setMessage(errorText(e));
    }
  };

  const save = () => {
    if (!project || !file) return;
    setDiff({ kind: 'save', path: file.path, original: file.disk ?? '', modified: file.content, language });
  };

  const confirmDiff = async (request: DiffRequest, apply: (code: string) => void) => {
    if (request.kind === 'proposal') {
      apply(request.modified);
      setDiff(null);
      setMessage(t('Applied to the editor. Ctrl+Z (⌘Z) undoes it.'));
      return;
    }
    try {
      const result = await call('code:save', project!.id, request.path, request.modified);
      setFiles((list) => list.map((f) => (f.path === request.path ? { ...f, disk: request.modified } : f)));
      setUndoSave({ path: request.path, previous: result.previous });
      setDiff(null);
      setMessage(t('Saved {file}.', { file: request.path }));
    } catch (e) {
      setMessage(errorText(e));
    }
  };

  const revertSave = async () => {
    if (!undoSave || !project) return;
    try {
      // A file that did not exist before is emptied, not deleted: Aether never deletes files.
      const restore = undoSave.previous ?? '';
      await call('code:save', project.id, undoSave.path, restore);
      setFiles((list) => list.map((f) => (f.path === undoSave.path ? { ...f, content: restore, disk: restore } : f)));
      setMessage(t('The save of {file} was undone.', { file: undoSave.path }));
      setUndoSave(null);
    } catch (e) {
      setMessage(errorText(e));
    }
  };

  const newFile = (name: string) => {
    const path = name.trim().replace(/\\/g, '/').replace(/^\/+/, '');
    setNaming(null);
    if (!path || path.split('/').some((p) => p === '..' || p === '')) return;
    if (files.some((f) => f.path === path)) return setActive(path);
    setFiles((list) => [...list, { path, content: '' }]);
    setActive(path);
  };

  const dirty = (f: FileState) => f.disk !== undefined && f.disk !== f.content;

  return (
    <div className="h-screen flex flex-col px-4 py-3 gap-3">
      <PageHeader title={t('AI Studio')} subtitle={project ? t('Folder: {name}', { name: project.name }) : t('Scratch workspace on this computer. Open a folder to work on a project.')} />
      <div className="flex flex-wrap gap-2 items-center text-sm">
        {naming !== null ? (
          <input
            className="ae-input !w-56 !h-8"
            autoFocus
            value={naming}
            placeholder={t('File name, for example component.tsx')}
            aria-label={t('New file name')}
            onChange={(e) => setNaming(e.target.value)}
            onBlur={() => setNaming(null)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') newFile(naming);
              if (e.key === 'Escape') setNaming(null);
            }}
          />
        ) : (
          <button className="ae-btn subtle" onClick={() => setNaming('')}>
            <FilePlus size={14} /> {t('New file')}
          </button>
        )}
        <button className="ae-btn subtle" onClick={() => void openFolder()}>
          <FolderOpen size={14} /> {t('Open folder…')}
        </button>
        {project ? (
          <button className="ae-btn subtle" disabled={!file || !dirty(file)} onClick={save}>
            <Save size={14} /> {t('Save to disk…')}
          </button>
        ) : null}
        {undoSave ? (
          <button className="ae-btn subtle" onClick={() => void revertSave()}>
            <Undo2 size={14} /> {t('Undo the save')}
          </button>
        ) : null}
        <button className="ae-btn subtle" disabled={!file} onClick={() => file && void call('code:export', file.path.split('/').pop() ?? 'file.txt', file.content)}>
          <Download size={14} /> {t('Export file…')}
        </button>
        <button className={`ae-btn subtle ${preview ? 'active' : ''}`} onClick={() => setPreview((p) => !p)} aria-pressed={preview}>
          <Eye size={14} /> {t('Preview')}
        </button>
        {project?.skipped ? <span className="text-xs text-muted">{t('{n} files were left out (not text, too large or too many).', { n: project.skipped })}</span> : null}
        {message ? (
          <span className="text-xs ml-auto" role="status">
            {message}
          </span>
        ) : null}
      </div>
      <div className="flex-1 min-h-0 grid grid-cols-[200px_1fr_360px] gap-3">
        <nav className="glass rim ae-card p-2 overflow-auto text-[12.5px]" aria-label={t('Files')}>
          {files.map((f) => (
            <div key={f.path} className={`group flex items-center gap-1 rounded px-1.5 py-1 cursor-pointer ${f.path === file?.path ? 'bg-[var(--ae-accent-soft)]' : 'hover:bg-[var(--ae-raised)]'}`} onClick={() => setActive(f.path)}>
              <span className="truncate flex-1" title={f.path}>
                {f.path}
                {dirty(f) ? ' •' : ''}
              </span>
              {!project ? (
                <button
                  className="ae-icon-btn !w-5 !h-5 opacity-0 group-hover:opacity-100"
                  aria-label={t('Remove {name}', { name: f.path })}
                  onClick={(e) => {
                    e.stopPropagation();
                    setFiles((list) => list.filter((x) => x.path !== f.path));
                  }}
                >
                  <Trash2 size={11} />
                </button>
              ) : null}
            </div>
          ))}
        </nav>
        <div className="glass rim ae-card overflow-hidden flex flex-col min-h-0">
          <div className={`grid ${preview ? 'grid-rows-2' : 'grid-rows-1'} flex-1 min-h-0`}>
            {file ? (
              <Suspense fallback={<div className="p-3 text-sm text-muted">{t('Loading the editor…')}</div>}>
                <Editor
                  path={file.path}
                  value={file.content}
                  language={language}
                  dark={document.documentElement.dataset['kind'] !== 'light'}
                  onChange={(v) => update(file.path, v)}
                  diff={diff}
                  onDiffConfirm={confirmDiff}
                  onDiffCancel={() => setDiff(null)}
                />
              </Suspense>
            ) : (
              <div className="p-3 text-sm text-muted">{t('No file open.')}</div>
            )}
            {preview ? (
              language === 'markdown' && file ? (
                <div className="overflow-auto p-4 border-t border-ae-border">
                  <Suspense fallback={null}>
                    <Markdown text={file.content} />
                  </Suspense>
                </div>
              ) : (
                <iframe
                  ref={frame}
                  key={html}
                  title={t('Preview')}
                  src="aether://preview/"
                  sandbox="allow-scripts allow-modals"
                  className="w-full h-full bg-white border-t border-ae-border"
                  data-testid="code-preview"
                />
              )
            ) : null}
          </div>
        </div>
        <aside className="glass rim ae-card p-3 flex flex-col gap-2 min-h-0 text-sm" aria-label={t('AI code assistant')}>
          <div className="text-xs text-muted">
            {provider ? t('Coding mode · {name} at {host}', { name: provider.name, host: hostOf(provider.baseUrl) }) : t('Add a connection in Settings → AI assistant first.')}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button className="ae-btn subtle !h-7" disabled={!provider || !!running} onClick={() => void ask('explain')}>
              <MessageSquare size={13} /> {t('Explain')}
            </button>
            <button className="ae-btn subtle !h-7" disabled={!provider || !!running} onClick={() => void ask('bugs')}>
              <Bug size={13} /> {t('Find bugs')}
            </button>
            <button className="ae-btn subtle !h-7" disabled={!provider || !!running} onClick={() => void ask('refactor')}>
              <Wand2 size={13} /> {t('Suggest a refactoring')}
            </button>
          </div>
          <textarea className="ae-input !h-auto min-h-[60px] text-[13px]" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={t('Ask about this file, or describe a component to generate…')} aria-label={t('Request to the assistant')} />
          <div className="flex gap-1.5">
            <button className="ae-btn subtle !h-7" disabled={!provider || !!running} onClick={() => void ask('generate')}>
              <Sparkles size={13} /> {t('Generate')}
            </button>
            <button className="ae-btn primary !h-7" disabled={!provider || !!running} onClick={() => void ask('ask')}>
              <Send size={13} /> {t('Ask')}
            </button>
            {running ? (
              <button className="ae-btn !h-7" onClick={() => void call('ai:cancel', running)}>
                <Square size={13} /> {t('Stop')}
              </button>
            ) : null}
          </div>
          <div className="flex-1 min-h-0 overflow-auto" data-testid="code-answer">
            {answer ? (
              <Suspense fallback={<pre className="whitespace-pre-wrap">{answer}</pre>}>
                <Markdown text={answer} />
              </Suspense>
            ) : null}
            {stats ? <div className="text-[11px] text-muted mt-1">{formatStats(stats, tr)}</div> : null}
          </div>
          {!running && blocks.length && file ? (
            <div className="flex flex-col gap-1">
              {blocks.slice(0, 3).map((b, i) => (
                <button key={i} className="ae-btn subtle !h-7 justify-start" onClick={() => setDiff({ kind: 'proposal', path: file.path, original: file.content, modified: b.code, language })}>
                  {t('Review change {n} for {file}', { n: i + 1, file: file.path })}
                </button>
              ))}
            </div>
          ) : null}
          {diff ? (
            <button className="ae-btn subtle !h-7" onClick={() => setDiff(null)}>
              <X size={13} /> {t('Close the comparison')}
            </button>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
