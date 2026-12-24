"""Apply the one-time workspace migration to an ignored local SQLite copy."""

from __future__ import annotations

import sqlite3
import sys
from pathlib import Path


WORKSPACE_COLUMNS = {
    "leads": "workspace_id",
    "company_analysis": "workspace_id",
    "outreach_plans": "workspace_id",
    "lead_scores": "workspace_id",
    "crm_sync_logs": "workspace_id",
    "activity_logs": "workspace_id",
    "crm_webhook_events": "workspace_id",
    "hubspot_import_runs": "workspace_id",
    "conversations": "workspace_id",
    "meeting_summaries": "workspace_id",
}


def column_names(connection: sqlite3.Connection, table: str) -> set[str]:
    return {row[1] for row in connection.execute(f"PRAGMA table_info({table})")}


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: python scripts/apply_sqlite_workspace_migration.py .local\\database-copy.db")
        return 2

    root = Path.cwd().resolve()
    local_root = (root / ".local").resolve()
    database_path = Path(sys.argv[1]).resolve()
    migration_path = root / "migrations" / "002_workspace_isolation.sqlite.sql"
    try:
        database_path.relative_to(local_root)
    except ValueError:
        print("Refusing to migrate a database outside this repository's .local directory.")
        return 2
    if not database_path.is_file() or not migration_path.is_file():
        print("The local database copy or migration file was not found.")
        return 2

    with sqlite3.connect(database_path) as connection:
        already_migrated = [
            f"{table}.{column}"
            for table, column in WORKSPACE_COLUMNS.items()
            if column in column_names(connection, table)
        ]
        if already_migrated:
            print("Refusing to reapply migration; workspace columns already exist: " + ", ".join(already_migrated))
            return 2
        missing_tables = [table for table in WORKSPACE_COLUMNS if not column_names(connection, table)]
        if missing_tables:
            print("Database is not the expected schema; missing tables: " + ", ".join(missing_tables))
            return 2
        connection.executescript(migration_path.read_text(encoding="utf-8"))
    print("Applied workspace migration to the isolated local copy.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
