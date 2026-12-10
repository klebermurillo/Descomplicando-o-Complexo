import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import sys
import time
from contextlib import contextmanager
from getpass import getpass
from http import HTTPStatus
from pathlib import Path
from socketserver import ThreadingMixIn
from urllib.parse import urlparse
from wsgiref.simple_server import WSGIServer, make_server


ROOT = Path(__file__).resolve().parent
DB = ROOT / "curso.db"
COURSE = json.loads((ROOT / "curso.json").read_text(encoding="utf-8"))
ITERATIONS = 600_000
SESSION_SECONDS = 12 * 60 * 60
LOGIN_ATTEMPTS = 5
LOGIN_WINDOW = 15 * 60
SITE_ORIGIN = os.environ.get("SITE_ORIGIN", "http://127.0.0.1:8000").rstrip("/")


@contextmanager
def connect():
    db = sqlite3.connect(DB, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    try:
        with db:
            yield db
    finally:
        db.close()


def password_hash(password):
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), ITERATIONS)
    return f"{ITERATIONS}${salt}${digest.hex()}"


def password_matches(password, stored):
    iterations, salt, digest = stored.split("$")
    actual = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), int(iterations))
    return hmac.compare_digest(actual.hex(), digest)


def valid_password(password):
    return isinstance(password, str) and 8 <= len(password) <= 256


def ensure_login_attempts(db):
    db.execute(
        "CREATE TABLE IF NOT EXISTS login_attempts ("
        "user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, "
        "attempts INTEGER NOT NULL, expires INTEGER NOT NULL)"
    )


def ensure_quiz_scores(db):
    db.execute(
        "CREATE TABLE IF NOT EXISTS quiz_scores ("
        "user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, "
        "module_id TEXT NOT NULL, correct INTEGER NOT NULL, total INTEGER NOT NULL, "
        "CHECK(total > 0 AND correct >= 0 AND correct <= total), PRIMARY KEY(user_id, module_id))"
    )


def setup():
    if DB.exists():
        sys.exit("O banco já existe. Para administrar contas, use o painel do site.")
    passwords = []
    for name in ("administrador", "aluna Vanessa"):
        password = getpass(f"Senha inicial para {name} (mínimo 8 caracteres): ")
        if not valid_password(password) or password != getpass("Confirme a senha: "):
            sys.exit("Senha inválida ou confirmação diferente. Nenhum banco foi criado.")
        passwords.append(password)
    with connect() as db:
        db.executescript("""
            CREATE TABLE users (
                id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
                password TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin', 'student')),
                must_change INTEGER NOT NULL DEFAULT 1
            );
            CREATE TABLE sessions (
                token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires INTEGER NOT NULL
            );
            CREATE TABLE access (
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                module_id TEXT NOT NULL, PRIMARY KEY(user_id, module_id)
            );
            CREATE TABLE progress (
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                module_id TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY(user_id, module_id)
            );
        """)
        db.executemany(
            "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
            [("Administrador", "quitzau.murillo@gmail.com", password_hash(passwords[0]), "admin"),
             ("Vanessa Reis", "vanessatech.reis@gmail.com", password_hash(passwords[1]), "student")],
        )
    os.chmod(DB, 0o600)
    print("Contas criadas. Inicie o site com: python3 app.py")


