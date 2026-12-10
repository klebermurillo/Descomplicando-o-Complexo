import json
import hashlib
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from wsgiref.simple_server import make_server
from wsgiref.util import setup_testing_defaults
from wsgiref.validate import validator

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
        cls.server = make_server("127.0.0.1", 0, validator(app.application), server_class=app.LocalServer)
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
        self.assertEqual(self.request("/api/modules/01-web/quiz", {"answers": [0, 0, 1, 0]}, student)[0], 400)
        status, result = self.request("/api/modules/01-web/quiz", {"answers": [1, 1, 1, 0, 1]}, student)
        self.assertEqual(status, 200)
        self.assertFalse(result["passed"])
        self.assertEqual(result["score"], {"correct": 3, "total": 5})
        self.assertEqual(result["bestScore"], {"correct": 3, "total": 5})
        self.assertEqual(self.request("/api/modules/01-web/summary", token=student)[0], 403)
        status, result = self.request("/api/modules/01-web/quiz", {"answers": [1, 0, 1, 0, 1]}, student)
        self.assertTrue(result["passed"])
        self.assertEqual(result["score"], {"correct": 4, "total": 5})
        self.assertEqual(self.request("/api/modules/01-web/summary", token=student)[0], 200)
        status, result = self.request("/api/modules/01-web/quiz", {"answers": [1, 1, 0, 1, 0]}, student)
        self.assertFalse(result["passed"])
        self.assertEqual(result["score"], {"correct": 0, "total": 5})
        self.assertEqual(result["bestScore"], {"correct": 4, "total": 5})
        self.assertEqual(self.request("/api/modules/01-web/summary", token=student)[0], 200)
        status, result = self.request("/api/modules/01-web/quiz", {"answers": [0, 0, 1, 0, 1]}, student)
        self.assertEqual(result["bestScore"], {"correct": 5, "total": 5})
        student_modules = self.request("/api/modules", token=student)[1]
        self.assertEqual(student_modules[0]["bestScore"], {"correct": 5, "total": 5})
        self.assertIsNone(self.request("/api/modules", token=admin)[1][0]["bestScore"])
        self.assertEqual(self.request("/api/access", {"studentId": 2, "moduleId": "01-web", "enabled": False}, admin)[0], 200)
        self.assertEqual(self.request("/api/modules/01-web/summary", token=student)[0], 403)
        self.assertEqual(self.request("/api/modules/01-web/quiz", {"answers": [0, 0, 1, 0, 1]}, student)[0], 403)
        self.assertEqual(self.request("/api/access", {"studentId": 2, "moduleId": "01-web", "enabled": True}, admin)[0], 200)
        self.assertEqual(self.request("/api/modules", token=student)[1][0]["bestScore"], {"correct": 5, "total": 5})
        self.assertEqual(self.request("/api/modules/01-web/summary", token=student)[0], 200)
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

    def test_practice_script_is_served_locally(self):
        status, content = self.request("/pratica.js")
        self.assertEqual(status, 200)
        self.assertIn(b"const PRACTICAS", content)

    def test_pdf_library_is_served_locally(self):
        status, content = self.request("/jspdf.umd.min.js")
        self.assertEqual(status, 200)
        self.assertIn(b"jsPDF", content)

    def test_quizzes_allow_passing_with_one_wrong_answer(self):
        for module in app.COURSE:
            with self.subTest(module=module["id"]):
                self.assertEqual(len(module["quiz"]), 5)
                for question in module["quiz"]:
                    self.assertGreaterEqual(len(question["options"]), 2)
                    self.assertIn(question["answer"], range(len(question["options"])))

    def test_login_rate_limit_and_expiry(self):
        with app.connect() as db:
            db.execute("INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
                       ("Teste", "teste@example.org", app.password_hash("Inicial3"), "student"))
        with ThreadPoolExecutor(max_workers=7) as pool:
            statuses = list(pool.map(lambda _: self.request("/api/login", {
                "email": "teste@example.org", "password": "incorreta"
            })[0], range(7)))
        self.assertEqual(statuses.count(401), 5)
        self.assertEqual(statuses.count(429), 2)
        self.assertEqual(self.request("/api/login", {"email": "teste@example.org", "password": "Inicial3"})[0], 429)
        with app.connect() as db:
            db.execute("UPDATE login_attempts SET expires = 0 WHERE user_id = "
                       "(SELECT id FROM users WHERE email = ?)", ("teste@example.org",))
        self.assertEqual(self.request("/api/login", {"email": "teste@example.org", "password": "Inicial3"})[0], 200)
        with app.connect() as db:
            self.assertIsNone(db.execute("SELECT 1 FROM login_attempts WHERE user_id = "
                                         "(SELECT id FROM users WHERE email = ?)", ("teste@example.org",)).fetchone())

    def test_unconfigured_wsgi_does_not_create_database(self):
        missing_db = Path(self.temp.name) / "missing.db"
        environ = {"wsgi.input": BytesIO(), "PATH_INFO": "/api/me", "SCRIPT_NAME": "", "QUERY_STRING": ""}
        setup_testing_defaults(environ)
        status = []
        with patch.object(app, "DB", missing_db):
            response = validator(app.application)(environ, lambda code, headers: status.append(code))
            try:
                body = b"".join(response)
            finally:
                response.close()
        self.assertTrue(status[0].startswith("503 "))
        self.assertIn("não foi configurado", json.loads(body)["error"])
        self.assertFalse(missing_db.exists())

    def test_existing_session_can_reset_password_after_upgrade(self):
        legacy_db = Path(self.temp.name) / "legacy.db"
        token = "existing-session"
        with patch.object(app, "DB", legacy_db):
            with patch.object(app, "getpass", side_effect=["Inicial1", "Inicial1", "Inicial2", "Inicial2"]):
                app.setup()
            with app.connect() as db:
                db.execute("UPDATE users SET must_change = 0 WHERE id = 1")
                db.execute("INSERT INTO sessions VALUES (?, 1, ?)",
                           (hashlib.sha256(token.encode()).hexdigest(), int(app.time.time()) + 600))
            self.assertEqual(self.request("/api/reset-password", {"studentId": 2, "password": "Temporaria1"}, token)[0], 200)

    def test_existing_progress_and_new_module_access(self):
        upgraded_db = Path(self.temp.name) / "upgraded.db"
        with patch.object(app, "DB", upgraded_db):
            with patch.object(app, "getpass", side_effect=["Inicial1", "Inicial1", "Inicial2", "Inicial2"]):
                app.setup()
            with app.connect() as db:
                db.execute("UPDATE users SET must_change = 0")
                db.execute("INSERT INTO access VALUES (2, '01-web')")
                db.execute("INSERT INTO progress VALUES (2, '01-web', 1)")
            admin = self.request("/api/login", {"email": "quitzau.murillo@gmail.com", "password": "Inicial1"})[1]["token"]
            student = self.request("/api/login", {"email": "vanessatech.reis@gmail.com", "password": "Inicial2"})[1]["token"]
            modules = self.request("/api/modules", token=student)[1]
            original = next(module for module in modules if module["id"] == "01-web")
            added = next(module for module in modules if module["id"] == "14-painel-tv")
            self.assertTrue(original["available"] and original["completed"])
            self.assertIsNone(original["bestScore"])
            self.assertFalse(added["available"])
            self.assertEqual(self.request("/api/modules/14-painel-tv", token=student)[0], 403)
            self.assertEqual(self.request("/api/access", {
                "studentId": 2, "moduleId": "14-painel-tv", "enabled": True
            }, admin)[0], 200)
            self.assertEqual(self.request("/api/modules/14-painel-tv/summary", token=student)[0], 403)
            result = self.request("/api/modules/14-painel-tv/quiz", {"answers": [0, 0, 0, 0, 0]}, student)
            self.assertTrue(result[1]["passed"])
            self.assertEqual(self.request("/api/modules/14-painel-tv/summary", token=student)[0], 200)


if __name__ == "__main__":
    unittest.main()
