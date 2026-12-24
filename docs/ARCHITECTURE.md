# Theme architecture

## Runtime

```text
index.html (pre-rendered landing page)
  -> site-config.js       product identity, links, asset paths, theme palette
  -> ui-text.js           interface wording
  -> landing-content.js   landing data
  -> docs-content.js      wiki catalog, metadata and bodyFile references
  -> docs-bodies.js       generated article HTML bundle
  -> config-files.js      generated offline copy of raw plugin defaults
  -> renderer.js / docs.js / search.js / app.js
  -> core/preview-gallery.js   decoded-image gallery and lifecycle
```

Landing, identity and interface-data changes do not require editing entrypoint HTML or renderer code. Article prose is edited in its dedicated HTML source.

Wiki metadata is maintained in `docs-content.js`, while each article body lives in `assets/content/docs/<article-id>.html`. `tools/build-docs-bundle.mjs` assembles those sources into `assets/js/generated/docs-bodies.js`; both the routed wiki and `reference.html` load the catalog and bundle before reading the same data. Article tools link to the full HTML reference. Stable anchors remain in the page sources.

## Static routes

The sitemap builder invokes `tools/public-pages.mjs` to generate the public HTML from the same data and renderer. Commit the generated directory indexes when publishing from the repository root. Packaging copies only those exact indexes into the artifact, leaving internal Markdown out of Pages. Keep the root shell and SVG symbols in `index.html`. The builder replaces the contents of `app-root` on the homepage and reference.

A generated document carries its initial route in `body[data-route]`. On HTTP the application converts wiki links, search results and old hash bookmarks to directory URLs, preserving section fragments. Releases use one canonical directory with hash selectors for individual versions. On disk, open the root index to use the original hash router. Feature links there open related local documentation.

## Code highlighting

Both HTML entry points load the vendored Highlight.js 11.11.1 core, its matching properties grammar and `core/syntax-highlight.js` from local assets. The BSD-3-Clause license ships beside the vendor files. No CDN, package installation or external network request is needed for highlighting.

`docs.js` highlights the final article DOM after configuration mounts and layout changes; `reference-renderer.js` uses the same renderer after inserting all offline reference blocks. The adapter reads each block's raw `textContent`, highlights only an explicitly supported `language-*` label and preserves the text used by Copy. Plain text and unknown languages remain readable without autodetection. Already processed nodes are skipped; route changes insert fresh nodes and highlight them again.

`syntax-highlight.css` maps token classes to the existing `--code-*` variables, which follow the selected light/dark theme. It does not add padding, backgrounds or overflow rules to the code-box layout.

## Plugin configuration flow

```text
CoreChatX-plugin (private)
  -> GitHub Actions checkout
  -> tools/config-sync-map.mjs allow-list
  -> synced-configs/**          original YAML/properties bytes
  -> build-config-bundle.mjs
  -> assets/js/generated/config-files.js
  -> configFile metadata in docs-content.js
  -> configuration mounts in the article HTML sources
```

The raw file remains the source of truth. `docs-content.js` declares the article metadata and `configFile` contract; the article HTML source places the configuration mount and provides the surrounding explanation.

The JavaScript bundle is generated solely for offline `file://` compatibility. On a hosted site it could be replaced by HTTP `fetch()`, but the committed bundle lets one package satisfy both hosted and double-click usage.

The documentation bundle follows the same offline constraint:

```text
assets/content/docs/<article-id>.html
  -> tools/build-docs-bundle.mjs .
  -> assets/js/generated/docs-bodies.js
  -> COREX_DOCS articles + bodyHtml (catalog loaded first)
  -> docs.js / reference-renderer.js
```

Run `node tools/build-docs-bundle.mjs . --check` to validate freshness without writing. Normal home, identity and UI changes do not require this command; editing an article HTML source does.

## Reuse for another CoreX plugin

1. Replace product identity and palette in `site-config.js`.
2. Replace landing content in `landing-content.js`.
3. Replace catalog metadata in `docs-content.js` and article bodies in `assets/content/docs/`; rebuild the docs bundle.
4. Replace logo/images under `assets/` and point to them from JS.
5. Update `config-sync-map.mjs` with that plugin repository's public default files.
6. Configure the two GitHub secrets described in `GITHUB_SYNC.md` when cross-repository automation is needed.

## Preview gallery lifecycle

`app.js` reads the asset key selected by `COREX_LANDING.hero.preview.assetKey` and mounts `COREX_GALLERY` once. The controller normalizes/de-duplicates sources, decodes images and filters failures before mounting the visible slides. The normal app router calls `setActive(false)` on entry to the wiki. The controller also pauses when offscreen, on tab visibility changes, focus/hover and reduced-motion preference. `destroy()` removes timers, event listeners, observers and generated DOM; remounting on the same canvas disposes the previous instance.

Zero/one-image modes never start a rotation timer. Multi-image navigation reuses the existing image elements and leaves an opaque outgoing image underneath the incoming fade. The CSS for the gallery never writes `transform` on `.preview-shell`; the original hover and 32:9 styles remain independent. See `GALLERY.md`.

## Release data pipeline

`core/modrinth-releases.js` reads public Modrinth versions only when Releases opens. It groups listed JAR builds by version number and loader. Each button uses the project slug and the platform version ID. The site never fetches the JAR. The Markdown renderer escapes untrusted notes. The project-specific cache and the offline snapshot store public metadata without binary URLs. A failed or empty refresh keeps the last good catalog. The daily workflow runs `tools/build-releases.mjs` to refresh the bundled copy.
