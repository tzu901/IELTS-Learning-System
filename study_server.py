"""Local IELTS study desk. Run with Python 3.10+."""
import argparse
import base64
import datetime as dt
import functools
import hashlib
import importlib.util
import json
import os
import re
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
import threading
import uuid
import wave
import webbrowser
from array import array
from contextlib import closing
from http.server import BaseHTTPRequestHandler, SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

ROOT = Path(__file__).resolve().parent
SCHEMA = 2
MAX_RECORD = 24 * 1024 * 1024
MAX_BACKUP = 512 * 1024 * 1024
MAX_PRONUNCIATION_REQUEST = 2048
PRONUNCIATION_PATH = "/api/pronunciation"
PRONUNCIATION_CACHE = ROOT / "cache" / "pronunciation"
TRANSCRIBE_PATH = "/api/transcribe"
WHISPER_LOCK = threading.Lock()
IDENT = re.compile(r"[A-Za-z0-9_-]{1,160}")
AUDIO_HEADER = re.compile(r"data:(audio/[a-z0-9.+-]+)(?:;[a-z0-9.=-]+)*;base64,", re.IGNORECASE | re.ASCII)
BACKUP_NAME = re.compile(r"(?:study-backup|before-restore)-\d{8}-\d{6}-\d{6}-[0-9a-f]{8}\.sqlite", re.ASCII)
RESTORE_LOCK = threading.Lock()
SKILLS = ("Listening", "Reading", "Writing", "Speaking")


class Conflict(ValueError):
    pass


class PronunciationError(Exception):
    pass


def load_google_pronunciation():
    if os.environ.get("IELTS_GOOGLE_TTS") != "1":
        return None
    try:
        from google.api_core.exceptions import GoogleAPICallError, RetryError
        from google.auth.exceptions import GoogleAuthError
        from google.cloud import texttospeech
    except ImportError:
        print("Google Cloud pronunciation needs the optional google-cloud-texttospeech package.", file=sys.stderr)
        return None

    try:
        client = texttospeech.TextToSpeechClient()
    except (GoogleAuthError, OSError):
        print("Google Cloud pronunciation needs working Application Default Credentials.", file=sys.stderr)
        return None

    def synthesize(word):
        try:
            response = client.synthesize_speech(
                input=texttospeech.SynthesisInput(text=word),
                voice=texttospeech.VoiceSelectionParams(language_code="en-GB", name="en-GB-Standard-A"),
                audio_config=texttospeech.AudioConfig(audio_encoding=texttospeech.AudioEncoding.MP3),
                timeout=10,
                retry=None,
            )
            return response.audio_content
        except (GoogleAPICallError, GoogleAuthError, RetryError, OSError) as exc:
            raise PronunciationError from exc

    return synthesize


# Windows' own English voice (System.Speech), recorded once per term into a WAV cache. It works offline and
# does not depend on the browser having an English voice. The script reads its jobs from a UTF-8 file.
SYSTEM_VOICE_SCRIPT = r"""
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$speech = New-Object System.Speech.Synthesis.SpeechSynthesizer
$english = @($speech.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like 'en-*' })
if ($english.Count -eq 0) { exit 3 }
$voice = @($english | Where-Object { $_.VoiceInfo.Culture.Name -eq 'en-GB' }) + $english | Select-Object -First 1
$speech.SelectVoice($voice.VoiceInfo.Name)
$speech.Rate = -1
$format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo 16000, ([System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen), ([System.Speech.AudioFormat.AudioChannel]::Mono)
$jobs = Get-Content -Raw -Encoding UTF8 $env:IELTS_TTS_JOBS | ConvertFrom-Json
foreach ($job in $jobs) {
  if (-not $job.path) { continue }
  $speech.SetOutputToWaveFile($job.path, $format)
  $speech.Speak($job.word)
  $speech.SetOutputToNull()
}
"""


def spoken_term(word):
    return " ".join(word.casefold().split())


def trim_silence(path, threshold=300, margin=960):
    """Cut the voice's leading and trailing silence (keeping 60 ms) so playback starts at once."""
    try:
        with wave.open(str(path), "rb") as source:
            params = source.getparams()
            samples = array("h", source.readframes(params.nframes))
    except (wave.Error, EOFError, OSError):
        return
    loud = [index for index, sample in enumerate(samples) if abs(sample) > threshold]
    if params.sampwidth != 2 or params.nchannels != 1 or not loud:
        return
    with wave.open(str(path), "wb") as target:
        target.setparams(params)
        target.writeframes(samples[max(0, loud[0] - margin):loud[-1] + margin].tobytes())


