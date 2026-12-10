"""Check or add the PR #9 columns on an existing disposable SQLite copy."""
import argparse
from pathlib import Path
import sqlite3

COLUMNS = {
    "crm_source": "VARCHAR(50)",
    "crm_status": "VARCHAR(50)",
    "last_synced_at": "DATETIME",
}


def migrate(path: Path, apply: bool) -> list[str]:
    mode = "rw" if apply else "ro"
    uri = path.resolve(strict=True).as_uri() + "?mode=" + mode
    db = sqlite3.connect(uri, uri=True, timeout=5)
    try:
        with db:
            if apply:
                db.execute("BEGIN IMMEDIATE")
            columns = {row[1] for row in db.execute("PRAGMA table_info(leads)")}
            if not columns:
                raise ValueError("Expected an existing leads table.")
            missing = [name for name in COLUMNS if name not in columns]
            if apply:
                for name in missing:
                    db.execute(f'ALTER TABLE leads ADD COLUMN "{name}" {COLUMNS[name]}')
            return missing
    finally:
        db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database", type=Path)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    try:
        missing = migrate(args.database, args.apply)
    except (OSError, sqlite3.Error, ValueError) as exc:
        parser.exit(1, f"{exc}\n")
    if missing:
        print(("Added: " if args.apply else "Missing (no changes made): ") + ", ".join(missing))
    else:
        print("All three columns already exist; no changes made.")
