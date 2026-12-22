import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { EditorState, Compartment, StateEffect, StateField } from '@codemirror/state';
import {
  EditorView,
  Decoration,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter
} from '@codemirror/view';
import { defaultKeymap, indentWithTab } from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';
import { indentUnit, bracketMatching, foldGutter, indentOnInput } from '@codemirror/language';
import { autocompletion, closeBrackets } from '@codemirror/autocomplete';
import { search, searchKeymap, openSearchPanel } from '@codemirror/search';
import { vim } from '@replit/codemirror-vim';
import { yCollab, yUndoManagerKeymap } from 'y-codemirror.next';
import * as Y from 'yjs';
import { getCodeMirrorTheme, getFontCss } from '../themes';

const setAnnotationsEffect = StateEffect.define();

const annotationsField = StateField.define({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setAnnotationsEffect)) {
        const items = effect.value || [];
        const docLen = tr.state.doc.length;
        const marks = [];
        for (const item of items) {
          const from = Math.max(0, Math.min(item.from, docLen));
          const to = Math.max(from, Math.min(item.to, docLen));
          if (from < to) {
            const cls =
              item.kind === 'question'
                ? item.active
                  ? 'cm-code-question-active'
                  : 'cm-code-question'
                : item.active
                  ? 'cm-code-annotation-active'
                  : 'cm-code-annotation';
            marks.push(
              Decoration.mark({
                class: cls
              }).range(from, to)
            );
          }
        }
        marks.sort((a, b) => a.from - b.from || a.to - b.to);
        return Decoration.set(marks, true);
      }
    }
    return decorations.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f)
});

const CollabEditor = forwardRef(function CollabEditor(
  {
    yText,
    awareness,
    theme = 'dark-modern',
    fontFamily = 'JetBrains Mono',
    fontSize = 14,
    tabSize = 4,
    vimMode = false,
    readOnly = false,
    isCpp = true,
    annotations = [],
    questions = [],
    showAnnotations = true,
    onSelectionChange,
    onRunShortcut
  },
  ref
) {
  const containerRef = useRef(null);
  const viewRef = useRef(null);
  const onRunRef = useRef(onRunShortcut);
  const onSelRef = useRef(onSelectionChange);
  onRunRef.current = onRunShortcut;
  onSelRef.current = onSelectionChange;

  const compartments = useRef({
    theme: new Compartment(),
    font: new Compartment(),
    tab: new Compartment(),
    readOnly: new Compartment(),
    vim: new Compartment(),
    lang: new Compartment()
  }).current;

  useImperativeHandle(ref, () => ({
    openSearch: () => {
      if (viewRef.current) {
        openSearchPanel(viewRef.current);
      }
    },
    focusRange: (from, to) => {
      const view = viewRef.current;
      if (!view) return;
      const len = view.state.doc.length;
      const safeFrom = Math.max(0, Math.min(from, len));
      const safeTo = Math.max(safeFrom, Math.min(to, len));
      view.dispatch({
        selection: { anchor: safeFrom, head: safeTo },
        effects: EditorView.scrollIntoView(safeFrom, { y: 'center' })
      });
      view.focus();
    },
    getSelection: () => {
      const view = viewRef.current;
      if (!view) return { from: 0, to: 0, text: '' };
      const sel = view.state.selection.main;
      return {
        from: sel.from,
        to: sel.to,
        text: view.state.sliceDoc(sel.from, sel.to)
      };
    }
  }));

  useEffect(() => {
    if (!containerRef.current || !yText) return;

    const undoManager = new Y.UndoManager(yText);

    const customKeymap = keymap.of([
      {
        key: 'Mod-Enter',
        run: () => {
          if (onRunRef.current) {
            onRunRef.current();
            return true;
          }
          return false;
        }
      },
      {
        key: 'Mod-x',
        run: (view) => {
          if (view.state.readOnly) return false;
          const sel = view.state.selection.main;
          let from = sel.from;
          let to = sel.to;
          if (from === to) {
            const line = view.state.doc.lineAt(from);
            from = line.from;
            to = Math.min(view.state.doc.length, line.to + 1);
          }
          const cutText = view.state.sliceDoc(from, to);
          if (!cutText) return false;
          if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(cutText).catch(() => {});
          }
          view.dispatch({
            changes: { from, to, insert: '' },
            selection: { anchor: from }
          });
          return true;
        }
      }
    ]);

    const selectionListener = EditorView.updateListener.of((update) => {
      if (update.selectionSet && onSelRef.current) {
        const sel = update.state.selection.main;
        const text = sel.from < sel.to ? update.state.sliceDoc(sel.from, sel.to) : '';
        onSelRef.current({ from: sel.from, to: sel.to, text });
      }
    });

    const fontExt = EditorView.theme({
      '&': { fontSize: `${fontSize}px` },
      '.cm-content, .cm-gutter': { fontFamily: getFontCss(fontFamily) }
    });

    const state = EditorState.create({
      doc: yText.toString(),
      extensions: [
        compartments.vim.of(vimMode ? vim() : []),
        customKeymap,
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        foldGutter(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        autocompletion(),
        search({ top: true }),
        annotationsField,
        selectionListener,
        compartments.lang.of(isCpp ? cpp() : []),
        compartments.tab.of([EditorState.tabSize.of(tabSize), indentUnit.of(' '.repeat(tabSize))]),
        compartments.theme.of(getCodeMirrorTheme(theme)),
        compartments.font.of(fontExt),
        compartments.readOnly.of(EditorState.readOnly.of(readOnly)),
        keymap.of([...yUndoManagerKeymap, ...searchKeymap, ...defaultKeymap, indentWithTab]),
        yCollab(yText, awareness, { undoManager })
      ]
    });

    const view = new EditorView({
      state,
      parent: containerRef.current
    });
    viewRef.current = view;

    return () => {
      undoManager.destroy();
      view.destroy();
      viewRef.current = null;
    };
  }, [yText, awareness]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: compartments.theme.reconfigure(getCodeMirrorTheme(theme))
    });
  }, [theme]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: compartments.font.reconfigure(
        EditorView.theme({
          '&': { fontSize: `${fontSize}px` },
          '.cm-content, .cm-gutter': { fontFamily: getFontCss(fontFamily) }
        })
      )
    });
  }, [fontFamily, fontSize]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: compartments.tab.reconfigure([
        EditorState.tabSize.of(tabSize),
        indentUnit.of(' '.repeat(tabSize))
      ])
    });
  }, [tabSize]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: compartments.readOnly.reconfigure(EditorState.readOnly.of(readOnly))
    });
  }, [readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: compartments.vim.reconfigure(vimMode ? vim() : [])
    });
  }, [vimMode]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const annItems = showAnnotations
      ? annotations.map((a) => ({ ...a, kind: 'annotation' }))
      : [];
    const qItems = questions.map((q) => ({ ...q, kind: 'question' }));
    view.dispatch({
      effects: setAnnotationsEffect.of([...annItems, ...qItems])
    });
  }, [annotations, questions, showAnnotations]);

  return <div ref={containerRef} className="h-full w-full overflow-hidden" />;
});

export default CollabEditor;
