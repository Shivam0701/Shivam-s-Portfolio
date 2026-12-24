"""API tests, run once against SQLite and once against MongoDB (in-memory mongomock), with the LLM disabled
(which exercises SHIRA's honest fallback)."""

from __future__ import annotations

import json
import os
import tempfile

import mongomock
import pytest

_tmp = tempfile.mkdtemp()
os.environ.update(
    DATABASE_URL=f"sqlite:///{_tmp}/test.db".replace("\\", "/"),
    MONGODB_URI="",
    ADMIN_USERNAME="admin",
    ADMIN_PASSWORD="correct horse battery",
    ADMIN_PASSWORD_HASH="",
    GOOGLE_CLIENT_ID="test-client.apps.googleusercontent.com",
    ADMIN_EMAILS="Owner@Example.com",
    JWT_SECRET="test-secret-test-secret-test-secret-123",
    LLM_PROVIDER="none",
    EMBEDDING_MODEL="",
    WHISPER_MODEL="",
    PIPER_MODEL_PATH="",
    CHAT_RATE_LIMIT_PER_MINUTE="100",
)

from fastapi.testclient import TestClient  # noqa: E402

from app.ai import retrieval  # noqa: E402
from app.main import app  # noqa: E402
from app.store import set_store  # noqa: E402
from app.store.mongo import MongoStore  # noqa: E402
from app.store.sql import SqlStore  # noqa: E402


@pytest.fixture(scope="module", params=["sqlite", "mongodb"])
def client(request):
    if request.param == "mongodb":
        set_store(MongoStore(client=mongomock.MongoClient(tz_aware=True), db_name="test"))
    else:
        set_store(SqlStore())
    retrieval._cache.clear()
    from app.routers import admin as admin_router

    admin_router.login_limiter._hits.clear()
    with TestClient(app) as c:
        yield c
    set_store(None)


@pytest.fixture(scope="module")
def token(client):
    r = client.post("/api/admin/login", json={"username": "admin", "password": "correct horse battery"})
    assert r.status_code == 200
    return r.json()["token"]


def chat(client, message: str) -> tuple[dict, str]:
    r = client.post("/api/shira/chat", json={"message": message, "session_id": "t"})
    assert r.status_code == 200
    events = [json.loads(line[5:]) for line in r.text.split("\n\n") if line.startswith("data:")]
    meta = next(e for e in events if e["type"] == "meta")
    text = "".join(e["text"] for e in events if e["type"] == "token")
    return meta, text


def test_health_and_content(client):
    assert client.get("/api/health").json() == {"status": "ok"}
    c = client.get("/api/content").json()
    assert c["profile"]["name"] == "Shivam Raj"
    assert any(e["company"] == "Innthink Technology" for e in c["experience"])


def test_capabilities_without_llm(client):
    caps = client.get("/api/capabilities").json()
    assert caps["llm"] is False and caps["stt"] is False and caps["tts"] is False


def test_admin_requires_auth(client):
    assert client.get("/api/admin/content").status_code == 401
    assert client.put("/api/admin/content/profile", json={}).status_code == 401
    bad = client.get("/api/admin/content", headers={"Authorization": "Bearer nope"})
    assert bad.status_code == 401


def test_login_rejects_wrong_password(client):
    r = client.post("/api/admin/login", json={"username": "admin", "password": "wrong"})
    assert r.status_code == 401


def test_update_section_validates_and_reindexes(client, token):
    h = {"Authorization": f"Bearer {token}"}
    content = client.get("/api/admin/content", headers=h).json()
    certs = content["certifications"] + [{"id": "test-cert", "title": "Zebra Database Tuning", "issuer": "Test Org", "period": "", "url": ""}]
    r = client.put("/api/admin/content/certifications", json=certs, headers=h)
    assert r.status_code == 200
    # invalid: bad slug and bad URL
    bad = client.put("/api/admin/content/certifications", json=[{"id": "Bad Id", "title": "x", "issuer": "y", "url": "notaurl"}], headers=h)
    assert bad.status_code == 422
    # the reindex ran in the background task → SHIRA can now find the new fact
    meta, text = chat(client, "Does he have the Zebra Database Tuning certification?")
    assert meta["mode"] == "fallback"
    assert "Zebra Database Tuning" in text
    client.post("/api/admin/content/certifications/reset", headers=h)


