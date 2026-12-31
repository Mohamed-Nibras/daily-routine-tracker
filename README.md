# My Routine
Offline daily routine tracker (PWA). No account; data stays on your device.

## Install on Android
1. Create a GitHub repository and upload every file in this folder to its root.
2. Settings → Pages → Deploy from a branch → `main`, `/ (root)`.
3. Open the Pages link in Chrome on your phone.
4. Menu ⋮ → Add to Home screen → Install.
5. Open it once online, then test in aeroplane mode.

## Run on a computer
`python -m http.server 8000`, then open http://localhost:8000. Opening index.html directly will not enable offline or install.

## Notes
- Tap an active status again to set it back to pending.
- Clearing Chrome's site data deletes your routines.
- After editing code, change `my-routine-v1` in sw.js, then close and reopen the app twice.
