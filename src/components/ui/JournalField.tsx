'use client';

import { useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react';
import { Schema, Slice, type Node as DocumentNode } from 'prosemirror-model';
import { EditorState } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { journalInputEvents } from './journal-ime';
import { baseKeymap, splitBlock } from 'prosemirror-commands';
import { keymap } from 'prosemirror-keymap';
import { history, redo, undo } from 'prosemirror-history';
import 'prosemirror-view/style/prosemirror.css';

const schema = new Schema({
  nodes: {
    doc: { content: 'paragraph+' },
    paragraph: { content: 'text*', group: 'block', parseDOM: [{ tag: 'p' }, { tag: 'div' }], toDOM: () => ['p', 0] },
    text: { group: 'inline' },
  },
});
const plugins = [
  history(),
  keymap({ 'Mod-z': undo, 'Mod-Shift-z': redo, 'Mod-y': redo, 'Shift-Enter': splitBlock, ...baseKeymap }),
];

function fromText(value: string) {
  return schema.node('doc', null, value.split(/\r\n|[\r\n]/).map(line =>
    schema.node('paragraph', null, line ? schema.text(line) : undefined)));
}

function toText(doc: DocumentNode) {
  return doc.textBetween(0, doc.content.size, '\n');
}

export type JournalFieldHandle = { insertText: (text: string) => void };
type Props = {
  'aria-label': string;
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  controlsRef?: Ref<JournalFieldHandle>;
};

export function JournalField({ value, onChange, readOnly = false, autoFocus, placeholder, controlsRef, 'aria-label': label }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const initial = useRef({ value, autoFocus });
  const notify = useRef(onChange);
  const lastText = useRef(value);
  useLayoutEffect(() => { notify.current = onChange; }, [onChange]);

  useLayoutEffect(() => {
    const view = new EditorView(host.current!, {
      state: EditorState.create({ schema, doc: fromText(initial.current.value), plugins }),
      handleDOMEvents: journalInputEvents(),
      clipboardTextSerializer: slice => slice.content.textBetween(0, slice.content.size, '\n'),
      // The paragraph breaks on screen must round-trip as the same plain text in drafts and backups.
      handlePaste(view, event) {
        if (!event.clipboardData?.types.includes('text/plain')) return false;
        const doc = fromText(event.clipboardData.getData('text/plain'));
        view.dispatch(view.state.tr.replaceSelection(Slice.maxOpen(doc.content)).scrollIntoView());
        return true;
      },
      dispatchTransaction(tr) {
        const next = view.state.apply(tr);
        view.updateState(next);
        if (tr.docChanged) {
          lastText.current = toText(next.doc);
          notify.current(lastText.current);
        }
      },
    });
    editor.current = view;
    if (initial.current.autoFocus) view.focus();
    return () => { editor.current = null; view.destroy(); };
  }, []);

  useLayoutEffect(() => {
    editor.current?.setProps({
      editable: () => !readOnly,
      attributes: {
        class: 'journal-input journal-paragraphs', role: 'textbox', 'aria-label': label,
        'aria-multiline': 'true', 'aria-readonly': String(readOnly), 'aria-placeholder': placeholder ?? '',
      },
    });
  }, [readOnly, label, placeholder]);

  useLayoutEffect(() => {
    const view = editor.current;
    // Only rebuild for an external value, such as a restored draft. Keep the native IME selection while typing.
    if (view && lastText.current !== value) {
      lastText.current = value;
      view.updateState(EditorState.create({ schema, doc: fromText(value), plugins }));
    }
  }, [value]);

  useImperativeHandle(controlsRef, () => ({
    insertText(text) {
      const view = editor.current;
      if (!view?.editable) return;
      view.focus();
      view.dispatch(view.state.tr.insertText(text).scrollIntoView());
    },
  }), []);

  return <div className="journal-input-wrap">
    <div ref={host} className="journal-input-host" />
    {!value && placeholder && <span className="journal-input-prompt" aria-hidden="true">{placeholder}</span>}
  </div>;
}
