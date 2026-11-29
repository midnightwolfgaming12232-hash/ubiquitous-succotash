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
  { id: "store", name: "Software Center", short: "Store", icon: "▣", color: "#00ff66", info: "Install and manage tools for this operator profile." },
  { id: "browser", name: "CyberWeb Browser", short: "Web", icon: "◎", color: "#00e5ff", info: "Search the web or save and open bookmarks." },
  { id: "games", name: "Arcade Library", short: "Games", icon: "▤", color: "#ff3366", info: "Play an arcade game built into Ozzie OS." },
  { id: "ai", name: "Ozzie AI", short: "AI", icon: "✳", color: "#a78bfa", info: "Chat with a local assistant for cyberdeck and system help." },
  { id: "files", name: "File Manager", short: "Files", icon: "▰", color: "#ffb800", info: "A simple workspace for browsing local files." },
  { id: "system", name: "System Status", short: "Status", icon: "⌁", color: "#38bdf8", info: "Monitor device status, display, and connectivity." },
  { id: "settings", name: "Control Center", short: "Settings", icon: "⚙", color: "#94a3b8", info: "Configure display, accents, and operator preferences." },
  { id: "terminal", name: "Terminal", short: "Shell", icon: ">_", color: "#4ade80", info: "Run commands in the Ozzie OS browser shell." },
];

let mode = "login";
let passwordVisible = false;
let bootCount = 1;
let activeApp = null;
let desktopMode = "tft";
let clockTimer;
let previewUrl = null;
let previewGeneration = 0;
let terminalHistory = [];
let terminalHistoryIndex = 0;
let snakeGame = null;
const networkConnection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;

function routeToDesktop() {
  history.pushState({ screen: "desktop" }, "", "#desktop");
  renderDesktop();
}

function routeToLogin() {
  history.pushState({ screen: "login" }, "", "#login");
  renderLogin();
}

async function deriveOperatorSecret(password, salt) {
  if (!window.crypto?.subtle) return { raw: btoa(`${password}:${salt}`) };
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: encoder.encode(salt),
    iterations: 120000,
    hash: "SHA-256",
  }, key, 256);
  return { raw: Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, "0")).join("") };
}

async function registerOperator(username, password) {
  if (!username || password.length < 4) return { ok: false, message: "Use a username and a password with at least 4 characters." };
  const accountKey = `ozzie-account:${username.toLowerCase()}`;
  if (localStorage.getItem(accountKey)) return { ok: false, message: "That operator name already exists on this device." };
  const salt = `${Date.now()}:${Math.random()}`;
  const secret = await deriveOperatorSecret(password, salt);
  localStorage.setItem(accountKey, JSON.stringify({ username, salt, secret: secret.raw }));
  localStorage.setItem("ozzie-current-user", username);
  return { ok: true, message: "Operator created. Unlocking desktop…" };
}

