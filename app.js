const app = document.querySelector("#app");

const bootLines = [
  "[ OK ] Mounted /boot/firmware",
  "[ OK ] Loaded st7735s fb driver (160x80 @ SPI0)",
  "[ OK ] Started D-pad input daemon (gpio-keys)",
  "[ OK ] Reached target Network (wlan0)",
  "[ OK ] Started Ozzie Shell compositor",
  "[ .. ] Awaiting operator credentials",
];

const apps = [
  { id: "store", name: "Software Center", short: "Store", icon: "▣", color: "#00ff66", info: "Browse a curated collection of tools for your pocket cyberdeck." },
  { id: "browser", name: "CyberWeb Browser", short: "Web", icon: "◎", color: "#00e5ff", info: "A compact browser workspace, designed for a small screen." },
  { id: "games", name: "Arcade Library", short: "Games", icon: "▤", color: "#ff3366", info: "Your handheld arcade library lives here." },
  { id: "ai", name: "Ozzie AI", short: "AI", icon: "✳", color: "#a78bfa", info: "An assistant panel concept for your cyberdeck." },
  { id: "files", name: "File Manager", short: "Files", icon: "▰", color: "#ffb800", info: "A simple workspace for browsing local files." },
  { id: "system", name: "System Status", short: "Status", icon: "⌁", color: "#38bdf8", info: "Monitor device status, display, and connectivity." },
  { id: "settings", name: "Control Center", short: "Settings", icon: "⚙", color: "#94a3b8", info: "Adjust the look and feel of this desktop preview." },
  { id: "terminal", name: "Terminal", short: "Shell", icon: ">_", color: "#4ade80", info: "A terminal window mockup. Commands are not executed." },
];

let mode = "login";
let passwordVisible = false;
let bootCount = 1;
let activeApp = null;
let desktopMode = "tft";
let clockTimer;
let previewUrl = null;
let previewGeneration = 0;
const networkConnection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;

function routeToDesktop() {
  history.pushState({ screen: "desktop" }, "", "#desktop");
  renderDesktop();
}

function routeToLogin() {
  history.pushState({ screen: "login" }, "", "#login");
  renderLogin();
}

