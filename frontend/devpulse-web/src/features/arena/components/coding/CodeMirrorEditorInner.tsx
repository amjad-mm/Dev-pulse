import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import CodeMirror, {
  EditorView,
  type BasicSetupOptions,
  type Extension,
} from '@uiw/react-codemirror';
import { oneDark } from '@codemirror/theme-one-dark';
import type { CodingLanguageId } from '../../lib/coding/languages';

export interface CodeMirrorEditorInnerProps {
  value: string;
  language: CodingLanguageId;
  onChange: (value: string) => void;
  onRunShortcut?: () => void;
  onSubmitShortcut?: () => void;
  readOnly?: boolean;
  ariaLabel?: string;
  theme?: 'dark' | 'light';
}

const BASIC_SETUP: BasicSetupOptions = {
  lineNumbers: true,
  highlightActiveLineGutter: true,
  highlightActiveLine: true,
  foldGutter: false,
  dropCursor: false,
  allowMultipleSelections: false,
  indentOnInput: true,
  bracketMatching: true,
  closeBrackets: true,
  autocompletion: false,
  rectangularSelection: false,
  crosshairCursor: false,
  highlightSelectionMatches: false,
  searchKeymap: false,
  foldKeymap: false,
  completionKeymap: false,
  lintKeymap: false,
};

async function loadLanguageExtension(language: CodingLanguageId): Promise<Extension> {
  switch (language) {
    case 'javascript':
    case 'typescript': {
      const module = await import('@codemirror/lang-javascript');
      return language === 'typescript'
        ? module.javascript({ typescript: true })
        : module.javascript();
    }
    case 'python': {
      const module = await import('@codemirror/lang-python');
      return module.python();
    }
    case 'java': {
      const module = await import('@codemirror/lang-java');
      return module.java();
    }
    case 'cpp': {
      const module = await import('@codemirror/lang-cpp');
      return module.cpp();
    }
  }
}

const CodeMirrorEditorInner: React.FC<CodeMirrorEditorInnerProps> = ({
  value,
  language,
  onChange,
  onRunShortcut,
  onSubmitShortcut,
  readOnly = false,
  ariaLabel,
  theme = 'dark',
}) => {
  const [languageExtension, setLanguageExtension] = useState<Extension | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    let cancelled = false;
    setLanguageExtension(null);

    void loadLanguageExtension(language)
      .then((extension) => {
        if (!cancelled) setLanguageExtension(extension);
      })
      .catch(() => {
        if (!cancelled) setLanguageExtension([]);
      });

    return () => {
      cancelled = true;
    };
  }, [language]);

  const effectiveAriaLabel = ariaLabel ?? `Code editor (${language})`;

  const extensions = useMemo<Extension[]>(() => {
    const next: Extension[] = [
      EditorView.contentAttributes.of({
        'aria-label': effectiveAriaLabel,
        spellcheck: 'false',
        autocapitalize: 'off',
        autocorrect: 'off',
      }),
    ];
    if (languageExtension) next.push(languageExtension);
    return next;
  }, [effectiveAriaLabel, languageExtension]);

  const handleChange = useCallback((nextValue: string) => {
    onChangeRef.current(nextValue);
  }, []);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (!(event.ctrlKey || event.metaKey) || event.key !== 'Enter') return;
      event.preventDefault();
      event.stopPropagation();
      if (event.shiftKey) {
        onSubmitShortcut?.();
      } else {
        onRunShortcut?.();
      }
    },
    [onRunShortcut, onSubmitShortcut],
  );

  return (
    <div
      className="coding-codemirror-inner h-full w-full min-w-0"
      data-coding-language={language}
      onKeyDownCapture={handleKeyDown}
    >
      <CodeMirror
        value={value}
        height="100%"
        theme={theme === 'dark' ? oneDark : 'light'}
        extensions={extensions}
        onChange={handleChange}
        editable={!readOnly}
        readOnly={readOnly}
        basicSetup={BASIC_SETUP}
        className="h-full w-full text-left"
      />
    </div>
  );
};

export default CodeMirrorEditorInner;