async function authenticateOperator(username, password) {
  if (!username || !password) return { ok: false, message: "Enter both a username and password." };
  const account = localStorage.getItem(`ozzie-account:${username.toLowerCase()}`);
  if (!account) return { ok: false, message: "No local operator found. Register first." };
  const saved = JSON.parse(account);
  const secret = await deriveOperatorSecret(password, saved.salt);
  if (secret.raw !== saved.secret) return { ok: false, message: "Password is incorrect." };
  localStorage.setItem("ozzie-current-user", saved.username);
  return { ok: true, message: "Operator authenticated locally." };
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
          <p class="intro-copy">A pocket cyberdeck shell built for a 0.96&quot; TFT. Use the desktop, terminal, file manager, apps, arcade, and system tools.</p>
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

          <p class="privacy-note"><span class="privacy-dot"></span> Browser-local operator profile — credentials never leave this device.</p>
          <button type="button" class="preview-link">Continue to desktop <span aria-hidden="true">↗</span></button>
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
    const username = app.querySelector("#username").value.trim();
    const password = app.querySelector("#password").value;
    if (mode === "register") {
      registerOperator(username, password).then((result) => {
        message.textContent = result.message;
        message.hidden = false;
        if (result.ok) routeToDesktop();
      });
    } else {
      authenticateOperator(username, password).then((result) => {
        message.textContent = result.message;
        message.hidden = false;
        if (result.ok) routeToDesktop();
      });
    }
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
  const operator = localStorage.getItem("ozzie-current-user") || "operator";
  applySavedTheme();
  app.innerHTML = `
    <div class="desktop-shell grid-bg scanlines">
      <header class="topbar">
        <div class="top-brand"><span class="brand-mark">O//</span><strong>Ozzie OS</strong><span class="top-divider"></span><span class="top-location">Pocket workstation</span></div>
        <div class="system-readout"><span id="network-dot" class="online-dot"></span><span id="network-state"></span><span class="readout-divider"></span><span id="network-kind"></span><span class="readout-divider"></span><time id="clock"></time></div>
      </header>
      <main class="desktop-main">
        <div class="desktop-heading"><div><p class="eyebrow">WORKSPACE / 01</p><h1>Welcome back, <span>${escapeHtml(operator)}.</span></h1></div><div class="desktop-actions"><button type="button" class="view-toggle ${desktopMode === "tft" ? "active" : ""}" data-view="tft">TFT SIM</button><button type="button" class="view-toggle ${desktopMode === "desktop" ? "active" : ""}" data-view="desktop">DESKTOP</button></div></div>
        <div class="workspace ${desktopMode === "tft" ? "tft-mode" : "icons-mode"}">
          ${desktopMode === "tft" ? renderTft() : `<div class="app-grid">${apps.map((item) => `<button class="app-tile" data-app="${item.id}"><span class="app-glyph" style="--app-color:${item.color}">${item.icon}</span><span class="app-name">${item.short}</span></button>`).join("")}</div>`}
          <aside class="workspace-status"><span>DISPLAY</span><b>${desktopMode === "tft" ? "160 × 80 / TFT" : "DESKTOP / 01"}</b><span>PROFILE</span><b>${escapeHtml(operator).toUpperCase()}</b><span>BUILD</span><b>LOCAL OS</b></aside>
        </div>
      </main>
      <footer class="taskbar">
        <button type="button" class="start-button" aria-label="Return to login"><span>O//</span> MENU</button>
        <div class="task-apps">${apps.slice(0, 5).map((item) => `<button type="button" class="task-icon" data-app="${item.id}" aria-label="Open ${item.name}" title="${item.name}" style="--app-color:${item.color}">${item.icon}</button>`).join("")}</div>
        <div class="task-note"><span class="online-dot"></span> LOCAL SYSTEM</div>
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
  let content;
  if (id === "files") {
    content = `<div class="window-content file-manager">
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
      </div>`;
  } else if (id === "terminal") {
    content = `<div class="window-content terminal-app">
      <div class="terminal-output" id="terminal-output" aria-live="polite"><p>Ozzie Shell 1.0 · type "help" for commands</p></div>
      <form class="terminal-input" id="terminal-form"><label for="terminal-command">operator$</label><input id="terminal-command" autocomplete="off" spellcheck="false"></form>
    </div>`;
  } else if (id === "browser") {
    content = `<div class="window-content browser-app">
      <span class="window-kicker">CYBERWEB / SEARCH</span>
      <form class="browser-search" id="browser-search"><input id="browser-query" aria-label="Search query" placeholder="Search or enter a URL"><button type="submit">Open ↗</button></form>
      <div class="bookmark-list"><span class="window-kicker">QUICK LINKS</span>
        <button type="button" data-url="https://github.com">GitHub</button>
        <button type="button" data-url="https://duckduckgo.com">DuckDuckGo</button>
        <button type="button" data-url="https://wikipedia.org">Wikipedia</button>
      </div>
    </div>`;
  } else if (id === "games") {
    content = `<div class="window-content game-app">
      <span class="window-kicker">ARCADE / SNAKE</span>
      <div class="game-layout"><canvas id="snake-canvas" width="300" height="300" aria-label="Snake game"></canvas>
      <div class="game-controls"><p>Score: <b id="snake-score">0</b></p><button type="button" id="snake-start">Start run</button><div class="dpad"><button type="button" data-direction="up">▲</button><button type="button" data-direction="left">◀</button><button type="button" data-direction="down">▼</button><button type="button" data-direction="right">▶</button></div></div></div>
    </div>`;
  } else if (id === "ai") {
    content = `<div class="window-content ai-app">
      <span class="window-kicker">OZZIE AI / LOCAL ASSISTANT</span>
      <div class="ai-chat" id="ai-chat" aria-live="polite"><p class="ai-message">Ask me about terminal commands, system status, Wi-Fi, or Ozzie OS.</p></div>
      <form class="ai-form" id="ai-form"><input id="ai-input" placeholder="Ask Ozzie…" autocomplete="off"><button type="submit">Send</button></form>
    </div>`;
  } else if (id === "system") {
    content = `<div class="window-content system-app" id="system-app"></div>`;
  } else if (id === "settings") {
    content = `<div class="window-content settings-app">
      <span class="window-kicker">CONTROL CENTER</span>
      <h2>Appearance</h2>
      <div class="setting-row"><label for="accent-select">Accent</label><select id="accent-select"><option value="green">Phosphor green</option><option value="cyan">Cyber cyan</option><option value="amber">Amber</option><option value="violet">Violet</option></select></div>
      <div class="setting-row"><label for="clock-format">Clock</label><select id="clock-format"><option value="24">24-hour</option><option value="12">12-hour</option></select></div>
      <div class="setting-row"><label for="reduce-motion">Reduce motion</label><input id="reduce-motion" type="checkbox"></div>
      <button type="button" class="choose-files" id="reset-settings">Reset settings</button>
    </div>`;
  } else if (id === "store") {
    content = `<div class="window-content store-app" id="store-app"></div>`;
  }
  window.innerHTML = `<div class="window-head"><span class="window-app"><i style="--app-color:${item.color}">${item.icon}</i>${item.name}</span><button type="button" class="window-close" aria-label="Close window">×</button></div>${content}`;
  window.hidden = false;
  window.querySelector(".window-close").addEventListener("click", () => {
    window.hidden = true;
    clearFilePreview();
    if (snakeGame) {
      clearInterval(snakeGame);
      snakeGame = null;
    }
    window.replaceChildren();
  });
  if (id === "files") setupFileManager(window);
  if (id === "terminal") setupTerminal(window);
  if (id === "browser") setupBrowser(window);
  if (id === "games") setupSnake(window);
  if (id === "ai") setupAI(window);
  if (id === "system") setupSystem(window);
  if (id === "settings") setupSettings(window);
  if (id === "store") setupStore(window);
  if (desktopMode === "tft") {
    desktopMode = "desktop";
    renderDesktop();
    openApp(id);
  }
}

function setupTerminal(window) {
  const output = window.querySelector("#terminal-output");
  const form = window.querySelector("#terminal-form");
  const input = window.querySelector("#terminal-command");
  input.focus();
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const command = input.value.trim();
    if (!command) return;
    terminalHistory.push(command);
    terminalHistoryIndex = terminalHistory.length;
    if (command === "clear") {
      output.replaceChildren();
      input.value = "";
      return;
    }
    const [name, ...args] = command.split(/\s+/);
    let response = "";
    if (name === "help") response = "Commands: help, clear, date, uptime, whoami, uname, apps, status, storage, echo <text>";
    else if (name === "date") response = new Date().toString();
    else if (name === "uptime") response = `${Math.floor(performance.now() / 1000)} seconds since this page opened`;
    else if (name === "whoami") response = localStorage.getItem("ozzie-current-user") || "operator";
    else if (name === "uname") response = "OzzieOS 1.0 browser-shell";
    else if (name === "apps") response = apps.map((item) => item.short).join("  ");
    else if (name === "status") response = navigator.onLine ? "Network: connected" : "Network: offline";
    else if (name === "storage") response = "Estimate available via System Status";
    else if (name === "echo") response = args.join(" ");
    else response = `Command not found: ${name}. Type "help".`;
    const line = document.createElement("p");
    line.textContent = `operator$ ${command}`;
    const answer = document.createElement("p");
    answer.className = "terminal-answer";
    answer.textContent = response;
    output.append(line, answer);
    input.value = "";
    output.scrollTop = output.scrollHeight;
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowUp" && terminalHistoryIndex > 0) input.value = terminalHistory[--terminalHistoryIndex];
    if (event.key === "ArrowDown") input.value = ++terminalHistoryIndex < terminalHistory.length ? terminalHistory[terminalHistoryIndex] : "";
  });
}

function setupBrowser(window) {
  const form = window.querySelector("#browser-search");
  const input = window.querySelector("#browser-query");
  function openQuery(value) {
    const query = value.trim();
    if (!query) return;
    const url = /^https?:\/\//i.test(query) ? query : `https://duckduckgo.com/?q=${encodeURIComponent(query)}`;
    globalThis.open(url, "_blank", "noopener,noreferrer");
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    openQuery(input.value);
  });
  window.querySelectorAll("[data-url]").forEach((button) => button.addEventListener("click", () => globalThis.open(button.dataset.url, "_blank", "noopener,noreferrer")));
}

