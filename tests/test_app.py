import json
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import app


class CourseApiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.db_patch = patch.object(app, "DB", Path(cls.temp.name) / "test.db")
        cls.rounds_patch = patch.object(app, "ITERATIONS", 1_000)
        cls.db_patch.start()
        cls.rounds_patch.start()
        with patch.object(app, "getpass", side_effect=["Inicial1", "Inicial1", "Inicial2", "Inicial2"]):
            app.setup()
        cls.server = app.ThreadingHTTPServer(("127.0.0.1", 0), app.Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f"http://127.0.0.1:{cls.server.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()
        cls.rounds_patch.stop()
        cls.db_patch.stop()
        cls.temp.cleanup()

    def request(self, path, data=None, token=None, origin=None):
        headers = {}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        if origin:
            headers["Origin"] = origin
        if data is not None:
            headers.update({"Content-Type": "application/json", "X-Requested-With": "curso"})
        request = Request(self.base + path, json.dumps(data).encode() if data is not None else None, headers)
        try:
            response = urlopen(request)
        except HTTPError as error:
            response = error
        with response:
            body = response.read()
            return response.status, json.loads(body) if response.headers["Content-Type"].startswith("application/json") else body

    def test_release_quiz_and_revocation(self):
        status, admin = self.request("/api/login", {"email": "quitzau.murillo@gmail.com", "password": "Inicial1"})
        self.assertEqual(status, 200)
        admin = admin["token"]
        self.assertEqual(self.request("/api/modules", token=admin)[0], 403)
        self.assertEqual(self.request("/api/password", {"current": "Inicial1", "password": "AdminNova1"}, admin)[0], 200)

        status, student = self.request("/api/login", {"email": "Vanessatech.reis@gmail.com", "password": "Inicial2"})
        self.assertEqual(status, 200)
        student = student["token"]
        self.assertEqual(self.request("/api/password", {"current": "Inicial2", "password": "AlunaNova1"}, student)[0], 200)
        self.assertEqual(self.request("/api/students", token=student)[0], 404)
        self.assertEqual(self.request("/api/modules/01-web", token=student)[0], 403)
        self.assertEqual(self.request("/api/access", {"studentId": 2, "moduleId": "01-web", "enabled": True}, admin)[0], 200)
        status, module = self.request("/api/modules/01-web", token=student)
        self.assertEqual(status, 200)
        self.assertNotIn("answer", module["quiz"][0])
        self.assertEqual(self.request("/api/modules/01-web/summary", token=student)[0], 403)
        self.assertEqual(self.request("/api/modules/01-web/quiz", {"answers": [1, 0, 1]}, student)[1]["passed"], False)
        self.assertEqual(self.request("/api/modules/01-web/quiz", {"answers": [0, 0, 1]}, student)[1]["passed"], True)
        self.assertEqual(self.request("/api/modules/01-web/summary", token=student)[0], 200)
        self.assertEqual(self.request("/api/access", {"studentId": 2, "moduleId": "01-web", "enabled": False}, admin)[0], 200)
        self.assertEqual(self.request("/api/modules/01-web/summary", token=student)[0], 403)
        self.assertEqual(self.request("/api/modules/01-web/quiz", {"answers": [0, 0, 1]}, student)[0], 403)
        self.assertEqual(self.request("/api/reset-password", {"studentId": 2, "password": "Temporaria1"}, admin)[0], 200)
        self.assertEqual(self.request("/api/me", token=student)[0], 401)
        self.assertEqual(self.request("/api/login", {"email": "vanessatech.reis@gmail.com", "password": "AlunaNova1"})[0], 401)

    def test_rejects_foreign_origin_and_invalid_authentication(self):
        self.assertEqual(self.request("/api/login", {"email": "none", "password": "wrong"}, origin="https://outro.example")[0], 403)
        self.assertEqual(self.request("/api/me", token="not-a-session")[0], 401)

    def test_allowed_site_can_make_cross_origin_requests(self):
        origin = "https://escola.example"
        request = Request(self.base + "/api/login", method="OPTIONS", headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,x-requested-with",
        })
        with patch.object(app, "SITE_ORIGIN", origin), urlopen(request) as response:
            self.assertEqual(response.status, 204)
            self.assertEqual(response.headers["Access-Control-Allow-Origin"], origin)
            self.assertIn("Content-Type", response.headers["Access-Control-Allow-Headers"])


if __name__ == "__main__":
    unittest.main()
