import http.server
import os
import socketserver

PORT = 5175

# The website lives in src/ (this file is in scripts/)
WEB_ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src')

# Pages moved into role folders; old root URLs redirect here (mirrors firebase.json / netlify.toml)
PAGE_ROLES = {}
for role in os.listdir(os.path.join(WEB_ROOT, 'pages')):
    role_dir = os.path.join(WEB_ROOT, 'pages', role)
    for name in os.listdir(role_dir):
        if name.endswith('.html'):
            PAGE_ROLES[name[:-5]] = role


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WEB_ROOT, **kwargs)

    def send_head(self):
        target = self._redirect_target()
        if target:
            self.send_response(301)
            self.send_header('Location', target)
            self.end_headers()
            return
        return super().send_head()

    def translate_path(self, path):
        file_path = super().translate_path(path)
        if not os.path.splitext(file_path)[1] and os.path.isfile(file_path + '.html'):
            return file_path + '.html'
        return file_path

    def _redirect_target(self):
        path, sep, query = self.path.partition('?')
        suffix = sep + query
        # VS Code "Launch Current HTML" opens /src/<file>; the server root already is src/
        if path.startswith('/src/'):
            return path[4:] + suffix
        # Old flat URLs: /login.html or /login -> /pages/auth/login.html
        name = path.lstrip('/')
        if name.endswith('.html'):
            name = name[:-5]
        if '/' not in name and name in PAGE_ROLES:
            return f'/pages/{PAGE_ROLES[name]}/{name}.html' + suffix
        # Relative asset paths saved in old data, resolved from a page folder
        parts = path.split('/')
        if len(parts) > 4 and parts[1] == 'pages' and parts[3] in ('assets', 'css', 'js'):
            return '/' + '/'.join(parts[3:]) + suffix
        return None

    def end_headers(self):
        # Disable caching for local development so edits appear immediately
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()


socketserver.TCPServer.allow_reuse_address = True

try:
    httpd = socketserver.TCPServer(("", PORT), Handler)
except OSError as error:
    raise SystemExit(f"Could not start ATAMAN on port {PORT}: {error}") from error

with httpd:
    print(f"Serving HTTP on 0.0.0.0 port {PORT} (http://localhost:{PORT}/) ...", flush=True)
    httpd.serve_forever()
