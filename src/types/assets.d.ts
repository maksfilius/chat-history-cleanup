/** SVG files are bundled as their markup (esbuild `text` loader). */
declare module '*.svg' {
  const markup: string;
  export default markup;
}
