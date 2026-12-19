# Browser build profiles

The current application version comes from the first entry in `web/releases.js`. Change it once for each release. All profiles use the same planner, map data, backups, image store, and base UI.

| Profile | Build | Output |
| --- | --- | --- |
| Server | `node scripts/build.mjs` | `dist/server` and deployment metadata |
| Offline demo | `node scripts/build-demo.mjs` | `dist/demo` |
| Pages trial | `node scripts/build-try.mjs ../comitomo-try https://example.org/trial/menu` | `dist/try` |

The server build uses the site's existing deployment settings. A site can supply a separate ticket definition in `web/deployment.js` and its own icons. Never copy site credentials, data, or deployment metadata to a Pages repository.

The trial build starts with the offline demo. It reads only the public OCR distribution, its licenses, and the fictional PNGs and metadata from a checkout of [comitomo-try](https://github.com/ggxxslash-xjx/comitomo-try). Set the last argument to the public HTTPS menu endpoint for the trial installation. Deploy only the output directory. A separate server handles optional cloud requests and rate limits. Never put credentials in build arguments.

The normal application runs directly from `web/`. In the trial build, the paired `// @standard` and `// @endstandard` comments in `web/app.js` mark blocks omitted from the bundle. Named blocks take their replacements from the trial profile. Keep the browser storage identifiers and service worker scopes stable across upgrades.

Check the two Pages entry points with `?event=C109&lang=ja&import=post` and `?event=C109&lang=ja&import=menu`. The fictional import works without contacting X or a model provider. Verify cancellation, duplicate imports, saved image alignment, and offline reloads before publishing. Use simulated upstream responses to test paid paths.