function renderLogin() {
  clearInterval(clockTimer);
  app.innerHTML = `
    <div class="login-page grid-bg scanlines">
      <div class="glow-orb" aria-hidden="true"></div>
      <div class="login-layout">
        <section class="intro">
          <p class="eyebrow">Raspberry Pi handheld / interface prototype</p>
          <h1>Ozzie<span class="brand-slash">//</span>OS</h1>
          <p class="intro-copy">A pocket cyberdeck shell built for a 0.96&quot; TFT. Desktop, apps, browser, games and an AI copilot, ready to adapt to your exact board and display.</p>
          <div class="boot-log" aria-label="Boot log">
            <div class="boot-lines">${bootLines.slice(0, bootCount).map((line) => `<p class="${line.includes("..") ? "warn" : "neon"}">${line}</p>`).join("")}</div>
            <span class="cursor" aria-hidden="true"></span>
          </div>
        </section>

        <section class="auth-card" aria-labelledby="auth-heading">
          <span class="corner corner-top" aria-hidden="true"></span>
          <span class="corner corner-bottom" aria-hidden="true"></span>
          <div class="card-heading">
            <span class="lock-mark" aria-hidden="true">${mode === "login" ? "⌑" : "+"}</span>
            <div>
              <h2 id="auth-heading">${mode === "login" ? "Unlock device" : "Create operator"}</h2>
              <p>${mode === "login" ? "Sign in with your username" : "Pick a username and password"}</p>
            </div>
          </div>

          <div class="tabs" role="tablist" aria-label="Account options">
            <button type="button" class="tab ${mode === "login" ? "selected" : ""}" role="tab" aria-selected="${mode === "login"}" data-mode="login"><span aria-hidden="true">⌁</span> Sign in</button>
            <button type="button" class="tab ${mode === "register" ? "selected" : ""}" role="tab" aria-selected="${mode === "register"}" data-mode="register"><span aria-hidden="true">＋</span> Register</button>
          </div>

          <form id="auth-form" onsubmit="return false;">
            <label for="username">Username</label>
            <input id="username" name="username" autocomplete="username" placeholder="pi" required>
            <label for="password">Password</label>
            <div class="password-wrap">
              <input id="password" name="password" type="${passwordVisible ? "text" : "password"}" autocomplete="${mode === "login" ? "current-password" : "new-password"}" placeholder="••••••" required>
              <button type="button" class="reveal-button" aria-label="${passwordVisible ? "Hide password" : "Show password"}">${passwordVisible ? "◉" : "◎"}</button>
            </div>
            <p id="form-message" class="form-message" role="status" hidden></p>
            <button type="submit" class="submit-button">${mode === "login" ? "Unlock" : "Create & unlock"} <span aria-hidden="true">→</span></button>
          </form>

          <p class="privacy-note"><span class="privacy-dot"></span> Static preview — sign-in is not connected. Nothing is sent or saved.</p>
          <button type="button" class="preview-link">Explore the desktop preview <span aria-hidden="true">↗</span></button>
        </section>
      </div>
      <p class="page-foot">OZZIE OS <span>·</span> HANDHELD INTERFACE PROTOTYPE</p>
    </div>`;

  app.querySelectorAll("[data-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      mode = button.dataset.mode;
      renderLogin();
      app.querySelector("#username")?.focus();
    });
  });
  app.querySelector(".reveal-button").addEventListener("click", () => {
    const username = app.querySelector("#username").value;
    const password = app.querySelector("#password").value;
    passwordVisible = !passwordVisible;
    renderLogin();
    app.querySelector("#username").value = username;
    app.querySelector("#password").value = password;
    app.querySelector("#password").focus();
  });
  app.querySelector("#auth-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const message = app.querySelector("#form-message");
    message.textContent = "This static preview has no authentication service. Your details were not sent.";
    message.hidden = false;
  });
  app.querySelector(".preview-link").addEventListener("click", routeToDesktop);

  if (bootCount < bootLines.length) {
    setTimeout(() => {
      if (app.querySelector(".boot-log")) {
        bootCount += 1;
        renderLogin();
      }
    }, 260);
  }
}

function renderDesktop() {
  clearInterval(clockTimer);
  clearFilePreview();
  activeApp = null;
  app.innerHTML = `
    <div class="desktop-shell grid-bg scanlines">
      <header class="topbar">
        <div class="top-brand"><span class="brand-mark">O//</span><strong>Ozzie OS</strong><span class="top-divider"></span><span class="top-location">Pocket workstation</span></div>
        <div class="system-readout"><span id="network-dot" class="online-dot"></span><span id="network-state"></span><span class="readout-divider"></span><span id="network-kind"></span><span class="readout-divider"></span><time id="clock"></time></div>
      </header>
      <main class="desktop-main">
        <div class="desktop-heading"><div><p class="eyebrow">WORKSPACE / 01</p><h1>Welcome back, <span>operator.</span></h1></div><div class="desktop-actions"><button type="button" class="view-toggle ${desktopMode === "tft" ? "active" : ""}" data-view="tft">TFT SIM</button><button type="button" class="view-toggle ${desktopMode === "desktop" ? "active" : ""}" data-view="desktop">DESKTOP</button></div></div>
        <div class="workspace ${desktopMode === "tft" ? "tft-mode" : "icons-mode"}">
          ${desktopMode === "tft" ? renderTft() : `<div class="app-grid">${apps.map((item) => `<button class="app-tile" data-app="${item.id}"><span class="app-glyph" style="--app-color:${item.color}">${item.icon}</span><span class="app-name">${item.short}</span></button>`).join("")}</div>`}
          <aside class="workspace-status"><span>DISPLAY</span><b>${desktopMode === "tft" ? "160 × 80 / TFT" : "DESKTOP / 01"}</b><span>PROFILE</span><b>OPERATOR</b><span>BUILD</span><b>PREVIEW</b></aside>
        </div>
      </main>
      <footer class="taskbar">
        <button type="button" class="start-button" aria-label="Return to login"><span>O//</span> MENU</button>
        <div class="task-apps">${apps.slice(0, 5).map((item) => `<button type="button" class="task-icon" data-app="${item.id}" aria-label="Open ${item.name}" title="${item.name}" style="--app-color:${item.color}">${item.icon}</button>`).join("")}</div>
        <div class="task-note"><span class="online-dot"></span> PREVIEW MODE</div>
      </footer>
      <div id="app-window" class="app-window" hidden></div>
      <button type="button" class="back-login">← Back to sign in</button>
    </div>`;

  app.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click", () => {
    desktopMode = button.dataset.view;
    renderDesktop();
  }));
  app.querySelectorAll("[data-app]").forEach((button) => button.addEventListener("click", () => openApp(button.dataset.app)));
  app.querySelector(".start-button").addEventListener("click", routeToLogin);
  app.querySelector(".back-login").addEventListener("click", routeToLogin);
  updateClock();
  updateNetworkStatus();
  clockTimer = setInterval(updateClock, 1000);
}