class Handler:
    def __init__(self, environ):
        self.path = environ.get("PATH_INFO", "")
        self.headers = {
            "Origin": environ.get("HTTP_ORIGIN", ""),
            "Authorization": environ.get("HTTP_AUTHORIZATION", ""),
            "X-Requested-With": environ.get("HTTP_X_REQUESTED_WITH", ""),
            "Content-Length": environ.get("CONTENT_LENGTH", ""),
        }
        self.rfile = environ["wsgi.input"]
        self.response = None

    def respond(self, status, data, content_type="application/json; charset=utf-8", headers=None):
        body = json.dumps(data, ensure_ascii=False).encode() if content_type.startswith("application/json") else data
        response_headers = [
            ("Cache-Control", "no-store"),
            ("X-Content-Type-Options", "nosniff"),
            ("Content-Security-Policy", "default-src 'self'; script-src 'self' blob:; style-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'"),
        ]
        if status != 204:
            response_headers.extend([("Content-Type", content_type), ("Content-Length", str(len(body)))])
        if self.headers.get("Origin") == SITE_ORIGIN:
            response_headers.extend([("Access-Control-Allow-Origin", SITE_ORIGIN), ("Vary", "Origin")])
        response_headers.extend((headers or {}).items())
        self.response = (f"{status} {HTTPStatus(status).phrase}", response_headers, [body])

    def error(self, status, message):
        self.respond(status, {"error": message})

    def current_user(self, db):
        authorization = self.headers.get("Authorization", "")
        if not authorization.startswith("Bearer "):
            return None
        token = authorization[7:]
        if not token or len(token) > 256:
            return None
        token_hash = hashlib.sha256(token.encode()).hexdigest()
        return db.execute(
            "SELECT users.*, sessions.token AS session_token FROM users JOIN sessions ON users.id = sessions.user_id "
            "WHERE sessions.token = ? AND sessions.expires > ?", (token_hash, int(time.time()))
        ).fetchone()

    def read_json(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length < 1 or length > 16384:
            raise ValueError("Requisição inválida.")
        data = json.loads(self.rfile.read(length))
        if not isinstance(data, dict):
            raise ValueError("Requisição inválida.")
        return data

    def origin_allowed(self):
        origin = self.headers.get("Origin")
        return not origin or origin == SITE_ORIGIN

    def do_OPTIONS(self):
        if not self.origin_allowed():
            self.error(403, "Origem não autorizada.")
            return
        self.respond(204, b"", "text/plain; charset=utf-8", {
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Authorization, Content-Type, X-Requested-With",
        })

    def do_GET(self):
        if not self.origin_allowed():
            self.error(403, "Origem não autorizada.")
            return
        path = urlparse(self.path).path
        static = {"/": ("index.html", "text/html; charset=utf-8"),
                  "/style.css": ("style.css", "text/css; charset=utf-8"),
                  "/pratica.js": ("pratica.js", "text/javascript; charset=utf-8"),
                  "/jspdf.umd.min.js": ("jspdf.umd.min.js", "text/javascript; charset=utf-8"),
                  "/app.js": ("app.js", "text/javascript; charset=utf-8"),
                  "/preview.js": ("preview.js", "text/javascript; charset=utf-8")}
        if path in static:
            filename, content_type = static[path]
            self.respond(200, (ROOT / "docs" / filename).read_bytes(), content_type)
            return
        with connect() as db:
            user = self.current_user(db)
            if not user:
                self.error(401, "Faça login para continuar.")
                return
            if path == "/api/me":
                self.respond(200, {"name": user["name"], "email": user["email"], "role": user["role"],
                                   "mustChange": bool(user["must_change"])})
                return
            if user["must_change"]:
                self.error(403, "Altere sua senha antes de continuar.")
                return
            if path == "/api/modules":
                ensure_quiz_scores(db)
                access = {r["module_id"] for r in db.execute("SELECT module_id FROM access WHERE user_id = ?", (user["id"],))}
                done = {r["module_id"] for r in db.execute("SELECT module_id FROM progress WHERE user_id = ? AND completed = 1", (user["id"],))}
                scores = {r["module_id"]: {"correct": r["correct"], "total": r["total"]} for r in db.execute(
                    "SELECT module_id, correct, total FROM quiz_scores WHERE user_id = ?", (user["id"],))}
                self.respond(200, [{"id": m["id"], "title": m["title"], "description": m["description"],
                                    "available": user["role"] == "admin" or m["id"] in access,
                                    "completed": m["id"] in done, "bestScore": scores.get(m["id"])} for m in COURSE])
                return
            if path == "/api/students" and user["role"] == "admin":
                students = [dict(r) for r in db.execute("SELECT id, name, email FROM users WHERE role = 'student' ORDER BY name")]
                for student in students:
                    student["modules"] = [r["module_id"] for r in db.execute(
                        "SELECT module_id FROM access WHERE user_id = ?", (student["id"],))]
                self.respond(200, students)
                return
            parts = path.strip("/").split("/")
            if len(parts) in (3, 4) and parts[:2] == ["api", "modules"]:
                module = next((m for m in COURSE if m["id"] == parts[2]), None)
                if not module:
                    self.error(404, "Módulo não encontrado.")
                    return
                if user["role"] != "admin" and not db.execute(
                    "SELECT 1 FROM access WHERE user_id = ? AND module_id = ?", (user["id"], module["id"])
                ).fetchone():
                    self.error(403, "Este módulo ainda não foi liberado para você.")
                    return
                if len(parts) == 3:
                    self.respond(200, {**module, "quiz": [
                        {"question": q["question"], "options": q["options"]} for q in module["quiz"]
                    ]})
                    return
                if parts[3] == "summary":
                    completed = db.execute("SELECT completed FROM progress WHERE user_id = ? AND module_id = ?",
                                           (user["id"], module["id"])).fetchone()
                    if not completed or not completed["completed"]:
                        self.error(403, "Conclua a atividade para baixar o resumo.")
                        return
                    text = f"Descomplicando o Complexo\n{module['title']}\n\n{module['summary']}\n"
                    self.respond(200, text.encode(), "text/plain; charset=utf-8",
                                 {"Content-Disposition": f'attachment; filename="resumo-{module["id"]}.txt"'})
                    return
            self.error(404, "Página não encontrada.")

    def do_POST(self):
        path = urlparse(self.path).path
        if not self.origin_allowed() or self.headers.get("X-Requested-With") != "curso":
            self.error(403, "Requisição não autorizada.")
            return
        try:
            data = self.read_json()
        except (ValueError, json.JSONDecodeError):
            self.error(400, "Dados inválidos.")
            return
        with connect() as db:
            if path == "/api/login":
                email, password = data.get("email"), data.get("password")
                if not isinstance(email, str) or len(email) > 254 or not isinstance(password, str) or len(password) > 256:
                    self.error(400, "Informe e-mail e senha válidos.")
                    return
                db.execute("BEGIN IMMEDIATE")
                ensure_login_attempts(db)
                user = db.execute("SELECT * FROM users WHERE email = ?", (email.strip().lower(),)).fetchone()
                now = int(time.time())
                attempts = db.execute("SELECT attempts, expires FROM login_attempts WHERE user_id = ?",
                                      (user["id"],)).fetchone() if user else None
                if attempts and attempts["expires"] > now and attempts["attempts"] >= LOGIN_ATTEMPTS:
                    self.error(429, "Muitas tentativas. Aguarde 15 minutos e tente novamente.")
                    return
                if not user or not password_matches(password, user["password"]):
                    if user:
                        count = attempts["attempts"] + 1 if attempts and attempts["expires"] > now else 1
                        expires = attempts["expires"] if attempts and attempts["expires"] > now else now + LOGIN_WINDOW
                        db.execute("INSERT OR REPLACE INTO login_attempts VALUES (?, ?, ?)", (user["id"], count, expires))
                        db.commit()
                    self.error(401, "E-mail ou senha incorretos.")
                    return
                token = secrets.token_urlsafe(32)
                db.execute("DELETE FROM login_attempts WHERE user_id = ?", (user["id"],))
                db.execute("DELETE FROM sessions WHERE expires <= ?", (now,))
                db.execute("INSERT INTO sessions VALUES (?, ?, ?)",
                           (hashlib.sha256(token.encode()).hexdigest(), user["id"], now + SESSION_SECONDS))
                db.commit()
                self.respond(200, {"token": token})
                return
            user = self.current_user(db)
            if not user:
                self.error(401, "Faça login para continuar.")
                return
            if path == "/api/logout":
                db.execute("DELETE FROM sessions WHERE token = ?", (user["session_token"],))
                db.commit()
                self.respond(200, {"ok": True})
                return
            if path == "/api/password":
                current, new = data.get("current"), data.get("password")
                if not isinstance(current, str) or len(current) > 256 or not password_matches(current, user["password"]):
                    self.error(400, "Senha atual incorreta.")
                    return
                if not valid_password(new):
                    self.error(400, "A nova senha deve ter entre 8 e 256 caracteres.")
                    return
                db.execute("UPDATE users SET password = ?, must_change = 0 WHERE id = ?", (password_hash(new), user["id"]))
                db.execute("DELETE FROM sessions WHERE user_id = ? AND token != ?", (user["id"], user["session_token"]))
                db.commit()
                self.respond(200, {"ok": True})
                return
            if user["must_change"]:
                self.error(403, "Altere sua senha antes de continuar.")
                return
            if path == "/api/students" and user["role"] == "admin":
                name, email, password = data.get("name"), data.get("email"), data.get("password")
                if not isinstance(name, str) or not name.strip() or len(name) > 100 or not isinstance(email, str) or "@" not in email or len(email) > 254 or not valid_password(password):
                    self.error(400, "Informe nome, e-mail e senha temporária válida.")
                    return
                try:
                    db.execute("INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, 'student')",
                               (name.strip(), email.strip().lower(), password_hash(password)))
                except sqlite3.IntegrityError:
                    self.error(409, "Já existe uma conta com este e-mail.")
                    return
                db.commit()
                self.respond(201, {"ok": True})
                return
            if path == "/api/access" and user["role"] == "admin":
                student_id, module_id, enabled = data.get("studentId"), data.get("moduleId"), data.get("enabled")
                if type(student_id) is not int or type(enabled) is not bool or not any(m["id"] == module_id for m in COURSE) or not db.execute(
                    "SELECT 1 FROM users WHERE id = ? AND role = 'student'", (student_id,)
                ).fetchone():
                    self.error(400, "Aluno ou módulo inválido.")
                    return
                if enabled:
                    db.execute("INSERT OR IGNORE INTO access VALUES (?, ?)", (student_id, module_id))
                else:
                    db.execute("DELETE FROM access WHERE user_id = ? AND module_id = ?", (student_id, module_id))
                db.commit()
                self.respond(200, {"ok": True})
                return
            if path == "/api/reset-password" and user["role"] == "admin":
                student_id, password = data.get("studentId"), data.get("password")
                if type(student_id) is not int or not valid_password(password):
                    self.error(400, "Aluno ou senha inválida.")
                    return
                result = db.execute("UPDATE users SET password = ?, must_change = 1 WHERE id = ? AND role = 'student'",
                                    (password_hash(password), student_id))
                if not result.rowcount:
                    self.error(404, "Aluno não encontrado.")
                    return
                db.execute("DELETE FROM sessions WHERE user_id = ?", (student_id,))
                ensure_login_attempts(db)
                db.execute("DELETE FROM login_attempts WHERE user_id = ?", (student_id,))
                db.commit()
                self.respond(200, {"ok": True})
                return
            parts = path.strip("/").split("/")
            if len(parts) == 4 and parts[:2] == ["api", "modules"] and parts[3] == "quiz":
                module = next((m for m in COURSE if m["id"] == parts[2]), None)
                if not module:
                    self.error(404, "Módulo não encontrado.")
                    return
                if user["role"] != "admin" and not db.execute(
                    "SELECT 1 FROM access WHERE user_id = ? AND module_id = ?", (user["id"], module["id"])
                ).fetchone():
                    self.error(403, "Este módulo ainda não foi liberado para você.")
                    return
                answers = data.get("answers")
                if not isinstance(answers, list) or len(answers) != len(module["quiz"]) or any(
                    type(answer) is not int or answer < 0 or answer >= len(q["options"])
                    for answer, q in zip(answers, module["quiz"])
                ):
                    self.error(400, "Responda a todas as perguntas.")
                    return
                results = [answer == q["answer"] for answer, q in zip(answers, module["quiz"])]
                correct, total = sum(results), len(results)
                passed = correct * 100 >= total * 80
                ensure_quiz_scores(db)
                db.execute(
                    "INSERT INTO quiz_scores (user_id, module_id, correct, total) VALUES (?, ?, ?, ?) "
                    "ON CONFLICT(user_id, module_id) DO UPDATE SET correct = excluded.correct, total = excluded.total "
                    "WHERE excluded.correct * quiz_scores.total > quiz_scores.correct * excluded.total",
                    (user["id"], module["id"], correct, total),
                )
                if passed:
                    db.execute("INSERT INTO progress VALUES (?, ?, 1) ON CONFLICT(user_id, module_id) DO UPDATE SET completed = 1",
                               (user["id"], module["id"]))
                best = db.execute("SELECT correct, total FROM quiz_scores WHERE user_id = ? AND module_id = ?",
                                  (user["id"], module["id"])).fetchone()
                db.commit()
                self.respond(200, {"results": results, "passed": passed,
                                   "score": {"correct": correct, "total": total},
                                   "bestScore": {"correct": best["correct"], "total": best["total"]},
                                   "explanations": [q["explanation"] for q in module["quiz"]]})
                return
            self.error(404, "Operação não encontrada.")


def application(environ, start_response):
    handler = Handler(environ)
    method = environ.get("REQUEST_METHOD", "")
    if not handler.origin_allowed():
        handler.error(403, "Origem não autorizada.")
    elif method == "OPTIONS":
        handler.do_OPTIONS()
    elif not DB.is_file() and handler.path.startswith("/api/"):
        handler.error(503, "O servidor ainda não foi configurado.")
    else:
        if method == "GET":
            handler.do_GET()
        elif method == "POST":
            handler.do_POST()
        else:
            handler.respond(405, {"error": "Método não permitido."}, headers={"Allow": "GET, POST, OPTIONS"})
    status, headers, body = handler.response
    start_response(status, headers)
    return body


class LocalServer(ThreadingMixIn, WSGIServer):
    daemon_threads = True


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "setup":
        setup()
    elif len(sys.argv) > 1:
        sys.exit("Uso: python3 app.py [setup]")
    elif not DB.exists():
        sys.exit("Execute primeiro: python3 app.py setup")
    else:
        print("Site disponível em http://127.0.0.1:8000", flush=True)
        make_server("127.0.0.1", 8000, application, server_class=LocalServer).serve_forever()
