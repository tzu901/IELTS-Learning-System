import base64
import json
import sqlite3
import tempfile
import unittest
from unittest.mock import patch
from contextlib import closing
from pathlib import Path
from types import SimpleNamespace

from study_server import Conflict, connect, initialize, restore, save, snapshot
from study_http import request


class StorageTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "study.sqlite"
        initialize(self.path)
        self.server = SimpleNamespace(server_port=8765, db_path=self.path)
        self.entry = {"id": "practice", "kind": "writing", "date": "2026-11-28",
                      "data": {"text": "繁體中文 and English"}}

    def test_round_trip_and_stale_update(self):
        with closing(connect(self.path)) as db, db:
            created = save(db, self.entry)
            db.commit()
            self.assertEqual(snapshot(db)["records"][0]["data"], self.entry["data"])
            self.assertRaises(Conflict, save, db, self.entry)
            updated = save(db, self.entry | {"expected": created["record"]["rev"]})
            self.assertGreater(updated["generation"], created["generation"])

    def test_restore_validates_all_rows_and_preserves_previous_state(self):
        with closing(connect(self.path)) as db, db:
            created = save(db, self.entry)
            db.commit()
            previous = snapshot(db)
            entry = {"id": "new", "kind": "writing", "date": "2026-11-28", "data": {"text": "A replacement."}}
            self.assertRaises(ValueError, restore, db, {"expected": created["generation"],
                "backup": previous | {"records": [entry, entry]}}, self.path)
            self.assertEqual(snapshot(db), previous)
            self.assertRaises(Conflict, restore, db, {"expected": 0,
                "backup": previous | {"records": [entry]}}, self.path)
            result = restore(db, {"expected": created["generation"],
                "backup": previous | {"records": [entry]}}, self.path)
            self.assertEqual(result["records"][0]["id"], "new")
            self.assertGreater(result["generation"], previous["generation"])
            saved = next((self.path.parent / "backups").glob("before-restore-*.sqlite"))
            with closing(connect(saved)) as before:
                self.assertEqual(snapshot(before), previous)

    def test_migrate_version_one_record(self):
        path = self.path.parent / "legacy.sqlite"
        with closing(sqlite3.connect(path)) as db, db:
            db.execute("CREATE TABLE records (id TEXT PRIMARY KEY, kind TEXT, date TEXT, data TEXT)")
            db.execute("INSERT INTO records VALUES(?,?,?,?)", ("old", "writing", "2026-11-28", '{"text":"Saved draft"}'))
            db.execute("PRAGMA user_version=1")
        initialize(path)
        with closing(connect(path)) as db, db:
            old = snapshot(db)["records"][0]
            updated = save(db, old | {"expected": old["rev"], "data":{"text":"Edited draft"}})
            self.assertEqual(old["data"]["text"], "Saved draft")
            self.assertGreater(updated["record"]["rev"], old["rev"])

    def test_recording_bytes_round_trip_through_native_backup_and_legacy_export(self):
        audio = bytes(range(256)) * 1024
        recording = "data:audio/webm;codecs=opus;base64," + base64.b64encode(audio).decode()
        clip = self.entry | {"id": "a-clip", "kind": "studio_audio", "data": {"audio": recording, "seconds": 61}}

        status, _, body = request(self.server, "POST", "/api/record", clip)
        self.assertEqual(status, 200)
        saved = json.loads(body)
        self.assertEqual(saved["record"]["data"], {"hasAudio": True, "seconds": 61})
        self.assertEqual(json.loads(request(self.server, "GET", "/api/state")[2])["records"], [saved["record"]])
        self.assertEqual(request(self.server, "GET", "/api/audio?id=a-clip", **{"X-Study-Request": ""})[0], 403)
        self.assertEqual(request(self.server, "GET", "/api/audio?id=a-clip", Origin="http://example.com")[0], 403)
        status, headers, body = request(self.server, "GET", "/api/audio?id=a-clip")
        self.assertEqual((status, headers["Content-Type"], body), (200, "audio/webm", audio))
        exported = json.loads(request(self.server, "GET", "/api/export")[2])
        self.assertEqual(exported["records"][0]["data"]["audio"], recording)

        status, _, body = request(self.server, "POST", "/api/backups", {})
        self.assertEqual(status, 201)
        backup = json.loads(body)["backup"]
        self.assertEqual(json.loads(request(self.server, "GET", "/api/backups")[2]), {"backups": [backup]})
        status, headers, body = request(self.server, "GET", f"/api/backup?name={backup['name']}")
        self.assertEqual(status, 200)
        self.assertIn(backup["name"], headers["Content-Disposition"])
        self.assertEqual(len(body), backup["bytes"])
        self.assertTrue(body.startswith(b"SQLite format 3\x00"))

        empty = exported | {"records": []}
        status, _, body = request(self.server, "POST", "/api/restore", {"backup": empty, "expected": saved["generation"]})
        self.assertEqual(status, 200)
        emptied = json.loads(body)
        self.assertEqual(request(self.server, "GET", "/api/audio?id=a-clip")[0], 404)
        payload = {"name": backup["name"], "expected": emptied["generation"]}
        self.assertEqual(request(self.server, "POST", "/api/restore", payload | {"expected": 0})[0], 409)
        status, _, body = request(self.server, "POST", "/api/restore", payload)
        self.assertEqual(status, 200)
        restored = json.loads(body)
        self.assertGreater(restored["generation"], emptied["generation"])
        self.assertEqual(restored["records"][0]["rev"], restored["generation"])
        self.assertNotIn("audio", restored["records"][0]["data"])
        self.assertEqual(request(self.server, "GET", "/api/audio?id=a-clip")[2], audio)

        metadata = {"backup": restored, "expected": restored["generation"]}
        self.assertEqual(request(self.server, "POST", "/api/restore", metadata)[0], 400)
        self.assertEqual(request(self.server, "GET", "/api/audio?id=a-clip")[2], audio)

    def test_keeps_three_automatic_snapshots_beside_manual_backups(self):
        with closing(connect(self.path)) as db:
            with db:
                created = save(db, self.entry)
            backup = snapshot(db) | {"version": 1}
            self.assertEqual(request(self.server, "POST", "/api/backups", {})[0], 201)
            generation = created["generation"]
            for _ in range(5):
                result = restore(db, {"backup": backup, "expected": generation}, self.path)
                self.assertGreater(result["generation"], generation)
                generation = result["generation"]

        listing = json.loads(request(self.server, "GET", "/api/backups")[2])["backups"]
        self.assertEqual(len([backup for backup in listing if backup["name"].startswith("before-restore-")]), 3)
        self.assertEqual(len([backup for backup in listing if backup["name"].startswith("study-backup-")]), 1)
        self.assertEqual(request(self.server, "GET", "/api/backup?name=../study.sqlite")[0], 400)

    def test_review_and_card_commit_together(self):
        card = self.entry | {"id": "card", "kind": "error", "data": {"cue": "term", "due": "2027-01-08"}}
        entry = self.entry | {"id": "review", "kind": "review", "data": {"cardId": "card", "rating": "good"}}
        self.assertEqual(request(self.server, "POST", "/api/review", {"card": card, "entry": entry | {"expected": 99}})[0], 409)
        self.assertEqual(json.loads(request(self.server, "GET", "/api/state")[2])["records"], [])
        status, _, body = request(self.server, "POST", "/api/review", {"card": card, "entry": entry})
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["entry"]["data"]["cardId"], "card")

    def test_whisper_is_opt_in_and_reads_only_the_selected_recording(self):
        self.assertEqual(json.loads(request(self.server, "GET", "/api/transcribe")[2]), {"whisper": False})
        self.assertEqual(request(self.server, "POST", "/api/transcribe", {"id": "clip"})[0], 503)
        self.server.whisper_model = self.path.parent / "base.en.pt"
        recording = "data:audio/webm;base64," + base64.b64encode(b"voice").decode()
        clip = self.entry | {"id": "clip", "kind": "studio_audio", "data": {"audio": recording}}
        self.assertEqual(request(self.server, "POST", "/api/record", clip)[0], 200)
        with patch("study_server.transcribe_audio", return_value="A short answer.") as run:
            status, _, body = request(self.server, "POST", "/api/transcribe", {"id": "clip"})
            self.assertEqual(status, 200)
            self.assertEqual(json.loads(body), {"text": "A short answer."})
            run.assert_called_once_with(self.server.whisper_model, b"voice")


if __name__ == "__main__":
    unittest.main()