function setupSnake(window) {
  const canvas = window.querySelector("#snake-canvas");
  const context = canvas.getContext("2d");
  const score = window.querySelector("#snake-score");
  let state = { snake: [{ x: 7, y: 7 }], food: { x: 15, y: 15 }, direction: "right", points: 0 };

  function draw() {
    context.fillStyle = "#070b0d";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#00ff66";
    state.snake.forEach((part) => context.fillRect(part.x * 20 + 2, part.y * 20 + 2, 16, 16));
    context.fillStyle = "#ff3366";
    context.fillRect(state.food.x * 20 + 3, state.food.y * 20 + 3, 14, 14);
  }

  function tick() {
    const head = { ...state.snake[0] };
    if (state.direction === "up") head.y -= 1;
    if (state.direction === "down") head.y += 1;
    if (state.direction === "left") head.x -= 1;
    if (state.direction === "right") head.x += 1;
    if (head.x < 0 || head.y < 0 || head.x >= 15 || head.y >= 15 || state.snake.some((part) => part.x === head.x && part.y === head.y)) {
      clearInterval(snakeGame);
      snakeGame = null;
      window.querySelector("#snake-start").textContent = "Try again";
      return;
    }
    state.snake.unshift(head);
    if (head.x === state.food.x && head.y === state.food.y) {
      state.points += 10;
      score.textContent = state.points;
      state.food = { x: Math.floor(Math.random() * 15), y: Math.floor(Math.random() * 15) };
    } else state.snake.pop();
    draw();
  }

  window.querySelectorAll("[data-direction]").forEach((button) => button.addEventListener("click", () => {
    const next = button.dataset.direction;
    const opposites = { up: "down", down: "up", left: "right", right: "left" };
    if (opposites[next] !== state.direction) state.direction = next;
  }));
  globalThis.addEventListener("keydown", (event) => {
    const directions = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
    if (directions[event.key]) state.direction = oppositesForGame(state.direction, directions[event.key]);
  });
  window.querySelector("#snake-start").addEventListener("click", () => {
    clearInterval(snakeGame);
    state = { snake: [{ x: 7, y: 7 }], food: { x: 15, y: 15 }, direction: "right", points: 0 };
    score.textContent = "0";
    draw();
    snakeGame = setInterval(tick, 140);
  });
  draw();
}

