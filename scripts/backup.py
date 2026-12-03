"""Encrypted SERVORA backups. Run daily with the timer on the backup host."""
import argparse
import base64
import os
from pathlib import Path
import sqlite3
import subprocess
import tempfile
import sys
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.parse import urlsplit
from datetime import datetime, timezone
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

MAGIC = b"SERVORA-D1-v1\0"

def restore(package, key, target):
    raw = package.read_bytes()
    if not raw.startswith(MAGIC):
        raise ValueError("Unbekanntes Sicherungsformat")
    start = len(MAGIC)
    sql = key.decrypt(raw[start:start+12], raw[start+12:], MAGIC).decode()
    with tempfile.TemporaryDirectory(dir=target.parent) as folder:
        temp = Path(folder) / "restore.sqlite"
        db = sqlite3.connect(temp)
        try:
            db.executescript(sql)
            if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)] or db.execute("PRAGMA foreign_key_check").fetchone():
                raise ValueError("Integritätsprüfung fehlgeschlagen")
            for table in ["customers", "machines", "jobs", "documents"]:
                db.execute("SELECT id FROM " + table + " LIMIT 1")
        finally:
            db.close()
        os.link(temp, target)

def backup(sql, key, output):
    nonce = os.urandom(12)
    with tempfile.TemporaryDirectory(dir=output.parent) as folder:
        encrypted = Path(folder) / "sealed"
        encrypted.write_bytes(MAGIC + nonce + key.encrypt(nonce, sql, MAGIC))
        restore(encrypted, key, Path(folder) / "verified.sqlite")
        os.link(encrypted, output)

def report_result(outcome):
    """Optionally report this run to the existing CRM without sending backup data."""
    url = os.environ.get("SERVORA_BACKUP_STATUS_URL")
    token = os.environ.get("SERVORA_BACKUP_STATUS_KEY")
    if not url or not token:
        return
    try:
        parts = urlsplit(url)
        if parts.scheme != "https" or parts.path != "/api/backup-status" or parts.username or parts.query:
            raise ValueError("Invalid status URL")
        class NoRedirect(HTTPRedirectHandler):
            def redirect_request(self, *args):
                return None
        req = Request(url, data=b"", headers={"X-Backup-Key": token, "X-Backup-Outcome": outcome})
        with build_opener(NoRedirect()).open(req, timeout=10) as response:
            if response.status != 200 or not response.headers.get("Content-Type", "").startswith("application/json"):
                raise ValueError("Unexpected acknowledgement")
    except Exception:
        print("Sicherungsstatus konnte nicht an SERVORA übermittelt werden.", file=sys.stderr)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["backup", "restore"])
    parser.add_argument("path", type=Path, help="Backup-Verzeichnis oder verschlüsseltes Archiv")
    parser.add_argument("--target", type=Path, help="Neue lokale SQLite-Datei für Wiederherstellung")
    args = parser.parse_args()
    os.umask(0o077)
    try:
        key = AESGCM(base64.b64decode(os.environ["SERVORA_BACKUP_KEY"], validate=True))
        if args.action == "restore":
            if not args.target:
                parser.error("--target fehlt")
            restore(args.path, key, args.target)
        else:
            with tempfile.TemporaryDirectory() as directory:
                dump = Path(directory) / "export.sql"
                subprocess.run(["wrangler", "d1", "export", os.environ["SERVORA_D1_DATABASE"], "--remote", "--output", str(dump)], check=True)
                name = datetime.now(timezone.utc).strftime("servora-%Y%m%dT%H%M%S%fZ.aes")
                backup(dump.read_bytes(), key, args.path / name)
    except Exception:
        if args.action == "backup":
            report_result("Fehler")
        raise
    if args.action == "backup":
        report_result("OK")
