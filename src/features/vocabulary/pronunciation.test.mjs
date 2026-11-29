import assert from "node:assert/strict";
import test from "node:test";
import { requestGooglePronunciation, requestSystemPronunciation, selectEnglishVoices } from "./pronunciation.js";

test("the Google request sends only the clicked term to the guarded Study Desk route", async (t) => {
  const audio = new Blob(["fake mp3"], { type: "audio/mpeg" });
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(audio));
  const { signal } = new AbortController();

  assert.equal(await (await requestGooglePronunciation("labour market", signal)).text(), "fake mp3");
  assert.deepEqual(fetch.mock.calls[0].arguments, ["/api/pronunciation", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Study-Request": "1" },
    body: '{"word":"labour market"}',
    signal,
  }]);
});

test("the Google request rejects an error page in place of audio", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("not audio"));
  await assert.rejects(requestGooglePronunciation("term"));
});

test("device speech selects on-device English and recognizes a named Google voice", () => {
  const otherRemote = { name: "Remote English", lang: "en-GB", localService: false };
  const localFrench = { name: "French", lang: "fr-FR", localService: true };
  const localEnglish = { name: "Microsoft English", lang: "en-US", localService: true };
  const googleAmerican = { name: "Google US English", lang: "en-US", localService: false };
  const googleBritish = { name: "Google UK English Female", lang: "en-GB", localService: false };

  assert.deepEqual(selectEnglishVoices([otherRemote, localFrench, localEnglish, googleAmerican, googleBritish]), {
    local: localEnglish,
    google: googleBritish,
  });
  assert.deepEqual(selectEnglishVoices([otherRemote, localFrench, googleBritish]), { local: otherRemote, google: googleBritish },
    "Without an installed English voice, a non-Google online English voice (e.g. Edge) is used");
  assert.deepEqual(selectEnglishVoices([localFrench, googleAmerican]), { local: undefined, google: googleAmerican });
  assert.deepEqual(selectEnglishVoices([localFrench]), { local: undefined, google: undefined });
});

test("the Windows voice request asks the local server for a WAV of the clicked term only", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(new Blob(["RIFF"], { type: "audio/wav" })));
  const { signal } = new AbortController();
  assert.equal(await (await requestSystemPronunciation("robust", signal)).text(), "RIFF");
  assert.equal(fetch.mock.calls[0].arguments[1].body, '{"word":"robust","voice":"system"}');
  t.mock.method(globalThis, "fetch", async () => new Response(new Blob(["x"], { type: "audio/mpeg" })));
  await assert.rejects(requestSystemPronunciation("robust", signal), "A Google MP3 is not accepted as the Windows recording");
});