def test_shira_grounded_fallback(client):
    meta, text = chat(client, "Which company does he work at as an Associate Database Administrator?")
    assert meta["mode"] == "fallback"  # no LLM configured → quotes verified data
    assert "Innthink Technology" in text


def test_shira_refuses_off_topic(client):
    meta, text = chat(client, "What is the capital of France?")
    assert meta["mode"] == "refusal"
    assert "only help with questions about Shivam" in text


def test_shira_greeting(client):
    meta, _ = chat(client, "hello")
    assert meta["mode"] == "greeting"


def test_knowledge_docs_and_analytics(client, token):
    h = {"Authorization": f"Bearer {token}"}
    r = client.post("/api/admin/knowledge", json={"title": "Hobbies", "body": "Shivam enjoys chess and long-distance cycling."}, headers=h)
    assert r.status_code == 201
    doc_id = r.json()["id"]
    _, text = chat(client, "Does he play chess?")
    assert "chess" in text
    assert client.delete(f"/api/admin/knowledge/{doc_id}", headers=h).status_code == 204
    a = client.get("/api/admin/analytics", headers=h).json()
    assert a["total"] >= 3 and "refusal" in a["modes"]


def test_resume_upload(client, token):
    h = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/resume").status_code == 404
    bad = client.post("/api/admin/resume", files={"file": ("x.pdf", b"not a pdf", "application/pdf")}, headers=h)
    assert bad.status_code == 415
    ok = client.post("/api/admin/resume", files={"file": ("cv.pdf", b"%PDF-1.4 test", "application/pdf")}, headers=h)
    assert ok.status_code == 200
    r = client.get("/api/resume?download=1")
    assert r.status_code == 200 and r.headers["content-disposition"].startswith("attachment")
    assert client.get("/api/capabilities").json()["resume"] is True


def test_auth_config(client):
    cfg = client.get("/api/admin/auth-config").json()
    assert cfg == {"password": True, "google_client_id": "test-client.apps.googleusercontent.com", "google_missing": []}


def test_auth_config_reports_missing_google_keys(client, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "admin_emails", "")
    cfg = client.get("/api/admin/auth-config").json()
    assert cfg["google_client_id"] is None and cfg["google_missing"] == ["ADMIN_EMAILS"]


def test_google_login_allowlist(client, monkeypatch):
    from google.oauth2 import id_token

    def fake_verify(token, request, audience):
        assert audience == "test-client.apps.googleusercontent.com"
        if token.startswith("bad"):
            raise ValueError("invalid signature")
        email = "owner@example.com" if token.startswith("owner") else "stranger@example.com"
        return {"iss": "https://accounts.google.com", "email": email, "email_verified": True}

    monkeypatch.setattr(id_token, "verify_oauth2_token", fake_verify)
    ok = client.post("/api/admin/google", json={"credential": "owner-token-xxxxxxxxxxxxxxxx"})
    assert ok.status_code == 200
    me = client.get("/api/admin/me", headers={"Authorization": f"Bearer {ok.json()['token']}"}).json()
    assert me == {"username": "owner@example.com"}
    assert client.post("/api/admin/google", json={"credential": "stranger-token-xxxxxxxxxxxxx"}).status_code == 403
    assert client.post("/api/admin/google", json={"credential": "bad-token-xxxxxxxxxxxxxxxxxx"}).status_code == 403


def chat_lang(client, message: str, language: str = "auto") -> tuple[dict, str]:
    r = client.post("/api/shira/chat", json={"message": message, "session_id": "t", "language": language})
    assert r.status_code == 200
    events = [json.loads(line[5:]) for line in r.text.split("\n\n") if line.startswith("data:")]
    meta = next(e for e in events if e["type"] == "meta")
    return meta, "".join(e["text"] for e in events if e["type"] == "token")


