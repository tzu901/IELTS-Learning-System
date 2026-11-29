import { useCallback, useEffect, useRef, useState } from "react";

const endpoint = "/api/pronunciation";
const studyHeaders = { "X-Study-Request": "1" };
export function googleTranslateUrl(word) {
  return "https://translate.google.com/?"+new URLSearchParams({sl:"en",tl:"zh-TW",text:word,op:"translate"});
}
const copy = {
  local: ["On-device English", "裝置上的英語語音"],
  "google-browser": ["Google browser voice", "Google 瀏覽器語音"],
  "google-cloud": ["Google Cloud voice", "Google Cloud 語音"],
  loading: ["Loading Google pronunciation…", "正在載入 Google 發音…"],
  localUnavailable: ["No English voice is available on this computer.", "這台電腦目前沒有可用的英語語音。"],
  system: ["Windows English voice", "Windows 英語語音"],
  googleUnavailable: ["Google pronunciation is unavailable.", "目前無法使用 Google 發音。"],
  localFallback: ["Google pronunciation was unavailable. Playing the on-device voice.", "無法使用 Google 發音，已改用裝置語音。"],
  localError: ["The on-device voice couldn’t play this term.", "裝置語音無法播放這個詞。"],
};

// "local" is the browser's own English voice: an installed one first, else any non-Google English voice
// (Edge's online natural voices are English but not installed).
export function selectEnglishVoices(voices) {
  const english = voices.filter(({ lang }) => /^en(?:-|$)/i.test(lang));
  const preferred = (list) => list.find(({ lang }) => /^en-GB$/i.test(lang)) ?? list[0];
  const google = english.filter(({ name }) => /^Google\b/i.test(name));
  return {
    local: preferred(english.filter(({ localService }) => localService)) ?? preferred(english.filter(voice => !google.includes(voice))),
    google: preferred(google),
  };
}

async function requestAudio(word, signal, voice) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { ...studyHeaders, "Content-Type": "application/json" },
    body: JSON.stringify(voice === "system" ? { word, voice } : { word }),
    signal,
  });
  if (!response.ok || response.headers.get("Content-Type") !== (voice === "system" ? "audio/wav" : "audio/mpeg")) {
    throw new Error("Recorded pronunciation unavailable");
  }
  return response.blob();
}
export const requestGooglePronunciation = (word, signal) => requestAudio(word, signal, "google");
// Windows' English voice, recorded by the local server and cached; used when the browser has no English voice.
export const requestSystemPronunciation = (word, signal) => requestAudio(word, signal, "system");

export function usePronunciation(lang = "en") {
  const [voices, setVoices] = useState({});
  const [cloudEnabled, setCloudEnabled] = useState(false);
  const [systemEnabled, setSystemEnabled] = useState(false);
  const [status, setStatus] = useState("");
  const [googleFailed,setGoogleFailed]=useState(false);
  const playback = useRef(null);
  const text = (key) => lang === "both" ? copy[key].join(" · ") : copy[key][Number(lang === "zh-TW")];

  const cancel = useCallback(() => {
    const current = playback.current;
    playback.current = null;
    current?.cancel();
  }, []);
  const stop = useCallback(() => {
    cancel();
    setStatus("");
  }, [cancel]);

  useEffect(() => {
    const speech = window.SpeechSynthesisUtterance && window.speechSynthesis;
    const refresh = () => setVoices(selectEnglishVoices(speech?.getVoices() ?? []));
    refresh();
    speech?.addEventListener("voiceschanged", refresh);
    const controller = new AbortController();
    fetch(endpoint, { headers: studyHeaders, signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((config) => {
        if (controller.signal.aborted) return;
        setCloudEnabled(config?.googleCloud === true);
        setSystemEnabled(config?.system === true);
      })
      .catch(() => {});
    return () => {
      speech?.removeEventListener("voiceschanged", refresh);
      controller.abort();
      cancel();
    };
  }, [cancel]);

  const providers = [];
  if (voices.local) providers.push({ id: "local", label: text("local") });
  else if (systemEnabled) providers.push({ id: "local", label: text("system") });
  if (voices.google) providers.push({ id: "google-browser", label: text("google-browser") });
  if (cloudEnabled) providers.push({ id: "google-cloud", label: text("google-cloud") });
  async function speak(word, requestedProvider = providers[0]?.id) {
    stop();
    setGoogleFailed(false);
    const term = word?.trim();
    if (!term) return;

    const speech = window.SpeechSynthesisUtterance && window.speechSynthesis;
    const { local, google } = selectEnglishVoices(speech?.getVoices() ?? []);

    function playVoice(voice, onError) {
      const utterance = new window.SpeechSynthesisUtterance(term);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = 0.9;
      const playing = { cancel: () => speech.cancel(), utterance };
      playback.current = playing;
      utterance.onend = () => {
        if (playback.current === playing) playback.current = null;
      };
      const fail = () => {
        if (playback.current !== playing) return;
        playback.current = null;
        onError();
      };
      utterance.onerror = fail;
      try {
        speech.speak(utterance);
      } catch {
        fail();
      }
    }

    // Fetch an audio file from the local server and play it; onFail runs if it never plays.
    async function playRecorded(fetchAudio, onFail) {
      const controller = new AbortController();
      const request = { cancel: () => controller.abort() };
      playback.current = request;
      const isCurrent = () => playback.current === request;
      const fallback = () => {
        if (!isCurrent()) return;
        cancel();
        onFail();
      };
      try {
        const blob = await fetchAudio(term, controller.signal);
        if (!isCurrent()) return;
        const audio = new Audio();
        const url = URL.createObjectURL(blob);
        request.cancel = () => {
          audio.pause();
          URL.revokeObjectURL(url);
        };
        audio.onended = () => {
          if (isCurrent()) cancel();
        };
        audio.onerror = fallback;
        audio.src = url;
        await audio.play();
        if (isCurrent()) setStatus("");
      } catch {
        fallback();
      }
    }

    function playLocal(afterGoogle = false) {
      if(afterGoogle) setGoogleFailed(true);
      if (local) {
        if (afterGoogle) setStatus(text("localFallback"));
        return playVoice(local, () => setStatus(text("localError")));
      }
      if (systemEnabled) return playRecorded(requestSystemPronunciation, () => setStatus(text("localError")));
      setStatus(text(afterGoogle ? "googleUnavailable" : "localUnavailable"));
    }

    if (requestedProvider === "google-browser") {
      if (google) playVoice(google, () => playLocal(true));
      else playLocal(true);
      return;
    }
    if (requestedProvider !== "google-cloud") return playLocal();
    if (!cloudEnabled) return playLocal(true);
    setStatus(text("loading"));
    return playRecorded(requestGooglePronunciation, () => playLocal(true));
  }

  return { speak, stop, providers, status,googleFailed };
}
