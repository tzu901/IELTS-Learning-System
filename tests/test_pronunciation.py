import json
import os
import sys
import unittest
from types import SimpleNamespace
import tempfile
from pathlib import Path
from unittest.mock import Mock, patch

import study_server
from study_http import request


class PronunciationTest(unittest.TestCase):
    def setUp(self):
        self.server = SimpleNamespace(server_port=8765, google_pronunciation=Mock(return_value=b"fake mp3"))

    def request(self, method, payload=None, **headers):
        status, response_headers, body = request(self.server, method, "/api/pronunciation", payload, **headers)
        return status, response_headers.get("Content-Type"), body

    def test_availability_does_not_synthesize(self):
        status, _, body = self.request("GET")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body), {"googleCloud": True, "system": False})
        self.server.google_pronunciation.assert_not_called()

    def test_only_requested_term_is_synthesized(self):
        self.assertEqual(
            self.request("POST", {"word": "  labour market  "}),
            (200, "audio/mpeg", b"fake mp3"),
        )
        self.server.google_pronunciation.assert_called_once_with("labour market")

    def test_rejects_invalid_or_cross_origin_requests_without_synthesizing(self):
        for payload in ({"word": " "}, {"word": "two\nlines"}, {"word": 5},
                        {"word": "a" * 201}, {"word": "term", "notes": "private"},
                        {"word": "term", "voice": "other"}):
            with self.subTest(payload=payload):
                self.assertEqual(self.request("POST", payload)[0], 400)
        headers = {"Origin": "https://example.com"}
        self.assertEqual(self.request("POST", {"word": "term"}, **headers)[0], 403)
        self.server.google_pronunciation.assert_not_called()

    def test_cloud_is_unavailable_without_provider(self):
        self.server.google_pronunciation = None
        self.assertEqual(json.loads(self.request("GET")[2]), {"googleCloud": False, "system": False})
        self.assertEqual(self.request("POST", {"word": "term"})[0], 503)

    def test_provider_error_returns_a_generic_error(self):
        self.server.google_pronunciation.side_effect = study_server.PronunciationError("provider details")
        status, _, body = self.request("POST", {"word": "term"})
        self.assertEqual(status, 502)
        self.assertEqual(json.loads(body), {"error": "Google Cloud pronunciation is temporarily unavailable."})

    def test_cloud_is_off_without_opt_in(self):
        with patch.dict(os.environ, {"IELTS_GOOGLE_TTS": "0"}):
            self.assertIsNone(study_server.load_google_pronunciation())

    def test_cloud_sdk_gets_plain_text_and_the_fixed_english_voice(self):
        sdk = Mock()
        synthesize_speech = sdk.TextToSpeechClient.return_value.synthesize_speech
        synthesize_speech.return_value.audio_content = b"fake mp3"
        fake_modules = {
            "google": SimpleNamespace(),
            "google.api_core": SimpleNamespace(),
            "google.api_core.exceptions": SimpleNamespace(GoogleAPICallError=RuntimeError, RetryError=RuntimeError),
            "google.auth": SimpleNamespace(),
            "google.auth.exceptions": SimpleNamespace(GoogleAuthError=RuntimeError),
            "google.cloud": SimpleNamespace(texttospeech=sdk),
        }
        with patch.dict(os.environ, {"IELTS_GOOGLE_TTS": "1"}), patch.dict(sys.modules, fake_modules):
            synthesize = study_server.load_google_pronunciation()
            synthesize_speech.assert_not_called()
            self.assertEqual(synthesize("labour market"), b"fake mp3")

        sdk.SynthesisInput.assert_called_once_with(text="labour market")
        sdk.VoiceSelectionParams.assert_called_once_with(language_code="en-GB", name="en-GB-Standard-A")
        sdk.AudioConfig.assert_called_once_with(audio_encoding=sdk.AudioEncoding.MP3)
        synthesize_speech.assert_called_once_with(
            input=sdk.SynthesisInput.return_value,
            voice=sdk.VoiceSelectionParams.return_value,
            audio_config=sdk.AudioConfig.return_value,
            timeout=10,
            retry=None,
        )