def listed_terms():
    """The Atlas and starter words written by the vocabulary build, for recording ahead of time."""
    try:
        return list(json.loads((ROOT / "src" / "generated" / "vocabulary-levels.json").read_text(encoding="utf-8")))
    except (OSError, ValueError):
        return []


def load_system_pronunciation(cache_dir):
    if sys.platform != "win32" or os.environ.get("IELTS_SYSTEM_TTS") == "0":
        return None
    shell = shutil.which("powershell.exe") or shutil.which("powershell")
    if not shell:
        return None
    script = base64.b64encode(SYSTEM_VOICE_SCRIPT.encode("utf-16-le")).decode()
    lock = threading.Lock()

    def cached(term):
        return cache_dir / (hashlib.sha256(term.encode()).hexdigest()[:32] + ".wav")

    def run(jobs):
        cache_dir.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory() as folder:
            listing = Path(folder) / "jobs.json"
            listing.write_text(json.dumps(jobs, ensure_ascii=False), encoding="utf-8")
            try:
                return subprocess.run([shell, "-NoProfile", "-NonInteractive", "-EncodedCommand", script],
                                      env={**os.environ, "IELTS_TTS_JOBS": str(listing)}, capture_output=True,
                                      timeout=30 + 2 * len(jobs), creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).returncode
            except (OSError, subprocess.SubprocessError):
                return None

    def record(words):
        terms = list(dict.fromkeys(spoken_term(word) for word in words if spoken_term(word)))
        jobs = [{"word": term, "path": str(cached(term)) + ".tmp"} for term in terms if not cached(term).is_file()]
        if jobs:
            with lock:
                run(jobs)
                for job in jobs:
                    temporary = Path(job["path"])
                    if temporary.is_file() and temporary.stat().st_size > 44:
                        trim_silence(temporary)
                        os.replace(temporary, job["path"][:-4])
                    else:
                        temporary.unlink(missing_ok=True)
        return sum(cached(job["word"]).is_file() for job in jobs)

    def synthesize(word):
        term = spoken_term(word)
        if not cached(term).is_file():
            record([term])
        try:
            return cached(term).read_bytes()
        except OSError as exc:
            raise PronunciationError from exc

    if run([]) != 0:
        return None
    synthesize.record = record
    return synthesize


def whisper_model():
    if os.environ.get("IELTS_WHISPER") != "1" or not shutil.which("ffmpeg") or importlib.util.find_spec("whisper") is None:
        return None
    model = Path(os.environ.get("IELTS_WHISPER_MODEL", str(Path.home() / ".cache" / "whisper" / "base.en.pt"))).expanduser()
    return model.resolve() if model.is_file() else None


def transcribe_audio(model, audio):
    # ponytail: load the optional model per request. Keep a worker only if transcription becomes frequent.
    if not WHISPER_LOCK.acquire(blocking=False):
        raise Conflict("A recording is already being transcribed.")
    try:
        with tempfile.TemporaryDirectory() as folder:
            clip = Path(folder) / "clip.audio"
            clip.write_bytes(audio)
            script = ("import sys, whisper; model = whisper.load_model(sys.argv[1], device='cpu'); "
                      "print(model.transcribe(sys.argv[2], language='en', fp16=False)['text'])")
            result = subprocess.run([sys.executable, "-X", "utf8", "-c", script, str(model), str(clip)],
                                    capture_output=True, encoding="utf-8", timeout=180, check=True)
            return result.stdout.strip()
    finally:
        WHISPER_LOCK.release()


def connect(path):
    db = sqlite3.connect(path, timeout=15)
    db.row_factory = sqlite3.Row
    return db