function renderTft() {
  return `<div class="tft-device">
    <div class="device-label"><span>OZZIE SYSTEMS</span><span>MODEL / TFT-096</span></div>
    <div class="tft-screen">
      <div class="tft-top"><span>OZZIE OS</span><span id="tft-network">● NETWORK</span></div>
      <div class="tft-date">HANDHELD / 01</div>
      <div class="tft-clock" id="tft-clock"></div>
      <div class="tft-apps">${apps.slice(0, 4).map((item) => `<button type="button" data-app="${item.id}" title="${item.name}"><span>${item.icon}</span>${item.short}</button>`).join("")}</div>
      <div class="tft-footer"><span>READY</span><span>BAT 94%</span></div>
    </div>
    <div class="device-controls"><span class="control-cross">✣</span><span class="control-center">●</span><span class="control-buttons">●<br>●</span></div>
  </div>`;
}

function openApp(id) {
  const item = apps.find((entry) => entry.id === id);
  if (!item) return;
  const window = app.querySelector("#app-window");
  clearFilePreview();
  const content = id === "files"
    ? `<div class="window-content file-manager">
        <span class="window-kicker">LOCAL FILES / THIS DEVICE</span>
        <h2>Your files</h2>
        <p>Choose files to view them in this tab. They stay on your device and are never uploaded.</p>
        <input id="file-picker" type="file" multiple hidden>
        <button type="button" class="choose-files">Choose files <span aria-hidden="true">＋</span></button>
        <p class="file-note">Access is limited to files you select. Close this window to clear the selection.</p>
        <div class="file-browser">
          <div class="file-list" id="file-list" aria-label="Selected files"><p class="empty-files">No files selected.</p></div>
          <div class="file-preview" id="file-preview" aria-live="polite"><p>Select a file to preview it.</p></div>
        </div>
      </div>`
    : `<div class="window-content"><span class="window-kicker">OZZIE OS / PREVIEW APP</span><h2>${item.name}</h2><p>${item.info}</p><div class="window-status"><span class="online-dot"></span> FRONTEND PREVIEW <span>·</span> NO SERVICES CONNECTED</div></div>`;
  window.innerHTML = `<div class="window-head"><span class="window-app"><i style="--app-color:${item.color}">${item.icon}</i>${item.name}</span><button type="button" class="window-close" aria-label="Close window">×</button></div>${content}`;
  window.hidden = false;
  window.querySelector(".window-close").addEventListener("click", () => {
    window.hidden = true;
    clearFilePreview();
    window.replaceChildren();
  });
  if (id === "files") setupFileManager(window);
  if (desktopMode === "tft") {
    desktopMode = "desktop";
    renderDesktop();
    openApp(id);
  }
}

