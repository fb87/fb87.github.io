// vim: tabstop=2 softtabstop=2 shiftwidth=2 autoindent expandtab
//
// A small Markdown viewer: the page address after `#` names a Markdown file in
// this repository (`#/posts` means `/posts/index.md`). The file is fetched,
// turned into HTML with marked and shown in <main id="content">, so the site
// needs no build step for its content.
(function() {
  const PATHNAME = `${window.location.pathname}`;
  const SITE_TITLE = "Si Dao";
  const HOME = "/index.md";

  // Strip a trailing `?...` (older links carried a random query to force a
  // reload) and return the page path without the leading `#`.
  const page_path = function(hash) {
    let path = (hash || "").replace(/^#/, "");
    if (path.lastIndexOf("?") > 0) path = path.substring(0, path.lastIndexOf("?"));
    return path || HOME;
  };

  // The folder of the page being shown, used to resolve relative links.
  const basename = function() {
    let path = page_path(window.location.hash);
    if (path.endsWith(".md")) path = path.substring(0, path.lastIndexOf("/"));
    return path.replace(/\/+$/, "");
  };

  const file_path = function(uri) {
    if (uri.lastIndexOf("?") > 0) uri = uri.substring(0, uri.lastIndexOf("?"));
    if (!uri.endsWith(".md")) uri = `${uri.replace(/\/+$/, "")}/index.md`;
    if (!uri.startsWith(PATHNAME)) uri = `${PATHNAME}${uri}`.replace(/\/{2,}/g, "/");
    return uri;
  };

  // Resolve `.` and `..` segments, so `../about` from a post becomes `/about`.
  const normalize = function(path) {
    const parts = [];
    for (const part of path.split("/")) {
      if (part === "..") parts.pop();
      else if (part !== "." && part !== "") parts.push(part);
    }
    return `/${parts.join("/")}${path.endsWith("/") && parts.length ? "/" : ""}`;
  };

  const escape_attr = function(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  };

  // Resolve as soon as `check()` is true, or reject after `timeout` ms.
  // The CDN scripts load with `defer`, and a slow or unreachable CDN may mean
  // that `marked` is not there yet when a page is first rendered.
  const when_ready = function(check, timeout) {
    return new Promise((resolve, reject) => {
      const deadline = Date.now() + timeout;
      const poll = function() {
        if (check()) return resolve();
        if (Date.now() > deadline) return reject(new Error("timed out"));
        setTimeout(poll, 50);
      };
      poll();
    });
  };

  const show_message = function(content, message) {
    content.innerHTML = "";
    const p = document.createElement("p");
    p.className = "status";
    p.textContent = message;
    content.appendChild(p);
  };

  const apply_plugins = function(container) {
    if (typeof hljs !== "undefined") {
      for (const block of container.querySelectorAll("pre code")) {
        try { hljs.highlightElement(block); } catch (error) { console.log(`hljs: ${error.message}`); }
      }
    }
    if (typeof AsciinemaPlayer === "undefined") return;
    for (const cast of container.querySelectorAll("._the_asciinema_media[file_uri]")) {
      try {
        AsciinemaPlayer.create(cast.getAttribute("file_uri"), cast, {
          terminalFontSize: "small",
          idleTimeLimit: 2,
        });
      } catch (error) {
        console.log(`asciinema: ${error.message}`);
      }
    }
  };

  // Tidy the rendered page: hide empty table headers and take the title from
  // the first heading.
  const post_process = function(container) {
    for (const thead of container.querySelectorAll("thead")) {
      const cells = thead.querySelectorAll("th");
      if (cells.length && Array.from(cells).every((th) => th.textContent.trim() === "")) {
        thead.classList.add("empty");
      }
    }
    const heading = container.querySelector("h1");
    const name = heading ? heading.textContent.trim() : "";
    document.title = name && name.toUpperCase() !== "HOME" ? `${name} · ${SITE_TITLE}` : SITE_TITLE;
  };

  const update_nav = function(path) {
    let section = "home";
    if (path.startsWith("/posts")) section = "posts";
    else if (path.startsWith("/about")) section = "about";
    for (const link of document.querySelectorAll(".site-nav a[data-section]")) {
      if (link.dataset.section === section) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
  };

  let render_seq = 0;
  let renderer_installed = false;

  const render_page = async function(uri) {
    const seq = ++render_seq;
    const content = document.getElementById("content");
    if (!content) return;

    update_nav(uri);
    content.setAttribute("aria-busy", "true");

    let text;
    try {
      const response = await fetch(file_path(uri), { cache: "no-cache" });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      text = await response.text();
    } catch (error) {
      if (seq === render_seq) {
        show_message(content, `Could not load ${uri}: ${error.message}`);
        content.removeAttribute("aria-busy");
      }
      console.log(`Error: ${error.message}`);
      return;
    }

    try {
      await when_ready(() => typeof marked !== "undefined", 15000);
    } catch (error) {
      if (seq === render_seq) {
        show_message(content,
          "The Markdown renderer could not be loaded. Please check your connection and reload.");
        content.removeAttribute("aria-busy");
      }
      console.log(`Error: marked unavailable (${error.message})`);
      return;
    }
    if (seq !== render_seq) return;

    try {
      if (!renderer_installed) {
        marked.use({ renderer });
        renderer_installed = true;
      }
      content.innerHTML = marked.parse(text);
    } catch (error) {
      show_message(content, `Could not render ${uri}: ${error.message}`);
      console.log(`Error: ${error.message}`);
      return;
    } finally {
      content.removeAttribute("aria-busy");
    }
    post_process(content);
    window.scrollTo(0, 0);

    // Highlighting and asciinema playback are optional: give them a moment to
    // arrive, then continue without them rather than failing the whole page.
    await when_ready(() => typeof hljs !== "undefined" &&
                            typeof AsciinemaPlayer !== "undefined", 5000).catch(() => {});
    if (seq !== render_seq) return;
    apply_plugins(content);
  };

  const renderer = {
    link: function(token) {
      let href = token.href;
      const text = this.parser ? this.parser.parseInline(token.tokens) : token.text;
      const title = token.title ? ` title="${escape_attr(token.title)}"` : "";

      if (href.indexOf("://") > 0 || href.indexOf("//") === 0) {
        if (href.startsWith("cast:///")) {
          const file_uri = href.replace("cast:///", "");
          return `<div class="_the_asciinema_media" file_uri="${escape_attr(file_uri)}"></div>`;
        }

        if (href.startsWith("file:///")) {
          const file_uri = href.replace("file:///", "");
          return `<a href="${escape_attr(`${window.location.origin}/${file_uri}`)}"${title} target="_blank" rel="noopener">${text}</a>`;
        }

        return `<a href="${escape_attr(href)}"${title} target="_blank" rel="noopener noreferrer">${text}</a>`;
      }

      // mailto: and other non-page links are left as they are.
      if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
        return `<a href="${escape_attr(href)}"${title}>${text}</a>`;
      }

      // A page of this site: make it a `#/...` link, relative to the current folder.
      href = href.replace("#", "");
      if (!href.startsWith("/")) href = `${basename()}/${href}`;
      href = normalize(href);
      const kind = !href.endsWith(".md") || href.endsWith("index.md") ? "dir" : "file";
      return `<a class="md-link md-link--${kind}" href="#${escape_attr(href)}"${title}>${text}</a>`;
    }
  };

  const update_page = function() {
    render_page(page_path(window.location.hash));
  };

  // Light or dark: follow the system until the reader picks one with the toggle.
  const apply_theme = function(theme) {
    const root = document.documentElement;
    if (theme) root.setAttribute("data-theme", theme);
    else root.removeAttribute("data-theme");
    const light = document.getElementById("hljs-light");
    const dark = document.getElementById("hljs-dark");
    if (light && dark) {
      light.media = theme ? (theme === "light" ? "all" : "not all") : "(prefers-color-scheme: light)";
      dark.media = theme ? (theme === "dark" ? "all" : "not all") : "(prefers-color-scheme: dark)";
    }
  };

  const current_theme = function() {
    const set = document.documentElement.getAttribute("data-theme");
    if (set) return set;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  };

  window.addEventListener("hashchange", update_page);

  const start = function() {
    apply_theme(document.documentElement.getAttribute("data-theme"));

    const toggle = document.getElementById("theme-toggle");
    if (toggle) {
      toggle.addEventListener("click", () => {
        const next = current_theme() === "dark" ? "light" : "dark";
        apply_theme(next);
        try { localStorage.setItem("theme", next); } catch (e) {}
      });
    }

    const year = document.getElementById("year");
    if (year) year.textContent = new Date().getFullYear();

    // Render as soon as marked is available rather than waiting for `load`
    // (which may fire before, or never after, a slow CDN script).
    update_page();
  };

  if (document.readyState === "loading") window.addEventListener("DOMContentLoaded", start);
  else start();
})();
