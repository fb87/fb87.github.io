// vim: tabstop=2 softtabstop=2 shiftwidth=2 autoindent expandtab
(function() {
  const PATHNAME = `${window.location.pathname}`;
  const BASE_URL = `${window.location.origin}${PATHNAME}`;

  const basename = function() {
    let hash = window.location.hash;
    if (hash.lastIndexOf("?") > 0) hash = hash.substring(0, hash.lastIndexOf('?'))
    if (hash.endsWith(".md")) hash = hash.substring(0, hash.lastIndexOf('/'))
    return hash;
  };

  const file_path = function(uri) {
    if (uri.lastIndexOf("?") > 0) uri = uri.substring(0, uri.lastIndexOf('?'))
    if (!uri.endsWith(".md")) uri = `${uri}/index.md`;
    if (!uri.startsWith(PATHNAME)) uri = `${PATHNAME}${uri}`;
    return uri;
  };

  // Resolve as soon as `check()` is true, or reject after `timeout` ms.
  // The CDN scripts are loaded asynchronously, so at DOMContentLoaded (and
  // even at load, if a CDN is slow or unreachable) `marked` may not exist yet.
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

  const apply_plugins = function(container) {
    if (typeof hljs !== "undefined") {
      try { hljs.highlightAll(); } catch (error) { console.log(`hljs: ${error.message}`); }
    }
    if (typeof AsciinemaPlayer === "undefined") return;
    let casts = container.getElementsByClassName("_the_asciinema_media");
    for (let i = 0; i < casts.length; i++) {
      let cast = casts[i];
      if (cast.hasAttribute("file_uri")) {
        try {
          AsciinemaPlayer.create(cast.getAttribute("file_uri"), cast, {
            terminalFontSize: "small",
            idleTimeLimit: 2,
          });
        } catch (error) {
          console.log(`asciinema: ${error.message}`);
        }
      }
    }
  };

  let render_seq = 0;

  const render_page = async function(uri) {
    const seq = ++render_seq;
    const content = document.getElementById('content');
    if (!content) return;

    let text;
    try {
      const response = await fetch(file_path(uri));
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      text = await response.text();
    } catch (error) {
      if (seq === render_seq) {
        content.innerHTML = "";
        content.appendChild(document.createTextNode(`Could not load ${uri}: ${error.message}`));
      }
      console.log(`Error: ${error.message}`);
      return;
    }

    try {
      await when_ready(() => typeof marked !== "undefined", 15000);
    } catch (error) {
      if (seq === render_seq) {
        content.innerHTML = "";
        content.appendChild(document.createTextNode(
          "The markdown renderer could not be loaded; please check your connection and reload."));
      }
      console.log(`Error: marked unavailable (${error.message})`);
      return;
    }
    if (seq !== render_seq) return;

    try {
      marked.use({renderer});
      content.innerHTML = marked.parse(text);
    } catch (error) {
      console.log(`Error: ${error.message}`);
      return;
    }

    // Highlighting and asciinema playback are optional: give them a moment to
    // arrive, then continue without them rather than failing the whole render.
    await when_ready(() => typeof hljs !== "undefined" &&
                            typeof AsciinemaPlayer !== "undefined", 5000).catch(() => {});
    if (seq !== render_seq) return;
    apply_plugins(content);
  };

  const renderer = {
    link: function(obj) {
      let href = obj.href, text = obj.text;
      if (href.indexOf("://") > 0 || href.indexOf("//") === 0) {
        if (href.startsWith("cast:///")) {
          console.log("cast", href);
          let file_uri = href.replace("cast:///", "");
          console.log("file uri", file_uri);
          return `<div class="_the_asciinema_media" file_uri="${file_uri}"></div>`;
        }

        if (href.startsWith("file:///")) {
          console.log("file", href);
          let file_uri = href.replace("file:///", "");
          console.log("file uri", file_uri);
          return `<a href="${window.location.origin}/${file_uri}" target="_blank">${text}</a>`;
        }

        return `<a href="${href}" target="_blank">${text}</a>`;
      } else {
        // specific link, don't touch
        if (href.startsWith("mailto")) {
          return `<a href="${href}">${text}</a>`;
        }

        if (!href.startsWith("/")) href = `${basename()}/${href}`;
        href = href.replace("#", "");

        if (!href.endsWith(".md") || href.endsWith("index.md")) {
          return `<i class="fa-solid fa-folder"></i> <a href="#${href}?${Math.random()}">${text}</a>`;
        } else {
          return `<i class="fa-solid fa-file"></i> <a href="#${href}?${Math.random()}">${text}</a>`;
        }
      }
    }
  };
  const _update_page = function () {
    const new_page = location.hash ? location.hash: '#/index.md';
    render_page(new_page.replace('#', ''));
  };

  window.onhashchange = _update_page;

  const scripts = [
    "https://cdnjs.cloudflare.com/ajax/libs/marked/14.1.3/marked.min.js",
    "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.10.0/highlight.min.js",
    "https://cdn.jsdelivr.net/npm/asciinema-player@3.8.1/dist/bundle/asciinema-player.min.js"
  ];

  const styles = [
    "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.10.0/styles/a11y-light.min.css",
    "https://cdn.jsdelivr.net/npm/asciinema-player@3.8.1/dist/bundle/asciinema-player.min.css",
    "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.6.0/css/all.min.css",
  ];

  window.addEventListener("DOMContentLoaded", () => {
    let tag = document.createElement("meta");
    tag.charset = "UTF-8";
    tag.name = "viewport"
    tag.content = "width=device-width, initial-scale=1";
    document.head.appendChild(tag);

    for(const script of scripts) {
      const tag = document.createElement("script");
      tag.src = script;
      document.head.appendChild(tag);
    }

    for(const style of styles) {
      const tag = document.createElement("link");
      tag.rel="stylesheet"
      tag.type="text/css"
      tag.href = style;
      tag.crossorigin="anonymous";
      document.head.appendChild(tag);
    }

    const links = [
      { title: "HOME",  href: "#/index.md" },
      { title: "POSTS",  href: "#/posts" },
      { title: "ABOUT",  href: "#/about" },
    ];

    for (const link of links) {
      let tag = document.createElement("span");
      tag.innerHTML = link === links[0] ? "" : " | ";
      document.body.appendChild(tag);

      tag = document.createElement("a");
      tag.href = link.href;
      tag.innerHTML = link.title;
      document.body.appendChild(tag);
    }
    document.body.appendChild(document.createElement("hr"));

    tag = document.createElement("div");
    tag.id = "content";
    document.body.appendChild(tag);
    document.body.appendChild(document.createElement("hr"));

    tag = document.createElement("span");
    tag.innerHTML = "&copy;" + new Date().getFullYear() + " ";
    document.body.appendChild(tag);

    tag = document.createElement("a");
    tag.href = `${window.location.origin}`;
    tag.innerHTML = `${window.location.hostname.toUpperCase()}`;
    document.body.appendChild(tag);

    // Content is now in place; render as soon as marked is available rather
    // than waiting for `load` (which may fire before, or never after, a slow
    // CDN script).
    _update_page();
  });
})();