function oppositesForGame(current, next) {
  const opposites = { up: "down", down: "up", left: "right", right: "left" };
  return opposites[next] === current ? current : next;
}

function setupAI(window) {
  const chat = window.querySelector("#ai-chat");
  const form = window.querySelector("#ai-form");
  const input = window.querySelector("#ai-input");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const question = input.value.trim();
    if (!question) return;
    const mine = document.createElement("p");
    mine.className = "ai-message user";
    mine.textContent = question;
    chat.append(mine);
    const lower = question.toLowerCase();
    let answer = "I can help with Ozzie OS commands, system status, files, and settings. Try asking about Wi-Fi or the terminal.";
    if (/wifi|network|offline|online/.test(lower)) answer = navigator.onLine ? "You appear online. Open System Status for browser-reported connection details." : "You appear offline. Reconnect to a network, then reopen System Status.";
    else if (/terminal|command/.test(lower)) answer = "Open Terminal and type help. Try whoami, date, apps, status, storage, or clear.";
    else if (/file|upload/.test(lower)) answer = "Open File Manager and choose local files. Supported images and text can be previewed without uploading.";
    else if (/setting|theme|color/.test(lower)) answer = "Open Control Center to change the accent, clock format, or reduce motion.";
    else if (/battery|system/.test(lower)) answer = "Open System Status for browser-supported battery, storage, display, and network information.";
    const reply = document.createElement("p");
    reply.className = "ai-message";
    reply.textContent = answer;
    chat.append(reply);
    input.value = "";
    chat.scrollTop = chat.scrollHeight;
  });
}

