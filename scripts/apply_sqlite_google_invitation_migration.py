"""Apply the invitation-binding migration to an ignored local SQLite copy."""

from __future__ import annotations

import sqlite3
import sys
from pathlib import Path


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: python scripts/apply_sqlite_google_invitation_migration.py .local\\database-copy.db")
        return 2

    root = Path.cwd().resolve()
    local_root = (root / ".local").resolve()
    database_path = Path(sys.argv[1]).resolve()
    migration_path = root / "migrations" / "003_google_email_invitation_bindings.sqlite.sql"
    try:
        database_path.relative_to(local_root)
    except ValueError:
        print("Refusing to migrate a database outside this repository's .local directory.")
        return 2
    if not database_path.is_file() or not migration_path.is_file():
        print("The local database copy or migration file was not found.")
        return 2

    with sqlite3.connect(database_path) as connection:
        exists = connection.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'google_email_invitation_bindings'"
        ).fetchone()
        if exists:
            print("Refusing to reapply migration; invitation-binding table already exists.")
            return 2
        connection.executescript(migration_path.read_text(encoding="utf-8"))
    print("Applied Google invitation-binding migration to the isolated local copy.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
