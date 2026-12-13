import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { EditorView, type Extension } from '@uiw/react-codemirror'

/**
 * Pure monochrome OKX terminal theme + high-contrast SQL syntax highlighting
 * for CodeMirror editors. Every ink/gutter pair clears WCAG AA 4.5:1.
 */
export function okxCodeMirrorTheme(dark: boolean): Extension {
  const editorTheme = EditorView.theme(
    {
      '&': {
        height: '100%',
        backgroundColor: dark ? '#08080a' : '#ffffff',
        color: dark ? '#f5f5f7' : '#0a0a0a',
        fontFamily: 'var(--font-mono)',
        fontSize: '13px',
      },
      '.cm-scroller': {
        minHeight: '100%',
        backgroundColor: dark ? '#08080a' : '#ffffff',
      },
      '.cm-content': {
        caretColor: dark ? '#ffffff' : '#0a0a0a',
        padding: '10px 0',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: dark ? '#ffffff' : '#0a0a0a',
        borderLeftWidth: '1.5px',
      },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: dark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(10, 10, 10, 0.12)',
      },
      '.cm-activeLine': {
        backgroundColor: dark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(10, 10, 10, 0.03)',
      },
      '.cm-gutters': {
        backgroundColor: dark ? '#0d0d0f' : '#f6f6f7',
        color: dark ? '#90909a' : '#5b5b64',
        borderRight: `1px solid ${dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(10, 10, 10, 0.08)'}`,
        paddingRight: '6px',
      },
      '.cm-activeLineGutter': {
        backgroundColor: dark ? '#18181c' : '#e8e8ec',
        color: dark ? '#f5f5f7' : '#0a0a0a',
      },
      '.cm-matchingBracket, .cm-nonmatchingBracket': {
        backgroundColor: dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(10, 10, 10, 0.12)',
        outline: `1px solid ${dark ? 'rgba(255, 255, 255, 0.38)' : 'rgba(10, 10, 10, 0.35)'}`,
      },
      '.cm-tooltip': {
        backgroundColor: dark ? '#161619' : '#ffffff',
        border: `1px solid ${dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(10, 10, 10, 0.14)'}`,
        borderRadius: '6px',
      },
      '.cm-panels': {
        backgroundColor: dark ? '#0d0d0f' : '#f6f6f7',
        color: dark ? '#c2c2ca' : '#3a3a40',
      },
    },
    { dark },
  )

  const highlight = HighlightStyle.define(
    dark
      ? [
          { tag: [tags.keyword, tags.controlKeyword, tags.operatorKeyword], color: '#78b7ff', fontWeight: '600' },
          { tag: [tags.function(tags.variableName), tags.standard(tags.name)], color: '#d4a6ff' },
          { tag: [tags.string, tags.special(tags.string)], color: '#2ed8a3' },
          { tag: [tags.number, tags.integer, tags.float, tags.bool], color: '#f5bc4e' },
          { tag: [tags.operator, tags.punctuation], color: '#a8a8b3' },
          { tag: [tags.comment, tags.lineComment, tags.blockComment], color: '#8e8e98', fontStyle: 'italic' },
          { tag: [tags.variableName, tags.propertyName], color: '#f5f5f7' },
          { tag: [tags.typeName, tags.className], color: '#ff8a96' },
        ]
      : [
          { tag: [tags.keyword, tags.controlKeyword, tags.operatorKeyword], color: '#1455b0', fontWeight: '600' },
          { tag: [tags.function(tags.variableName), tags.standard(tags.name)], color: '#6d3fd4' },
          { tag: [tags.string, tags.special(tags.string)], color: '#00704c' },
          { tag: [tags.number, tags.integer, tags.float, tags.bool], color: '#9a5800' },
          { tag: [tags.operator, tags.punctuation], color: '#5b5b64' },
          { tag: [tags.comment, tags.lineComment, tags.blockComment], color: '#606069', fontStyle: 'italic' },
          { tag: [tags.variableName, tags.propertyName], color: '#0a0a0a' },
          { tag: [tags.typeName, tags.className], color: '#bf2130' },
        ],
  )

  return [editorTheme, syntaxHighlighting(highlight)]
}
