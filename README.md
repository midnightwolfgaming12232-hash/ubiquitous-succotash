# Ozzie OS

A static, frontend-only recreation of the Ozzie OS login and cyberdeck desktop preview.

## Run locally

Open `index.html` in a browser, or start a local static server from this directory:

```sh
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Publish with GitHub Pages

The workflow in `.github/workflows/pages.yml` publishes the repository root to GitHub Pages when changes are pushed to `main`. Enable GitHub Pages for the repository with **GitHub Actions** as the build and deployment source if it is not already enabled.

Live site: https://midnightwolfgaming12232-hash.github.io/ubiquitous-succotash/

The sign-in and registration forms do not authenticate, store, or send account details. The File Manager can open files you explicitly select, and previews supported images and text locally in your browser; files are not uploaded or saved by the site. Other desktop apps are illustrative previews.

The desktop reports the browser's online/offline state and, when supported, the browser-reported connection type. Browsers do not let a GitHub Pages site scan for Wi-Fi networks, connect to them, or guarantee that an online connection can reach the internet. Full Wi-Fi controls and unrestricted filesystem access require a native app.