def initialize(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(connect(path)) as db, db:
        version = db.execute("PRAGMA user_version").fetchone()[0]
        if version > SCHEMA:
            raise ValueError("This database requires a newer study desk.")
        db.execute("CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, kind TEXT NOT NULL, date TEXT NOT NULL, data TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 1)")
        if version == 1 and "rev" not in {r["name"] for r in db.execute("PRAGMA table_info(records)")}:
            db.execute("ALTER TABLE records ADD COLUMN rev INTEGER NOT NULL DEFAULT 1")
        db.execute("CREATE TABLE IF NOT EXISTS meta (id INTEGER PRIMARY KEY CHECK (id=1), generation INTEGER NOT NULL)")
        db.execute("INSERT OR IGNORE INTO meta VALUES(1,0)")
        db.execute("UPDATE meta SET generation=MAX(generation, COALESCE((SELECT MAX(rev) FROM records),0)) WHERE id=1")
        db.execute(f"PRAGMA user_version={SCHEMA}")


def valid_band(value):
    return type(value) in (float, int) and 0 <= value <= 9 and value * 2 == int(value * 2)


def validate_record(row):
    if not isinstance(row, dict) or any(not isinstance(row.get(k), str) or not IDENT.fullmatch(row[k]) for k in ("id", "kind")):
        raise ValueError("Invalid record ID or type.")
    if not isinstance(row.get("date"), str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", row["date"]):
        raise ValueError("Invalid record date.")
    dt.date.fromisoformat(row["date"])
    data = row.get("data")
    if not isinstance(data, dict):
        raise ValueError("Invalid record content.")
    if row["kind"] == "studio_audio" and data.get("hasAudio") and "audio" not in data:
        raise ValueError("This backup is missing its recording data. Choose a full Study Desk backup.")
    if row["kind"] == "score":
        if data.get("evidence") not in ("unseen", "repeat", "official") or not isinstance(data.get("source"), str) or not data["source"].strip():
            raise ValueError("A score needs a source and assessment type.")
        bands = data.get("bands")
        if not isinstance(bands, dict) or set(bands) != set(SKILLS) or not all(valid_band(b) for b in bands.values()):
            raise ValueError("Enter all four bands in half-band increments.")
        dt.date.fromisoformat(data.get("taken") or "")
    if row["kind"] == "settings":
        if data.get("lang") not in ("en", "zh-TW", "both") or data.get("target") not in (7.5, 8):
            raise ValueError("Invalid language or overall target.")
        if type(data.get("hours")) is not int or not 1 <= data["hours"] <= 60:
            raise ValueError("Weekly study hours must be between 1 and 60.")
        if dt.date.fromisoformat(data.get("exam") or "") >= dt.date(2027, 6, 1):
            raise ValueError("The planned exam must fall before June 2027.")
    body = json.dumps(data, ensure_ascii=False, allow_nan=False)
    if len(body.encode()) > MAX_RECORD:
        raise ValueError("This entry exceeds the local record size limit.")
    return row["id"], row["kind"], row["date"], body


def audio_header(value):
    return AUDIO_HEADER.match(value) if isinstance(value, str) else None


def without_audio(row):
    if row["kind"] == "studio_audio":
        data = dict(row["data"])
        audio = data.pop("audio", None)
        header = audio_header(audio)
        data["hasAudio"] = header is not None and header.end() < len(audio)
        return row | {"data": data}
    return row


def snapshot(db, include_audio=True):
    generation = db.execute("SELECT generation FROM meta WHERE id=1").fetchone()[0]
    rows = []
    for saved in db.execute("SELECT * FROM records ORDER BY rowid"):
        row = dict(saved) | {"data": json.loads(saved["data"])}
        rows.append(row if include_audio else without_audio(row))
    return {"app": "ielts-study-desk", "version": SCHEMA, "generation": generation, "records": rows}


def read_audio(db, record_id):
    if not isinstance(record_id, str) or not IDENT.fullmatch(record_id):
        raise ValueError("Invalid recording ID.")
    row = db.execute("SELECT data FROM records WHERE id=? AND kind='studio_audio'", (record_id,)).fetchone()
    value = json.loads(row[0]).get("audio") if row else None
    header = audio_header(value)
    if not header:
        raise FileNotFoundError("This recording is unavailable.")
    payload = value[header.end():].replace("\r", "").replace("\n", "")
    try:
        audio = base64.b64decode(payload, validate=True)
    except ValueError as exc:
        raise FileNotFoundError("This recording is unavailable.") from exc
    if not audio:
        raise FileNotFoundError("This recording is unavailable.")
    return audio, header[1].lower()


def save(db, row):
    values = validate_record(row)
    previous = db.execute("SELECT kind,rev FROM records WHERE id=?", (row["id"],)).fetchone()
    expected = row.get("expected", 0)
    current = previous["rev"] if previous else 0
    if expected != current or (previous and previous["kind"] != row["kind"]):
        raise Conflict("This entry changed in another tab. Reload before saving.")
    # The global generation stays monotonic across restores and prevents stale edits.
    revision = db.execute("SELECT generation+1 FROM meta").fetchone()[0]
    db.execute("INSERT INTO records VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET date=excluded.date,data=excluded.data,rev=excluded.rev", (*values, revision))
    db.execute("UPDATE meta SET generation=?", (revision,))
    return {"record": {k: row[k] for k in ("id", "kind", "date", "data")} | {"rev": revision}, "generation": revision}


def backup_paths(path):
    folder = path.parent / "backups"
    matches = (item for item in folder.glob("*.sqlite")
               if BACKUP_NAME.fullmatch(item.name) and not item.is_symlink() and item.is_file())
    return sorted(matches, key=lambda item: item.name.rsplit("-", 4)[1:], reverse=True)


def backup_path(path, name):
    if not isinstance(name, str) or not BACKUP_NAME.fullmatch(name):
        raise ValueError("Choose a valid Study Desk backup name.")
    chosen = path.parent / "backups" / name
    if chosen.is_symlink() or not chosen.is_file():
        raise FileNotFoundError("This backup is unavailable.")
    return chosen


def backup_info(path):
    info = path.stat()
    return {"name": path.name, "bytes": info.st_size,
            "createdAt": dt.datetime.fromtimestamp(info.st_mtime, dt.timezone.utc).isoformat()}


def make_backup(path, prefix):
    folder = path.parent / "backups"
    folder.mkdir(exist_ok=True)
    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%d-%H%M%S-%f")
    final = folder / f"{prefix}-{stamp}-{uuid.uuid4().hex[:8]}.sqlite"
    temp = final.with_suffix(".tmp")
    try:
        with closing(connect(path)) as source, closing(connect(temp)) as destination:
            source.backup(destination)
            destination.execute("PRAGMA journal_mode=DELETE")
        temp.replace(final)
    finally:
        temp.unlink(missing_ok=True)
    return final


def native_backup_rows(path):
    try:
        with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as source:
            source.row_factory = sqlite3.Row
            source.execute("PRAGMA trusted_schema=OFF")
            source.execute("BEGIN")
            version = source.execute("PRAGMA user_version").fetchone()[0]
            table = source.execute("SELECT type FROM sqlite_master WHERE name='records'").fetchone()
            if version not in (1, SCHEMA) or not table or table[0] != "table" or source.execute("PRAGMA quick_check").fetchone()[0] != "ok":
                raise ValueError("Choose a complete Study Desk SQLite backup.")
            for row in source.execute("SELECT id,kind,date,data FROM records ORDER BY rowid"):
                yield validate_record(dict(row) | {"data": json.loads(row["data"])})
    except sqlite3.Error as exc:
        raise ValueError("Choose a complete Study Desk SQLite backup.") from exc


def json_backup_rows(request):
    backup = request.get("backup")
    if not isinstance(backup, dict) or backup.get("app") != "ielts-study-desk" or backup.get("version") not in (1, SCHEMA):
        raise ValueError("Choose a supported Study Desk JSON backup. Atlas has its own restore screen.")
    rows = backup.get("records")
    if not isinstance(rows, list):
        raise ValueError("The backup is missing its record list.")
    values = [validate_record(row) for row in rows]
    if len({r[0] for r in values}) != len(values):
        raise ValueError("Duplicate record IDs in backup.")
    return values


def restore(db, request, path, include_audio=True):
    values = native_backup_rows(backup_path(path, request["name"])) if "name" in request else json_backup_rows(request)
    safety = None
    with RESTORE_LOCK:
        try:
            with db:
                db.execute("BEGIN IMMEDIATE")
                generation = db.execute("SELECT generation FROM meta").fetchone()[0]
                if request.get("expected") != generation:
                    raise Conflict("The desk changed since the backup preview. Reload and try again.")
                # Copy the committed state through a reader while this connection locks out writers.
                safety = make_backup(path, "before-restore")
                revision = generation + 1
                db.execute("DELETE FROM records")
                db.executemany("INSERT INTO records VALUES(?,?,?,?,?)", ((*row, revision) for row in values))
                db.execute("UPDATE meta SET generation=?", (revision,))
                result = snapshot(db, include_audio)
        except Exception:
            if safety:
                safety.unlink(missing_ok=True)
            raise
        automatic = [item for item in backup_paths(path) if item.name.startswith("before-restore-")]
        for old in automatic[3:]:
            try:
                old.unlink(missing_ok=True)
            except OSError:
                print(f"Could not remove old restore snapshot {old.name}.", file=sys.stderr)
    return result


class LocalFiles(SimpleHTTPRequestHandler):
    def list_directory(self, path):
        self.send_error(404)

    def allowed_host(self):
        port = self.server.server_port
        return self.headers.get("Host") in {f"127.0.0.1:{port}", f"localhost:{port}"}

    def permitted_file(self):
        path = unquote(urlsplit(self.path).path).replace(chr(92), "/")
        return self.allowed_host() and all(not p.startswith(".") and ":" not in p for p in path.split("/"))

    def do_GET(self):
        if not self.permitted_file():
            return self.send_error(403)
        super().do_GET()

    def do_HEAD(self):
        if not self.permitted_file():
            return self.send_error(403)
        super().do_HEAD()

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class Desk(LocalFiles):
    def reply(self, result, status=200):
        self.reply_body(json.dumps(result, ensure_ascii=False).encode(), "application/json; charset=utf-8", status)

    def reply_body(self, body, content_type, status=200):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def pronounce(self, payload):
        word = payload.get("word")
        voice = payload.get("voice", "google")
        if set(payload) - {"voice"} != {"word"} or not isinstance(word, str) or voice not in ("google", "system"):
            raise ValueError("Expected one vocabulary term.")
        word = word.strip()
        if not 0 < len(word) <= 200 or not word.isprintable() or not any(char.isalpha() for char in word):
            raise ValueError("Enter a vocabulary term of up to 200 characters.")
        if voice == "system":
            record = getattr(self.server, "system_pronunciation", None)
            if record is None:
                return self.reply({"error": "The Windows English voice is unavailable."}, 503)
            try:
                audio = record(word)
            except PronunciationError:
                return self.reply({"error": "The Windows English voice couldn't record this term."}, 502)
            return self.reply_body(audio, "audio/wav")
        synthesize = self.server.google_pronunciation
        if synthesize is None:
            return self.reply({"error": "Google Cloud pronunciation is unavailable."}, 503)
        try:
            audio = synthesize(word)
            if not audio:
                raise PronunciationError
        except PronunciationError:
            return self.reply({"error": "Google Cloud pronunciation is temporarily unavailable."}, 502)
        self.reply_body(audio, "audio/mpeg")

    def do_GET(self):
        if not self.allowed_host():
            return self.send_error(403)
        url = urlsplit(self.path)
        path = url.path
        if path.startswith("/api/"):
            if self.headers.get("X-Study-Request") != "1" or self.headers.get("Origin") not in (None, "http://" + self.headers["Host"]):
                return self.send_error(403)
            try:
                params = parse_qs(url.query)
                if path == PRONUNCIATION_PATH:
                    return self.reply({"googleCloud": self.server.google_pronunciation is not None,
                                       "system": getattr(self.server, "system_pronunciation", None) is not None})
                if path == TRANSCRIBE_PATH:
                    return self.reply({"whisper": getattr(self.server, "whisper_model", None) is not None})
                data_path = self.server.db_path
                if path == "/api/backups":
                    return self.reply({"backups": [backup_info(item) for item in backup_paths(data_path)]})
                if path == "/api/backup":
                    backup = backup_path(data_path, params.get("name", [""])[0])
                    with backup.open("rb") as source:
                        self.send_response(200)
                        self.send_header("Content-Type", "application/vnd.sqlite3")
                        self.send_header("Content-Length", str(os.fstat(source.fileno()).st_size))
                        self.send_header("Content-Disposition", f'attachment; filename="{backup.name}"')
                        self.end_headers()
                        shutil.copyfileobj(source, self.wfile)
                    return
                if path in ("/api/state", "/api/export", "/api/audio"):
                    with closing(connect(data_path)) as db, db:
                        db.execute("BEGIN")
                        if path == "/api/audio":
                            return self.reply_body(*read_audio(db, params.get("id", [""])[0]))
                        return self.reply(snapshot(db, include_audio=path == "/api/export"))
                return self.send_error(404)
            except FileNotFoundError as exc:
                return self.reply({"error": str(exc)}, 404)
            except ValueError as exc:
                return self.reply({"error": str(exc)}, 400)
            except (OSError, sqlite3.Error):
                return self.reply({"error": "Local storage is unavailable."}, 500)
        if path in ("/atlas", "/atlas/", "/atlas/index.html"):
            self.send_response(302)
            self.send_header("Location", f"http://127.0.0.1:{self.server.atlas_port}/index.html")
            self.end_headers()
            return
        super().do_GET()

    def do_POST(self):
        if not self.allowed_host() or self.headers.get("X-Study-Request") != "1" or self.headers.get("Origin") not in (None, "http://" + self.headers["Host"]):
            return self.send_error(403)
        try:
            if self.path not in ("/api/record", "/api/review", "/api/restore", "/api/backups", PRONUNCIATION_PATH, TRANSCRIBE_PATH):
                return self.send_error(404)
            if self.headers.get_content_type() != "application/json":
                return self.send_error(415)
            limit = MAX_BACKUP if self.path == "/api/restore" else MAX_RECORD + 4096
            if self.path in (PRONUNCIATION_PATH, TRANSCRIBE_PATH, "/api/backups"):
                limit = MAX_PRONUNCIATION_REQUEST
            size = int(self.headers.get("Content-Length", "-1"))
            if not 0 < size <= limit:
                return self.send_error(413)
            payload = json.loads(self.rfile.read(size))
            if not isinstance(payload, dict):
                raise ValueError("Expected a JSON object.")
            if self.path == PRONUNCIATION_PATH:
                return self.pronounce(payload)
            data_path = self.server.db_path
            if self.path == "/api/backups":
                return self.reply({"backup": backup_info(make_backup(data_path, "study-backup"))}, 201)
            with closing(connect(data_path)) as db:
                if self.path == TRANSCRIBE_PATH:
                    model = getattr(self.server, "whisper_model", None)
                    if model is None:
                        return self.reply({"error": "Local Whisper is unavailable."}, 503)
                    audio, _ = read_audio(db, payload.get("id"))
                    return self.reply({"text": transcribe_audio(model, audio)})
                if self.path == "/api/restore":
                    return self.reply(restore(db, payload, data_path, include_audio=False))
                with db:
                    db.execute("BEGIN IMMEDIATE")
                    if self.path == "/api/review":
                        card, entry = payload.get("card"), payload.get("entry")
                        if not (isinstance(card, dict) and card.get("kind") == "error" and
                                isinstance(entry, dict) and entry.get("kind") == "review" and
                                isinstance(entry.get("data"), dict) and entry["data"].get("cardId") == card.get("id")):
                            raise ValueError("Expected an error card and its review.")
                        result = save(db, card)
                        reviewed = save(db, entry)
                        result.update(entry=reviewed["record"], generation=reviewed["generation"])
                    else:
                        result = save(db, payload)
                    result["record"] = without_audio(result["record"])
            self.reply(result)
        except Conflict as exc:
            self.reply({"error": str(exc)}, 409)
        except FileNotFoundError as exc:
            self.reply({"error": str(exc)}, 404)
        except subprocess.SubprocessError:
            self.reply({"error": "Local transcription failed."}, 502)
        except (ValueError, TypeError, OverflowError, RecursionError) as exc:
            self.reply({"error": str(exc)}, 400)
        except (OSError, sqlite3.Error):
            self.reply({"error": "Local storage is unavailable. Your changes were not saved."}, 500)


class LoopbackServer(ThreadingHTTPServer):
    allow_reuse_address = not hasattr(socket, "SO_EXCLUSIVEADDRUSE")

    def server_bind(self):
        if not self.allow_reuse_address:
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--atlas-port", type=int, default=8766)
    parser.add_argument("--data-dir", type=Path, default=ROOT / "private-data")
    parser.add_argument("--open", action="store_true")
    args = parser.parse_args()
    db_path = args.data_dir / "study.sqlite"
    initialize(db_path)
    atlas = ROOT / "upstream" / "atlas"
    if not (atlas / "index.html").is_file():
        parser.exit(1, "The Atlas checkout is missing. Follow the setup command in README.md.\n")
    def local(port, handler, directory):
        try:
            return LoopbackServer(("127.0.0.1", port), functools.partial(handler, directory=str(directory)))
        except OSError as exc:
            parser.exit(1, f"Could not open local port {port}. Close the other Study Desk instance or use another port.\n{exc}\n")
    with local(args.port, Desk, ROOT / "web") as desk, local(args.atlas_port, LocalFiles, atlas) as engine:
        desk.db_path, desk.atlas_port = db_path, engine.server_port
        desk.google_pronunciation = load_google_pronunciation()
        desk.system_pronunciation = load_system_pronunciation(PRONUNCIATION_CACHE)
        if desk.system_pronunciation:
            # Pre-record the word lists once (about 20 s on first start); later starts find them cached.
            threading.Thread(target=desk.system_pronunciation.record, args=(listed_terms(),), daemon=True).start()
        desk.whisper_model = whisper_model()
        threading.Thread(target=engine.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{desk.server_port}/"
        print(f"IELTS Study Desk  {url}\nCtrl+C to close.", flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            desk.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            engine.shutdown()


if __name__ == "__main__":
    main()
