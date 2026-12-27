import base64
import io
import json
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import simulate


def jpeg(size=(40, 60)):
    out = io.BytesIO()
    Image.new("RGB", size, "teal").save(out, "JPEG")
    return out.getvalue()


class Fake(BaseHTTPRequestHandler):
    calls = []
    status = 200

    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        Fake.calls.append((self.path, dict(self.headers), body))
        image = base64.b64encode(jpeg()).decode()
        if self.path.endswith("generateContent"):
            reply = {"candidates": [{"content": {"parts": [{"text": "ok"}, {"inlineData": {"data": image}}]}}],
                     "usageMetadata": {"promptTokenCount": 1000}}
        else:
            reply = {"data": [{"b64_json": image}], "usage": {
                "input_tokens": 1100, "input_tokens_details": {"image_tokens": 1000, "text_tokens": 100},
                "output_tokens": 1000}}
        data = json.dumps(reply).encode()
        self.send_response(Fake.status)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass


class SimulateTest(unittest.TestCase):
    def setUp(self):
        Fake.calls, Fake.status = [], 200
        self.server = HTTPServer(("127.0.0.1", 0), Fake)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        simulate.GEMINI_URL = simulate.OPENAI_URL = f"http://127.0.0.1:{self.server.server_port}/v1"
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        (self.root / "photos").mkdir()
        exif = Image.Exif()
        exif[0x0112] = 6
        exif[0x010F] = "SecretCamera"
        Image.new("RGB", (300, 200), "teal").save(self.root / "photos" / "ana.jpg", exif=exif)

    def run_cli(self, *extra):
        return simulate.main(["--photos", str(self.root / "photos"), "--results", str(self.root / "results"), *extra])

    def log(self):
        return simulate.load_log(self.root / "results")

    def test_dry_run_sends_nothing(self):
        self.assertEqual(self.run_cli(), 0)
        self.assertEqual(Fake.calls, [])

    def test_full_run_then_resume(self):
        self.assertEqual(self.run_cli("--run"), 0)
        self.assertEqual(len(Fake.calls), 15)
        self.assertTrue((self.root / "results" / "index.html").exists())
        costs = {e["model"]: e["cost"] for e in self.log()}
        self.assertAlmostEqual(costs["gemini-2.5-flash-image"], 0.0393)
        self.assertAlmostEqual(costs["gpt-image-2.6-sunburst"], 0.0385)
        self.assertEqual(self.run_cli("--run"), 0)
        self.assertEqual(len(Fake.calls), 15)

    def test_photo_is_rotated_and_stripped(self):
        photo, size = simulate.prepare_photo(self.root / "photos" / "ana.jpg")
        self.assertEqual(size, (200, 300))
        self.assertNotIn(b"SecretCamera", photo)

    def test_limit_applies_per_provider(self):
        self.assertEqual(self.run_cli("--run", "--limit", "0.1"), 1)
        spent = sum(e["cost"] for e in self.log() if e["model"].startswith("gemini"))
        self.assertLessEqual(spent, 0.1)
        self.assertEqual(sum("/images/edits" in c[0] for c in Fake.calls), 1)

    def test_rejected_key_stops_without_cost(self):
        Fake.status = 401
        self.assertEqual(self.run_cli("--run"), 1)
        self.assertEqual(len(Fake.calls), 2)
        self.assertEqual(sum(e["cost"] for e in self.log()), 0)


if __name__ == "__main__":
    unittest.main()
