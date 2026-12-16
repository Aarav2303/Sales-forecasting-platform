from local_preview import LOCAL_PREVIEW_DATABASE_URL, local_preview_database_url, local_preview_enabled


def test_local_preview_requires_an_explicit_flag(monkeypatch):
    monkeypatch.delenv("SALESGENIE_LOCAL_PREVIEW", raising=False)
    assert local_preview_enabled() is False


def test_local_preview_accepts_common_explicit_values(monkeypatch):
    for value in ("1", "true", "yes", "TRUE"):
        monkeypatch.setenv("SALESGENIE_LOCAL_PREVIEW", value)
        assert local_preview_enabled() is True

    monkeypatch.setenv("SALESGENIE_LOCAL_PREVIEW", "0")
    assert local_preview_enabled() is False


def test_local_preview_allows_only_sqlite_database_overrides(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "sqlite:///./.local/integrated.db")
    assert local_preview_database_url() == "sqlite:///./.local/integrated.db"

    monkeypatch.setenv("DATABASE_URL", "postgresql://example.invalid/shared")
    assert local_preview_database_url() == LOCAL_PREVIEW_DATABASE_URL
