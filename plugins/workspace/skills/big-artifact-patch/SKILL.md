---
name: "big-artifact-patch"
description: "Use when editing a very large (multi-MB) single-file HTML page or artifact: anchor-checked patches, fast script syntax check, short smoke test, versioned backups, standalone rebuild, publish."
---

# Big single-file artifact patching

Never Read or Edit the whole file. Find code with Grep (`-o`, a short regex) or Python `s.find()` and print about 200 characters of context. Skip anything that looks like a base64 blob.

## 1. Version first
- Copy the live file to `page_vNNN.html` before every patch. Patch a working copy (`workNNN.html`) and promote it only after checks pass.
- Keep only the last few versions; multi-MB copies add up.

## 2. Patch with exact anchors
- Write a small Python patch script with `rep(old, new, n=1)` that asserts `s.count(old) == n` before replacing. If any anchor fails, abort the whole patch.
- Anchor on short, unique code lines, never on data blobs. To replace embedded data, swap the whole `const NAME="...";` line or the block between markers.
- Print the new file size. A surprising size change usually means a wrong anchor.
- For one to five small changes to a page already published this session, send them as `edits` on the Artifact publish instead.

## 3. Fast syntax check (seconds)
- Pull every inline `<script>` without `src`: `re.finditer(r'<script>(.*?)</script>', s, re.S)`.
- Wrap each in `(function(){ ... })` and join them into one file, then run `node --check` on it. Fix any error before rendering anything.

## 4. Smoke test (keep it under about 60 s)
- Run it only when behaviour changed in a way the syntax check can't catch, and tell the user it is quick.
- Playwright with Chrome `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`, viewport 900×600. Route CDN scripts (three.js and the like) to local copies.
- Wrap the page in `<!doctype html><meta charset=utf8><style>[hidden]{display:none!important}</style>` for file:// tests.
- Collect `pageerror` and console errors, check one or two values with `page.evaluate`, and take at most one screenshot.
- Use `timeout 100 node test.js`. SwiftShader is slow: use it for correctness only, never for frame-rate numbers.
- If the user interrupts, stop immediately. Don't rerun long tests.

## 5. Promote, rebuild the standalone copy, publish
- Copy the working file to the live path and to a numbered backup.
- Rebuild the standalone copy: doctype, charset and viewport meta, and a minimal reset style including `[hidden]{display:none!important}`, followed by the page content and `</body></html>`.
- Publish to the same artifact file path, send the standalone copy with SendUserFile, and say in one line what changed and which version it is.