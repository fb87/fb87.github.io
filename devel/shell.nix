{ pkgs ? import <nixpkgs> {} }:

let
  # Third-party assets, pinned. Only marked is needed to render a page;
  # highlight.js and asciinema-player are used when they load.
  marked_js = "https://cdnjs.cloudflare.com/ajax/libs/marked/14.1.3/marked.min.js";
  hljs_js = "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.10.0/highlight.min.js";
  hljs_light = "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.10.0/styles/a11y-light.min.css";
  hljs_dark = "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.10.0/styles/a11y-dark.min.css";
  cast_js = "https://cdn.jsdelivr.net/npm/asciinema-player@3.8.1/dist/bundle/asciinema-player.min.js";
  cast_css = "https://cdn.jsdelivr.net/npm/asciinema-player@3.8.1/dist/bundle/asciinema-player.min.css";

  index_html = pkgs.writeText "index.html" ''
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="description" content="Si Dao: notes and posts on embedded Linux, bootloaders, NixOS and weekend projects.">
        <meta name="color-scheme" content="light dark">
        <meta name="theme-color" content="#fbfaf7" media="(prefers-color-scheme: light)">
        <meta name="theme-color" content="#15171c" media="(prefers-color-scheme: dark)">
        <title>Si Dao</title>
        <link rel="icon" href="./favicon.ico" type="image/x-icon">
        <script>
          (function () {
            try {
              var theme = localStorage.getItem("theme");
              if (theme === "light" || theme === "dark") document.documentElement.setAttribute("data-theme", theme);
            } catch (e) {}
          })();
        </script>
        <style>${builtins.readFile ./style.css}</style>
        <link href="https://fonts.cdnfonts.com/css/junicode" rel="stylesheet">
        <link href="https://fonts.googleapis.com/css2?family=Lekton:ital,wght@0,400;0,700;1,400&display=swap" rel="stylesheet">
        <link id="hljs-light" rel="stylesheet" href="${hljs_light}" media="(prefers-color-scheme: light)">
        <link id="hljs-dark" rel="stylesheet" href="${hljs_dark}" media="(prefers-color-scheme: dark)">
        <link rel="stylesheet" href="${cast_css}">
        <script defer src="${marked_js}"></script>
        <script defer src="${hljs_js}"></script>
        <script defer src="${cast_js}"></script>
      </head>
      <body>
        <a class="skip-link" href="#content">Skip to content</a>
        <header class="site-header">
          <a class="brand" href="#/index.md">Si Dao</a>
          <nav class="site-nav" aria-label="Main">
            <a href="#/index.md" data-section="home">Home</a>
            <a href="#/posts" data-section="posts">Posts</a>
            <a href="#/about" data-section="about">About</a>
            <button id="theme-toggle" class="theme-toggle" type="button" aria-label="Switch between light and dark" title="Switch between light and dark">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.39 5.39 0 0 1-4.4 2.26 5.4 5.4 0 0 1-3.14-9.8C12.92 3.04 12.46 3 12 3z"/></svg>
            </button>
          </nav>
        </header>
        <main id="content" class="content" tabindex="-1">
          <noscript>
            <p>This site renders its Markdown pages in the browser, so it needs JavaScript.
            The same pages can be read on <a href="https://github.com/fb87/fb87.github.io">GitHub</a>.</p>
          </noscript>
        </main>
        <footer class="site-footer">
          <span>&copy; <span id="year"></span> Si Dao</span>
          <span aria-hidden="true">&middot;</span>
          <a href="https://github.com/fb87" target="_blank" rel="noopener noreferrer">GitHub</a>
        </footer>
        <script>${builtins.readFile ./script.js}</script>
      </body>
    </html>
  '';

in pkgs.mkShell {
  shellHook = ''
    function minifyAll() {
      rm -f index.html && ${pkgs.minify}/bin/minify -o index.html ${index_html}
    }

    # Serve the site at http://localhost:8080 (stop it with `kill %1`).
    function preview() {
      ${pkgs.python3}/bin/python3 -m http.server 8080 &
    }
  '';
}