function setupStore(window) {
  const container = window.querySelector("#store-app");
  const catalog = [
    { id: "disk", name: "Disk Inspector", icon: "◫", description: "Review browser storage usage." },
    { id: "notepad", name: "Local Notepad", icon: "✎", description: "Create a note saved in this browser." },
    { id: "clock", name: "World Clock", icon: "◷", description: "Show UTC and local time." },
  ];
  const installed = JSON.parse(localStorage.getItem("ozzie-installed") || "[]");
  container.innerHTML = `<span class="window-kicker">SOFTWARE CENTER</span><h2>Available tools</h2><div class="store-list"></div>`;
  const list = container.querySelector(".store-list");
  catalog.forEach((tool) => {
    const isInstalled = installed.includes(tool.id);
    const card = document.createElement("article");
    card.className = "store-card";
    card.innerHTML = `<span class="store-icon">${tool.icon}</span><div><h3>${tool.name}</h3><p>${tool.description}</p></div><button type="button">${isInstalled ? "Remove" : "Install"}</button>`;
    card.querySelector("button").classList.toggle("installed", isInstalled);
    card.querySelector("button").addEventListener("click", (event) => {
      const current = JSON.parse(localStorage.getItem("ozzie-installed") || "[]");
      const next = current.includes(tool.id) ? current.filter((id) => id !== tool.id) : [...current, tool.id];
      localStorage.setItem("ozzie-installed", JSON.stringify(next));
      event.target.textContent = next.includes(tool.id) ? "Remove" : "Install";
      event.target.classList.toggle("installed", next.includes(tool.id));
    });
    list.append(card);
  });
}

function setupSystem(window) {
  const container = window.querySelector("#system-app");
  const connectionType = networkConnection?.effectiveType || networkConnection?.type || "Browser reported";
  container.innerHTML = `<span class="window-kicker">SYSTEM STATUS</span><h2>Device overview</h2>
    <div class="status-grid">
      <article><span>NETWORK</span><b>${navigator.onLine ? "LINK UP" : "OFFLINE"}</b><p>${escapeHtml(connectionType)}</p></article>
      <article><span>DISPLAY</span><b>${globalThis.screen.width} × ${globalThis.screen.height}</b><p>Browser viewport ${globalThis.innerWidth} × ${globalThis.innerHeight}</p></article>
      <article><span>MEMORY</span><b id="memory-value">Checking…</b><p>Browser-reported estimate</p></article>
      <article><span>STORAGE</span><b id="storage-value">Checking…</b><p id="storage-detail">Device quota</p></article>
    </div>`;
  if (navigator.deviceMemory) container.querySelector("#memory-value").textContent = `${navigator.deviceMemory} GB`;
  else container.querySelector("#memory-value").textContent = "Not exposed";
  if (navigator.storage?.estimate) {
    navigator.storage.estimate().then((estimate) => {
      const value = container.querySelector("#storage-value");
      const detail = container.querySelector("#storage-detail");
      if (!value) return;
      value.textContent = formatBytes(estimate.usage || 0);
      detail.textContent = `${formatBytes(estimate.quota || 0)} available quota`;
    });
  } else container.querySelector("#storage-value").textContent = "Not exposed";
}

function setupSettings(window) {
  const accent = window.querySelector("#accent-select");
  const clock = window.querySelector("#clock-format");
  const motion = window.querySelector("#reduce-motion");
  accent.value = localStorage.getItem("ozzie-accent") || "green";
  clock.value = localStorage.getItem("ozzie-clock-format") || "24";
  motion.checked = localStorage.getItem("ozzie-reduce-motion") === "true";
  accent.addEventListener("change", () => {
    localStorage.setItem("ozzie-accent", accent.value);
    applySavedTheme();
  });
  clock.addEventListener("change", () => {
    localStorage.setItem("ozzie-clock-format", clock.value);
  });
  motion.addEventListener("change", () => {
    localStorage.setItem("ozzie-reduce-motion", String(motion.checked));
    applySavedTheme();
  });
  window.querySelector("#reset-settings").addEventListener("click", () => {
    localStorage.removeItem("ozzie-accent");
    localStorage.removeItem("ozzie-clock-format");
    localStorage.removeItem("ozzie-reduce-motion");
    accent.value = "green";
    clock.value = "24";
    motion.checked = false;
    applySavedTheme();
  });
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

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  })[character]);
}

function applySavedTheme() {
  const accent = localStorage.getItem("ozzie-accent") || "green";
  const colors = { green: "#00ff66", cyan: "#00e5ff", amber: "#ffb800", violet: "#a78bfa" };
  document.documentElement.style.setProperty("--neon", colors[accent] || colors.green);
  document.documentElement.classList.toggle("reduce-motion", localStorage.getItem("ozzie-reduce-motion") === "true");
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
  const format = localStorage.getItem("ozzie-clock-format") || "24";
  const time = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: format === "12" });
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
