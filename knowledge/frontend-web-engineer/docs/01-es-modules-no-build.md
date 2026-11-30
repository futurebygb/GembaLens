# Native ES modules, no build step

Source: [MDN, JavaScript modules](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules)

- "JavaScript code can be evaluated in two ways: as a script (also called "classic script" or "traditional script") or as a module." Modules "are automatically in strict mode, and you can only use import and export statements in modules."
- Load with `<script type="module" src="…">`. Relative imports look like `import { $ } from "./external-script.js";`.
- "The file extension doesn't matter on the web—JavaScript is identified by the Content-Type header, and modules are identified by the type="module" attribute … you need to make sure that your server is serving them with a Content-Type header that contains a JavaScript MIME type such as text/javascript. If you don't, you'll get a strict MIME type checking error".
- "The imported values are read-only views of the features that were exported."
- Dynamic loading: "The import() operator can be called with the path to the module as a parameter. It returns a Promise, which fulfills with a module namespace object".

## GL rules
- `public/` is served as-is by Netlify (D1). There is no bundler and no transpiler, and every import path is relative or root-absolute (`/js/…`).
- **Exception: the CV worker is a classic script** (`new Worker('/js/worker/cv-worker.js')` without `type: 'module'`), because it loads OpenCV with `importScripts`, which MDN says is not available in module workers.
- Lazy-load heavy screens with `import()` (e.g. the Kaizen Report charts) to keep first paint fast.
- `examples/view-transform.js` is a plain ES module imported both by the Node test and (unchanged) by the browser.
