# Ozzie OS

A browser-local recreation of Ozzie OS with operator accounts, desktop apps, a terminal, file previews, settings, and an arcade game.

## Run locally

Open `index.html` in a browser, or start a local static server from this directory:

```sh
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Publish with GitHub Pages

The workflow in `.github/workflows/pages.yml` publishes the repository root to GitHub Pages when changes are pushed to `main`. Enable GitHub Pages for the repository with **GitHub Actions** as the build and deployment source if it is not already enabled.

Live site: https://midnightwolfgaming12232-hash.github.io/ubiquitous-succotash/

Operator profiles are stored locally in your browser; passwords are salted and hashed before storage. The File Manager opens only files you explicitly select. Browser-supported network, display, memory, battery, and storage information is shown by System Status. GitHub Pages cannot scan or control Wi-Fi hardware or expose unrestricted filesystem access.
