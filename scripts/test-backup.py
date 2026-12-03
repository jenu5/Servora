from pathlib import Path
from tempfile import TemporaryDirectory
import sqlite3
from cryptography.exceptions import InvalidTag
from backup import AESGCM, backup, restore

with TemporaryDirectory() as tmp:
    folder = Path(tmp)
    db = sqlite3.connect(":memory:")
    for migration in sorted(Path("drizzle").glob("*.sql")):
        db.executescript(migration.read_text())
    db.execute("INSERT INTO customers(id,name,contact,email,phone,address,notes,bexio_id) VALUES('test','Testkunde','','','','','','test-id')")
    key = AESGCM(AESGCM.generate_key(bit_length=256))
    archive = folder / "backup.aes"
    backup("\n".join(db.iterdump()).encode(), key, archive)
    target = folder / "restored.sqlite"
    restore(archive, key, target)
    with sqlite3.connect(target) as restored:
        assert restored.execute("SELECT name FROM customers WHERE id='test'").fetchone() == ("Testkunde",)
    raw = archive.read_bytes()
    archive.write_bytes(raw[:-1] + bytes([raw[-1] ^ 1]))
    try:
        restore(archive, key, folder / "invalid.sqlite")
    except InvalidTag:
        assert not (folder / "invalid.sqlite").exists()
    else:
        raise AssertionError("Manipulierte Sicherung akzeptiert")
print("PASS Verschlüsselte Wiederherstellung und Manipulationserkennung")
