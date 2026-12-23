"""HTML in, PDF out, for the SahiKaam house-cost report. POST /pdf with the page as the body; GET /health.
Runs on the server's inside network only. It opens nothing: only pictures and letters carried inside the page (data:) are read."""
import sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from weasyprint import HTML
from weasyprint.urls import URLFetcher

LIMIT = 6_000_000
busy = threading.BoundedSemaphore(2)  # two reports at a time, the rest wait
only_inside = URLFetcher(allowed_protocols=("data",), allow_redirects=False)


class Handler(BaseHTTPRequestHandler):
    timeout = 30

    def answer(self, code, body=b"", kind="text/plain"):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.answer(200, b"ok") if self.path == "/health" else self.answer(404)

    def do_POST(self):
        size = int(self.headers.get("Content-Length") or 0)
        if self.path != "/pdf" or not 0 < size <= LIMIT:
            return self.answer(404 if self.path != "/pdf" else 413)
        page = self.rfile.read(size).decode("utf-8")
        try:
            with busy:
                pdf = HTML(string=page, url_fetcher=only_inside).write_pdf()
        except Exception as e:  # never the page itself in the log: it holds a customer's name
            print("pdf failed:", type(e).__name__, file=sys.stderr, flush=True)
            return self.answer(500)
        self.answer(200, pdf, "application/pdf")

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8080), Handler).serve_forever()
