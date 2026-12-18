import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import CodeMirror, {
  EditorView,
  type BasicSetupOptions,
  type Extension,
} from '@uiw/react-codemirror';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  LanguageSupport,
  StreamLanguage,
  type StringStream,
} from '@codemirror/language';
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

interface ClikeStreamState {
  inBlockComment: boolean;
}

interface ClikeLanguageOptions {
  name: string;
  keywords: readonly string[];
  types: readonly string[];
  literals: readonly string[];
}

/**
 * Lightweight inline stream tokenizer for Go and C#. The project does not
 * install dedicated CodeMirror packages for these languages, so this keeps
 * keyword, type, string, number, and comment highlighting without new deps.
 */
function createClikeLanguage(options: ClikeLanguageOptions): LanguageSupport {
  const keywords = new Set(options.keywords);
  const types = new Set(options.types);
  const literals = new Set(options.literals);

  const streamLanguage = StreamLanguage.define<ClikeStreamState>({
    name: options.name,
    startState: () => ({ inBlockComment: false }),
    languageData: {
      commentTokens: { line: '//', block: { open: '/*', close: '*/' } },
    },
    token(stream: StringStream, state: ClikeStreamState): string | null {
      if (state.inBlockComment) {
        if (stream.skipTo('*')) {
          stream.next();
          if (stream.peek() === '/') {
            stream.next();
            state.inBlockComment = false;
          }
        } else {
          stream.skipToEnd();
        }
        return 'comment';
      }
      if (stream.eatSpace()) return null;
      if (stream.match('//')) {
        stream.skipToEnd();
        return 'comment';
      }
      if (stream.match('/*')) {
        state.inBlockComment = true;
        return 'comment';
      }
      if (stream.match(/^"(?:[^"\\]|\\.)*"/)) return 'string';
      if (stream.match(/^'(?:[^'\\]|\\.)*'/)) return 'string';
      if (stream.match(/^\d+(?:\.\d+)?/)) return 'number';
      if (stream.match(/^[A-Za-z_][A-Za-z0-9_]*/)) {
        const word = stream.current();
        if (keywords.has(word)) return 'keyword';
        if (types.has(word)) return 'typeName';
        if (literals.has(word)) return 'bool';
        return 'variableName';
      }
      stream.next();
      return null;
    },
  });

  return new LanguageSupport(streamLanguage);
}

const GO_LANGUAGE = createClikeLanguage({
  name: 'go',
  keywords: [
    'break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else',
    'fallthrough', 'for', 'func', 'go', 'goto', 'if', 'import', 'interface',
    'map', 'package', 'range', 'return', 'select', 'struct', 'switch', 'type',
    'var',
  ],
  types: [
    'bool', 'byte', 'complex64', 'complex128', 'error', 'float32', 'float64',
    'int', 'int8', 'int16', 'int32', 'int64', 'rune', 'string', 'uint',
    'uint8', 'uint16', 'uint32', 'uint64', 'uintptr',
  ],
  literals: ['true', 'false', 'nil'],
});

const CSHARP_LANGUAGE = createClikeLanguage({
  name: 'csharp',
  keywords: [
    'abstract', 'as', 'async', 'await', 'base', 'break', 'case', 'catch',
    'checked', 'class', 'const', 'continue', 'default', 'delegate', 'do',
    'else', 'enum', 'event', 'explicit', 'extern', 'finally', 'fixed', 'for',
    'foreach', 'get', 'goto', 'if', 'implicit', 'in', 'init', 'interface',
    'internal', 'is', 'lock', 'namespace', 'new', 'operator', 'out', 'override',
    'params', 'private', 'protected', 'public', 'readonly', 'record', 'ref',
    'return', 'sealed', 'set', 'sizeof', 'stackalloc', 'static', 'struct',
    'switch', 'this', 'throw', 'try', 'typeof', 'unchecked', 'unsafe', 'using',
    'value', 'var', 'virtual', 'volatile', 'while', 'yield',
  ],
  types: [
    'bool', 'byte', 'char', 'decimal', 'double', 'dynamic', 'float', 'int',
    'long', 'object', 'sbyte', 'short', 'string', 'uint', 'ulong', 'ushort',
    'void',
  ],
  literals: ['true', 'false', 'null'],
});

async function loadLanguageExtension(language: CodingLanguageId): Promise<Extension> {
  switch (language) {
    case 'javascript': {
      const module = await import('@codemirror/lang-javascript');
      return module.javascript();
    }
    case 'python': {
      const module = await import('@codemirror/lang-python');
      return module.python();
    }
    case 'java': {
      const module = await import('@codemirror/lang-java');
      return module.java();
    }
    case 'go':
      return GO_LANGUAGE;
    case 'csharp':
      return CSHARP_LANGUAGE;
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