function setupFileManager(window) {
  const picker = window.querySelector("#file-picker");
  const list = window.querySelector("#file-list");
  const preview = window.querySelector("#file-preview");
  const selectedFiles = [];

  window.querySelector(".choose-files").addEventListener("click", () => picker.click());
  picker.addEventListener("change", () => {
    selectedFiles.length = 0;
    for (const file of picker.files || []) selectedFiles.push(file);
    clearFilePreview();
    preview.replaceChildren();
    preview.append(document.createTextNode("Select a file to preview it."));
    list.replaceChildren();
    if (!selectedFiles.length) {
      const empty = document.createElement("p");
      empty.className = "empty-files";
      empty.textContent = "No files selected.";
      list.append(empty);
      return;
    }

    selectedFiles.forEach((file, index) => {
      const row = document.createElement("div");
      row.className = "file-row";
      const open = document.createElement("button");
      open.type = "button";
      open.className = "file-name";
      open.textContent = file.name;
      open.addEventListener("click", () => previewFile(file, preview));
      const details = document.createElement("span");
      details.className = "file-details";
      details.textContent = `${file.type || "Unknown type"} · ${formatBytes(file.size)}`;
      row.append(open, details);
      list.append(row);
      if (index === 0) previewFile(file, preview);
    });
  });
}

function previewFile(file, container) {
  clearFilePreview();
  const generation = previewGeneration;
  container.replaceChildren();

  const heading = document.createElement("p");
  heading.className = "preview-file-name";
  heading.textContent = file.name;
  container.append(heading);

  if (file.type.startsWith("image/")) {
    previewUrl = URL.createObjectURL(file);
    const image = document.createElement("img");
    image.className = "image-preview";
    image.src = previewUrl;
    image.alt = `Preview of ${file.name}`;
    container.append(image);
    return;
  }

  const isText = file.type.startsWith("text/")
    || /^(application\/(json|xml|javascript|x-javascript)|image\/svg\+xml)$/.test(file.type)
    || /\.(c|cc|cpp|css|csv|env|h|html|ini|js|json|log|md|py|sh|svg|toml|ts|tsx|txt|xml|yaml|yml)$/i.test(file.name);
  if (!isText) {
    const note = document.createElement("p");
    note.textContent = `${file.type || "This file type"} does not have an in-page preview. The file remains on your device.`;
    container.append(note);
    return;
  }

  const output = document.createElement("pre");
  output.className = "text-preview";
  output.textContent = "Reading file…";
  container.append(output);
  file.slice(0, 64 * 1024).text().then((text) => {
    if (generation !== previewGeneration) return;
    output.textContent = text || "(This file is empty.)";
    if (file.size > 64 * 1024) output.textContent += "\n\n… Preview limited to the first 64 KB.";
  }).catch((error) => {
    if (generation !== previewGeneration) return;
    output.textContent = `Could not read this file: ${error.message}`;
  });
}

function clearFilePreview() {
  previewGeneration += 1;
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
}

function updateClock() {
  const now = new Date();
  const time = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
  const clock = app.querySelector("#clock");
  const tftClock = app.querySelector("#tft-clock");
  if (clock) clock.textContent = time;
  if (tftClock) tftClock.textContent = time;
}

function updateNetworkStatus() {
  const isOnline = navigator.onLine;
  const connectionType = networkConnection?.type;
  const networkType = connectionType === "wifi"
    ? "WI-FI"
    : connectionType
      ? connectionType.toUpperCase()
      : "NETWORK";
  const dot = app.querySelector("#network-dot");
  const state = app.querySelector("#network-state");
  const kind = app.querySelector("#network-kind");
  const tft = app.querySelector("#tft-network");
  if (dot) dot.classList.toggle("offline", !isOnline);
  if (state) state.textContent = isOnline ? "LINK UP" : "OFFLINE";
  if (kind) kind.textContent = networkType;
  if (tft) tft.textContent = isOnline ? `● ${networkType}` : "● OFFLINE";
}

window.addEventListener("online", updateNetworkStatus);
window.addEventListener("offline", updateNetworkStatus);
networkConnection?.addEventListener?.("change", updateNetworkStatus);
function renderRoute() {
  if (location.hash === "#desktop") renderDesktop();
  else renderLogin();
}

window.addEventListener("popstate", renderRoute);
window.addEventListener("hashchange", renderRoute);
const requestedRoute = new URLSearchParams(location.search).get("route");
if (requestedRoute) {
  history.replaceState(null, "", `${requestedRoute}${location.hash}`);
}
renderRoute();