def test_hinglish_detection():
    from app.ai.language import is_hinglish

    assert is_hinglish("shivam kaha kaam karta h")
    assert is_hinglish("uski cgpa?")
    assert is_hinglish("namaste")
    assert not is_hinglish("Tell me about his main skills")
    assert not is_hinglish("Which company does he work at?")


def test_hinglish_replies(client):
    meta, text = chat_lang(client, "shivam abhi kaha kaam karta hai")
    assert meta["lang"] == "hinglish" and meta["mode"] == "fallback"
    assert text.startswith("Abhi mera language model") and "Innthink Technology" in text  # Hinglish question still finds English facts
    meta, text = chat_lang(client, "mujhe ek joke sunao yaar")
    assert meta["mode"] == "refusal" and text.startswith("Main sirf Shivam")
    meta, text = chat_lang(client, "namaste")
    assert meta["mode"] == "greeting" and text.startswith("Namaste")
    meta, _ = chat_lang(client, "Where did he study?", language="hinglish")  # forced Hinglish
    assert meta["lang"] == "hinglish"
    meta, _ = chat_lang(client, "uski padhai kaha hui", language="en")  # forced English
    assert meta["lang"] == "en"


def test_overview_questions_find_profile(client):
    from app.ai.retrieval import is_overview, search

    for q in ["who is shivam", "who is shovam?", "tell me about him", "shivam kaun hai", "Shivam kaun hai bhai", "shivam ke bare me kuch batao na"]:
        assert is_overview(q), q
        assert [h.title for h in search(q)][:2] == ["Profile", "About Shivam"], q
    for q in ["What are his skills?", "Is Shivam good at cooking?", "who are you"]:
        assert not is_overview(q), q
    meta, text = chat_lang(client, "who is shovam")
    assert meta["mode"] == "fallback" and "Database Administrator" in text


QUESTION_BANK = [
    ("What is his educational background?", "Education: B.Tech"),
    ("What's his qualification?", "Education"),
    ("uski padhai kaha hui", "Education"),
    ("Who is his employer?", "Innthink"),
    ("Where did he intern?", "Techybex"),
    ("abhi kaha job karta hai", "Innthink"),
    ("What is his tech stack?", "Skills"),
    ("Which databases has he worked with?", "Skills: Databases"),
    ("kya use python aata hai", "Skills: Programming"),
    ("Tell me about Company DBA AI", "Project: Company DBA AI"),
    ("What projects has he built?", "Projects overview"),
    ("usne kya kya banaya hai", "Project"),
    ("What courses has he done?", "Certifications"),
    ("How can I contact him?", "Contact"),
    ("Where does he live?", "Profile"),
    ("Has he worked with Always On?", "Database Administration"),
]


@pytest.mark.parametrize("question,expected", QUESTION_BANK)
def test_question_bank_finds_the_right_facts(client, question, expected):
    from app.ai.retrieval import retrieve

    hits, kind = retrieve(question)
    assert kind == "topic", (question, kind)
    assert expected in hits[0].title or any(expected in h.title for h in hits[:3]), (question, [h.title for h in hits])


def test_unknown_personal_and_off_topic_questions(client):
    from app.ai.retrieval import retrieve

    assert retrieve("Is he married?")[1] == "person"  # about Shivam → model says plainly it isn't known
    assert retrieve("Write me a poem")[1] == "none"
    assert retrieve("What is the capital of France?")[1] == "none"
    meta, text = chat_lang(client, "Is he married?")  # model down in tests → honest "no information", not a profile dump
    assert meta["mode"] == "refusal" and text.startswith("I don't have verified information")
    meta, text = chat_lang(client, "What is his educational background?")
    assert meta["mode"] == "fallback" and "Lovely Professional University" in text
