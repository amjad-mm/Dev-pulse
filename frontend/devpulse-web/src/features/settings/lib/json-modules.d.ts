/**
 * JSON imports are bundled by Vite. The project does not enable
 * `resolveJsonModule` globally, so this scoped declaration keeps the
 * bot/achievement manifests strongly typed at their call sites.
 */
declare module '*.json' {
  const value: unknown;
  export default value;
}
