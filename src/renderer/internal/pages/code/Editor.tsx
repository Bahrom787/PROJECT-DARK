/**
 * The Monaco editor of AI Studio, and its comparison view. A proposed change (from the
 * assistant) or a save (to disk) is shown side by side before it happens; the change goes into
 * the editor as one edit, so Ctrl+Z (⌘Z) takes it back.
 */
import { useEffect, useRef } from 'react';
import { useT } from '@common/i18n';
import { monaco } from './monaco-setup';

export interface DiffRequest {
  kind: 'proposal' | 'save';
  path: string;
  original: string;
  modified: string;
  language: string;
}

interface Props {
  path: string;
  value: string;
  language: string;
  dark: boolean;
  onChange: (value: string) => void;
  diff: DiffRequest | null;
  onDiffConfirm: (diff: DiffRequest, apply: (code: string) => void) => void;
  onDiffCancel: () => void;
}

export default function Editor({ path, value, language, dark, onChange, diff, onDiffConfirm, onDiffCancel }: Props) {
  const { t } = useT();
  const host = useRef<HTMLDivElement | null>(null);
  const diffHost = useRef<HTMLDivElement | null>(null);
  const editor = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const models = useRef(new Map<string, monaco.editor.ITextModel>());
  const changeRef = useRef(onChange);
  changeRef.current = onChange;

  useEffect(() => {
    if (!host.current) return;
    const instance = monaco.editor.create(host.current, { automaticLayout: true, minimap: { enabled: false }, fontSize: 13, tabSize: 2, scrollBeyondLastLine: false, theme: dark ? 'vs-dark' : 'vs' });
    editor.current = instance;
    const sub = instance.onDidChangeModelContent(() => changeRef.current(instance.getValue()));
    const all = models.current;
    return () => {
      sub.dispose();
      instance.dispose();
      for (const m of all.values()) m.dispose();
      all.clear();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => monaco.editor.setTheme(dark ? 'vs-dark' : 'vs'), [dark]);

  // One model per file keeps each file's own undo history.
  useEffect(() => {
    const instance = editor.current;
    if (!instance) return;
    let model = models.current.get(path);
    if (!model) {
      model = monaco.editor.createModel(value, language, monaco.Uri.parse(`file:///${encodeURI(path)}`));
      models.current.set(path, model);
    } else if (model.getValue() !== value) {
      // Changed outside the editor (opening a folder, undoing a save): replace as one edit.
      model.pushEditOperations([], [{ range: model.getFullModelRange(), text: value }], () => null);
    }
    if (instance.getModel() !== model) instance.setModel(model);
  }, [path, value, language]);

  useEffect(() => {
    if (!diff || !diffHost.current) return;
    const view = monaco.editor.createDiffEditor(diffHost.current, { automaticLayout: true, readOnly: true, originalEditable: false, renderSideBySide: true, theme: dark ? 'vs-dark' : 'vs' });
    const original = monaco.editor.createModel(diff.original, diff.language);
    const modified = monaco.editor.createModel(diff.modified, diff.language);
    view.setModel({ original, modified });
    return () => {
      view.dispose();
      original.dispose();
      modified.dispose();
    };
  }, [diff, dark]);

  const apply = (code: string) => {
    const instance = editor.current;
    const model = instance?.getModel();
    if (!instance || !model) return;
    instance.pushUndoStop();
    instance.executeEdits('ai-studio', [{ range: model.getFullModelRange(), text: code }]);
    instance.pushUndoStop();
  };

  return (
    <div className="relative w-full h-full min-h-0">
      <div ref={host} className="absolute inset-0" data-testid="code-editor" />
      {diff ? (
        <div className="absolute inset-0 z-10 flex flex-col bg-[var(--ae-bg,#111)]" role="dialog" aria-label={t('Compare changes')}>
          <div className="flex items-center gap-2 px-3 py-2 text-sm border-b border-ae-border">
            <span className="flex-1 truncate">
              {diff.kind === 'save' ? t('Changes to save in {file} (left: on disk, right: new)', { file: diff.path }) : t('Proposed change for {file} (left: now, right: proposed)', { file: diff.path })}
            </span>
            <button className="ae-btn primary !h-7" onClick={() => onDiffConfirm(diff, apply)}>
              {diff.kind === 'save' ? t('Save') : t('Apply')}
            </button>
            <button className="ae-btn subtle !h-7" onClick={onDiffCancel}>
              {t('Cancel')}
            </button>
          </div>
          <div ref={diffHost} className="flex-1 min-h-0" data-testid="code-diff" />
        </div>
      ) : null}
    </div>
  );
}