class SystemPronunciationTest(unittest.TestCase):
    def setUp(self):
        self.server = SimpleNamespace(server_port=8765, google_pronunciation=Mock(return_value=b"fake mp3"),
                                      system_pronunciation=Mock(return_value=b"RIFF fake wav"))

    def post(self, payload):
        status, headers, body = request(self.server, "POST", "/api/pronunciation", payload)
        return status, headers.get("Content-Type"), body

    def test_availability_reports_the_system_voice(self):
        _, _, body = request(self.server, "GET", "/api/pronunciation")
        self.assertEqual(json.loads(body), {"googleCloud": True, "system": True})

    def test_system_voice_serves_a_wav_without_calling_google(self):
        self.assertEqual(self.post({"word": " Mitigate ", "voice": "system"}), (200, "audio/wav", b"RIFF fake wav"))
        self.server.system_pronunciation.assert_called_once_with("Mitigate")
        self.server.google_pronunciation.assert_not_called()

    def test_system_voice_unavailable(self):
        self.server.system_pronunciation = None
        self.assertEqual(self.post({"word": "term", "voice": "system"})[0], 503)

    def test_system_voice_error_is_generic(self):
        self.server.system_pronunciation.side_effect = study_server.PronunciationError("details")
        self.assertEqual(self.post({"word": "term", "voice": "system"})[0], 502)


class SystemVoiceCacheTest(unittest.TestCase):
    def test_records_once_per_normalised_term_and_reuses_the_file(self):
        calls = []

        def fake_run(command, **options):
            jobs = json.loads(Path(options["env"]["IELTS_TTS_JOBS"]).read_text(encoding="utf-8"))
            calls.append([job["word"] for job in jobs])
            for job in jobs:
                Path(job["path"]).write_bytes(b"RIFF" + job["word"].encode() + b"x" * 64)
            return SimpleNamespace(returncode=0)

        with tempfile.TemporaryDirectory() as folder,                 patch.object(study_server.sys, "platform", "win32"),                 patch.object(study_server.shutil, "which", return_value="powershell.exe"),                 patch.object(study_server.subprocess, "run", side_effect=fake_run):
            synthesize = study_server.load_system_pronunciation(Path(folder))
            self.assertEqual(calls, [[]], "Startup only checks for an English voice")
            first = synthesize("  Take  for Granted ")
            self.assertTrue(first.startswith(b"RIFFtake for granted"))
            self.assertEqual(synthesize("take for granted"), first)
            self.assertEqual(calls, [[], ["take for granted"]])
            self.assertEqual(synthesize.record(["take for granted", "robust"]), 1)
            self.assertEqual(calls[-1], ["robust"])
            self.assertEqual(len(list(Path(folder).glob("*.wav"))), 2)
            self.assertEqual(list(Path(folder).glob("*.tmp")), [])

    def test_off_without_windows_or_an_english_voice(self):
        with patch.object(study_server.sys, "platform", "linux"):
            self.assertIsNone(study_server.load_system_pronunciation(Path(".")))
        with tempfile.TemporaryDirectory() as folder,                 patch.object(study_server.sys, "platform", "win32"),                 patch.object(study_server.shutil, "which", return_value="powershell.exe"),                 patch.object(study_server.subprocess, "run", return_value=SimpleNamespace(returncode=3)):
            self.assertIsNone(study_server.load_system_pronunciation(Path(folder)))


class TrimSilenceTest(unittest.TestCase):
    def test_keeps_the_voice_and_a_short_margin(self):
        import wave
        from array import array
        silence, voice = array("h", [0] * 16000), array("h", [4000, -4000] * 4000)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "word.wav"
            with wave.open(str(path), "wb") as target:
                target.setnchannels(1), target.setsampwidth(2), target.setframerate(16000)
                target.writeframes((silence + voice + silence).tobytes())
            study_server.trim_silence(path)
            with wave.open(str(path)) as source:
                self.assertEqual(source.getnframes(), len(voice) + 2 * 960 - 1)
            path.write_bytes(b"RIFF not a wave file")
            study_server.trim_silence(path)
            self.assertEqual(path.read_bytes(), b"RIFF not a wave file")
