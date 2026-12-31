import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  CloudSun,
  Copy,
  ImagePlus,
  ListChecks,
  Loader2,
  Mic,
  RotateCcw,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { compressImageFile } from "../../services/community.js";
import { synthesizeVoiceAudio } from "../../services/dashboard.js";
import { LogoMark } from "../Logo.jsx";
import { useLanguage } from "../../context/LanguageContext.jsx";

const LANGUAGES = [
  {
    code: "en",
    label: "English",
    nativeLabel: "English",
    speechLang: "en-IN",
    greeting: (name) =>
      `Hello ${name}. I'm your fish-health and pond advisor from Kanan Biotech. Tell me how your pond is doing today — type a message, tap the mic to speak, or upload a fish photo for instant AI analysis.`,
    placeholder: "Ask about fish health, water quality, or attach a photo...",
    listeningLabel: "Listening to you...",
    thinkingLabel: "Checking pond conditions...",
    suggestions: [
      "How should I manage my pond in today's weather?",
      "What is a safe oxygen level for fish?",
      "What farm tasks do I still have today?",
      "What should I do if ammonia rises?",
    ],
  },
  {
    code: "bn",
    label: "Bengali",
    nativeLabel: "বাংলা",
    speechLang: "bn-IN",
    greeting: (name) =>
      `নমস্কার ${name}। আমি কানন বায়োটেকের মৎস্য পরামর্শদাতা। লিখে প্রশ্ন করুন, মাইকে কথা বলুন অথবা মাছের ছবি আপলোড করে দ্রুত রোগ ও পরিচর্যার পরামর্শ নিন।`,
    placeholder: "বাংলায় প্রশ্ন লিখুন, বলুন বা ছবি যুক্ত করুন...",
    listeningLabel: "আপনার কথা শুনছি...",
    thinkingLabel: "তথ্য দেখছি...",
    suggestions: [
      "আজকের আবহাওয়ায় পুকুরের যত্ন কীভাবে নেব?",
      "মাছের জন্য অক্সিজেনের মাত্রা কত হওয়া উচিত?",
      "আজ আমার কী কী কাজ বাকি আছে?",
      "পুকুরে অ্যামোনিয়া বাড়লে কী করব?",
    ],
  },
  {
    code: "hi",
    label: "Hindi",
    nativeLabel: "हिन्दी",
    speechLang: "hi-IN",
    greeting: (name) =>
      `नमस्ते ${name}। मैं कानन बायोटेक से आपका मत्स्य सलाहकार हूँ। लिखकर पूछें, माइक पर बोलें, या मछली/तालाब की फोटो भेजकर तुरंत AI सलाह लें।`,
    placeholder: "हिन्दी में सवाल लिखें, बोलें या फोटो जोड़ें...",
    listeningLabel: "आपकी बात सुन रहा हूँ...",
    thinkingLabel: "जानकारी देख रहा हूँ...",
    suggestions: [
      "आज के मौसम में तालाब की देखभाल कैसे करें?",
      "मछली के लिए सही ऑक्सीजन स्तर क्या है?",
      "आज मेरे कौन से काम बाकी हैं?",
      "तालाब में अमोनिया बढ़ने पर क्या करें?",
    ],
  },
];

function splitSpeechChunks(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const raw = clean.match(/[^.!?।]+[.!?।]*/g) || [clean];
  const chunks = [];
  for (const part of raw) {
    const s = part.trim();
    if (!s) continue;
    if (chunks.length > 0 && chunks[chunks.length - 1].length < 18) {
      chunks[chunks.length - 1] = `${chunks[chunks.length - 1]} ${s}`;
    } else {
      chunks.push(s);
    }
  }
  return chunks.length ? chunks : [clean];
}

function getSpeechRecognitionCtor() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function estimateDataUrlKb(dataUrl) {
  if (!dataUrl) return 0;
  const commaIdx = dataUrl.indexOf(",");
  const base64Len = commaIdx >= 0 ? dataUrl.length - commaIdx - 1 : dataUrl.length;
  return Math.max(1, Math.round((base64Len * 3) / 4 / 1024));
}

function renderFormattedInline(text) {
  const segments = String(text || "").split(/(\*\*[^*]+\*\*)/g);
  return segments.map((seg, i) => {
    if (seg.startsWith("**") && seg.endsWith("**") && seg.length > 4) {
      return (
        <strong key={i} className="font-semibold text-ink">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    return seg;
  });
}

function FormattedReply({ text, className = "" }) {
  const lines = String(text || "").split(/\r?\n/);
  return (
    <div className={`space-y-1.5 break-words [overflow-wrap:anywhere] ${className}`}>
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        const bulletMatch = /^[-*•]\s+(.*)$/.exec(trimmed);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-emerald" />
              <p className="min-w-0 flex-1">{renderFormattedInline(bulletMatch[1])}</p>
            </div>
          );
        }
        return <p key={idx}>{renderFormattedInline(trimmed)}</p>;
      })}
    </div>
  );
}

export default function VoiceAssistantView({
  farmerName,
  weather,
  activities,
  voiceHistory,
  onAskVoice,
  onLoadSession,
  onDeleteSession,
  onRefreshHistory,
  onClearHistory,
}) {
  const { language, t } = useLanguage();
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [isDictating, setIsDictating] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState(null);
  const [input, setInput] = useState("");
  const [attachedImage, setAttachedImage] = useState(null); // { dataUrl, sizeKb, name }
  const [compressingImage, setCompressingImage] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [loadingSessionId, setLoadingSessionId] = useState("");
  const [error, setError] = useState("");
  const [messages, setMessages] = useState([]);

  const activeSessionIdRef = useRef(null);
  const dictateRef = useRef(null);
  const dictateBaseInputRef = useRef("");
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);
  const scrollRef = useRef(null);
  const audioRef = useRef(null);
  const audioUrlRef = useRef(null);
  const ttsAbortRef = useRef(null);
  const isThinkingRef = useRef(false);

  const langConfig = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];
  const pendingActivities = activities.filter((a) => !a.completed).length;
  const speakerActive = autoSpeak || isSpeaking;

  useEffect(() => {
    isThinkingRef.current = isThinking;
  }, [isThinking]);

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  const makeGreeting = useCallback(
    () => [
      {
        id: `greet-${language}`,
        role: "assistant",
        content: langConfig.greeting(farmerName),
        language,
        isGreeting: true,
      },
    ],
    [farmerName, langConfig, language],
  );

  useEffect(() => {
    if (!activeSessionIdRef.current) {
      setMessages(makeGreeting());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, farmerName]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, isThinking]);

  // Auto-resize composer textarea cleanly (1–4 lines max)
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 108)}px`;
  }, [input]);

  const stopDictation = useCallback(() => {
    const rec = dictateRef.current;
    dictateRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onend = null;
      rec.onerror = null;
      try {
        rec.abort();
      } catch {
        // Ignore abort errors
      }
    }
    setIsDictating(false);
  }, []);

  const stopSpeaking = useCallback(() => {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      try {
        audioRef.current.pause();
        audioRef.current.src = "";
      } catch {
        // Ignore pause errors
      }
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      try {
        URL.revokeObjectURL(audioUrlRef.current);
      } catch {
        // Ignore revoke errors
      }
      audioUrlRef.current = null;
    }
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // Ignore synthesis errors
    }
    setIsSpeaking(false);
    setSpeakingMessageId(null);
  }, []);

  const speakFallbackBrowser = useCallback((text, langCode) => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    const targetLang = (LANGUAGES.find((l) => l.code === langCode) || LANGUAGES[0]).speechLang;
    const clean = String(text)
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/[#_`]/g, "")
      .trim();

    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = targetLang;
    utterance.rate = 0.94;
    utterance.pitch = 0.88;

    const voices = window.speechSynthesis.getVoices() || [];
    const maleHints = [
      "prabhat", "bashkar", "madhur", "ravi", "rishi", "male",
      "david", "daniel", "george", "alex", "hemant", "arjun", "surya",
    ];
    const langVoices = voices.filter((v) =>
      v.lang.toLowerCase().startsWith(langCode.toLowerCase()),
    );
    const exactMale =
      langVoices.find((v) => maleHints.some((h) => v.name.toLowerCase().includes(h))) ||
      voices.find(
        (v) =>
          v.lang.toLowerCase() === targetLang.toLowerCase() &&
          maleHints.some((h) => v.name.toLowerCase().includes(h)),
      ) ||
      langVoices[0];
    if (exactMale) utterance.voice = exactMale;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => {
      setIsSpeaking(false);
      setSpeakingMessageId(null);
    };
    utterance.onerror = () => {
      setIsSpeaking(false);
      setSpeakingMessageId(null);
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsSpeaking(false);
      setSpeakingMessageId(null);
    }
  }, []);

  const speakText = useCallback(
    async (text, langCode = language, messageId = null) => {
      if (!text) return;
      stopSpeaking();
      stopDictation();

      const controller = new AbortController();
      ttsAbortRef.current = controller;
      setIsSpeaking(true);
      setSpeakingMessageId(messageId);

      const cleanForTts = String(text)
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/^[•*-]\s+/gm, "");
      const chunks = splitSpeechChunks(cleanForTts);
      const audioPromises = chunks.map((chunk) =>
        synthesizeVoiceAudio({
          text: chunk,
          language: langCode,
          signal: controller.signal,
        }).catch(() => null),
      );

      let playedAny = false;
      try {
        for (let i = 0; i < audioPromises.length; i += 1) {
          const blob = await audioPromises[i];
          if (controller.signal.aborted) return;
          if (!blob) {
            if (!playedAny && i === 0) throw new Error("TTS unavailable");
            continue;
          }

          await new Promise((resolve) => {
            const objectUrl = URL.createObjectURL(blob);
            audioUrlRef.current = objectUrl;
            const audio = new Audio(objectUrl);
            audioRef.current = audio;

            const done = () => {
              if (audioRef.current === audio) audioRef.current = null;
              if (audioUrlRef.current === objectUrl) {
                URL.revokeObjectURL(objectUrl);
                audioUrlRef.current = null;
              }
              resolve();
            };
            audio.onended = done;
            audio.onerror = done;
            audio
              .play()
              .then(() => {
                playedAny = true;
              })
              .catch(done);
          });
        }
        setIsSpeaking(false);
        setSpeakingMessageId(null);
      } catch (err) {
        if (controller.signal.aborted || err?.name === "AbortError") return;
        setIsSpeaking(false);
        if (!playedAny) {
          speakFallbackBrowser(cleanForTts, langCode);
        } else {
          setSpeakingMessageId(null);
        }
      } finally {
        if (ttsAbortRef.current === controller) ttsAbortRef.current = null;
      }
    },
    [language, speakFallbackBrowser, stopDictation, stopSpeaking],
  );

  // Inline ChatGPT-style Composer Microphone Dictation (works with or without a photo!)
  const toggleComposerMic = useCallback(() => {
    if (isDictating) {
      stopDictation();
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError("Voice input requires Chrome or Edge. You can type or attach a photo.");
      return;
    }
    stopSpeaking();
    setError("");

    dictateBaseInputRef.current = input.trim();
    const recognition = new Ctor();
    recognition.lang = langConfig.speechLang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsDictating(true);

    recognition.onresult = (event) => {
      let spoken = "";
      for (let i = 0; i < event.results.length; i += 1) {
        spoken += ` ${event.results[i][0].transcript}`;
      }
      const cleanSpoken = spoken.replace(/\s+/g, " ").trim();
      const base = dictateBaseInputRef.current;
      setInput(base ? `${base} ${cleanSpoken}` : cleanSpoken);
    };

    recognition.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      setIsDictating(false);
      dictateRef.current = null;
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setError("Microphone access was blocked. Allow microphone permission in your browser settings.");
      }
    };

    recognition.onend = () => {
      dictateRef.current = null;
      setIsDictating(false);
    };

    dictateRef.current = recognition;
    try {
      recognition.start();
    } catch {
      dictateRef.current = null;
      setIsDictating(false);
    }
  }, [input, isDictating, langConfig.speechLang, stopDictation, stopSpeaking]);

  // Client-side image compression: max 768px JPEG @ 0.74 keeps fish lesions sharp
  // while minimizing upload size & vision tokens.
  const handleImageFile = useCallback(async (file) => {
    if (!file) return;
    if (!file.type?.startsWith("image/")) {
      setError("Please select a valid image file (JPG, PNG, or WebP).");
      return;
    }
    setError("");
    setCompressingImage(true);
    try {
      const dataUrl = await compressImageFile(file, { maxDim: 768, quality: 0.74 });
      setAttachedImage({
        dataUrl,
        sizeKb: estimateDataUrlKb(dataUrl),
        name: file.name || "photo.jpg",
      });
    } catch (err) {
      setError(err.message || "Could not process image.");
    } finally {
      setCompressingImage(false);
    }
  }, []);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) handleImageFile(file);
  };

  const handlePaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type?.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          handleImageFile(file);
          return;
        }
      }
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type?.startsWith("image/")) {
      handleImageFile(file);
    }
  };

  const submitQuestion = useCallback(
    async (rawText, imageOverride = undefined) => {
      const imagePayload = imageOverride === undefined ? attachedImage : imageOverride;
      const question = String(rawText || "").trim();
      const hasImage = Boolean(imagePayload?.dataUrl);
      if ((!question && !hasImage) || isThinkingRef.current) return;

      stopDictation();
      setError("");
      setInput("");
      if (imageOverride === undefined) setAttachedImage(null);

      const userMsg = {
        id: crypto.randomUUID(),
        role: "user",
        content: question,
        imageUrl: hasImage ? imagePayload.dataUrl : null,
        language,
      };

      // Send only the last 4 short text turns (no past images!) to save API tokens.
      const historyPayload = messages
        .filter((m) => !m.isGreeting && m.content)
        .slice(-4)
        .map((m) => ({
          role: m.role,
          content: String(m.content).slice(0, 240),
        }));

      setMessages((prev) => [...prev, userMsg]);
      isThinkingRef.current = true;
      setIsThinking(true);
      setIsAnalyzingPhoto(hasImage);

      try {
        const res = await onAskVoice({
          question,
          language,
          weather,
          history: historyPayload,
          session_id: activeSessionIdRef.current || undefined,
          image: hasImage ? imagePayload.dataUrl : undefined,
        });
        if (res.session_id) {
          activeSessionIdRef.current = res.session_id;
          setActiveSessionId(res.session_id);
        }
        const replyLang = res.language || language;
        const advisorMsg = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: res.reply,
          language: replyLang,
        };
        setMessages((prev) => [...prev, advisorMsg]);
        isThinkingRef.current = false;
        setIsThinking(false);
        setIsAnalyzingPhoto(false);
        onRefreshHistory?.();

        if (autoSpeak) {
          speakText(res.reply, replyLang, advisorMsg.id);
        }
      } catch (err) {
        isThinkingRef.current = false;
        setIsThinking(false);
        setIsAnalyzingPhoto(false);
        setError(err.message || "Unable to reach the advisor right now.");
      }
    },
    [attachedImage, autoSpeak, language, messages, onAskVoice, onRefreshHistory, speakText, stopDictation, weather],
  );

  useEffect(() => {
    return () => {
      stopDictation();
      stopSpeaking();
    };
  }, [stopDictation, stopSpeaking]);

  const handleNewChat = () => {
    stopDictation();
    stopSpeaking();
    setAttachedImage(null);
    setInput("");
    setError("");
    activeSessionIdRef.current = null;
    setActiveSessionId(null);
    setMessages(makeGreeting());
  };

  const handleOpenSession = async (sessionItem) => {
    const sid = sessionItem?.session_id || sessionItem?.id;
    if (!sid || !onLoadSession) return;
    stopDictation();
    stopSpeaking();
    setError("");
    setLoadingSessionId(sid);
    try {
      const full = await onLoadSession(sid);
      const loadedMessages = Array.isArray(full?.messages) ? full.messages : [];
      const nextSessionId = full?.is_legacy ? null : full?.session_id || sid;
      activeSessionIdRef.current = nextSessionId;
      setActiveSessionId(nextSessionId);
      setMessages([...makeGreeting(), ...loadedMessages]);
    } catch (err) {
      setError(err.message || "Could not open saved consultation.");
    } finally {
      setLoadingSessionId("");
    }
  };

  const handleDeleteOneSession = async (e, sid) => {
    e.stopPropagation();
    if (!sid || !onDeleteSession) return;
    await onDeleteSession(sid);
    if (activeSessionIdRef.current === sid) {
      handleNewChat();
    }
  };

  const handleClearAllSessions = async () => {
    await onClearHistory?.();
    handleNewChat();
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? "" : prev)), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header>
        <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          <img
            src="/fish-doctor-logo.png"
            alt="Fish Doctor logo"
            className="size-10 rounded-xl border border-ink/10 bg-white object-contain p-1 shadow-xs"
          />
          {t("doc.deskTitle")}
        </h1>
      </header>

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Main ChatGPT-Style Consultation Panel */}
        <div className="flex min-w-0 flex-col xl:col-span-8">
          <section
            onDragOver={(e) => {
              e.preventDefault();
              if (!dragActive) setDragActive(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setDragActive(false);
            }}
            onDrop={handleDrop}
            className={`relative flex h-[620px] flex-col overflow-hidden rounded-2xl border bg-paper transition-colors ${
              dragActive ? "border-emerald ring-2 ring-emerald/25" : "border-ink/10"
            }`}
          >
            {/* Slim Chat Header */}
            <div className="flex items-center justify-between gap-2 border-b border-ink/8 bg-white/80 px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate text-xs font-semibold text-ink">{t("doc.chatTitle")}</span>
                <span className="hidden rounded-full bg-emerald/10 px-2 py-0.5 text-[10px] font-medium text-emerald sm:inline-flex">
                  {t("doc.chatBadge")}
                </span>
                {isDictating && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600">
                    <span className="size-1.5 animate-pulse rounded-full bg-red-500" />
                    {langConfig.listeningLabel}
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (isSpeaking || autoSpeak) {
                      stopSpeaking();
                      setAutoSpeak(false);
                    } else {
                      setAutoSpeak(true);
                    }
                  }}
                  title={speakerActive ? t("doc.speakerOn") : t("doc.muted")}
                  aria-label={speakerActive ? t("doc.speakerOn") : t("doc.muted")}
                  className={`grid size-8 place-items-center rounded-lg border transition-colors ${
                    speakerActive
                      ? "border-emerald/25 bg-emerald/10 text-emerald hover:bg-emerald/15"
                      : "border-ink/10 bg-white text-ink/40 hover:text-ink/75"
                  }`}
                >
                  {speakerActive ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
                </button>
                {messages.length > 1 && (
                  <button
                    type="button"
                    onClick={handleNewChat}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-ink/10 bg-white px-2.5 text-[11px] font-medium text-ink/65 transition-colors hover:bg-cream hover:text-ink"
                  >
                    <RotateCcw className="size-3" /> {t("doc.newChat")}
                  </button>
                )}
              </div>
            </div>

            {dragActive && (
              <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center bg-mint/15 backdrop-blur-[2px]">
                <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-emerald bg-white/95 px-6 py-5 text-emerald shadow-md">
                  <ImagePlus className="size-7" />
                  <p className="text-sm font-semibold">{t("doc.dropPhoto")}</p>
                </div>
              </div>
            )}

            {/* Messages */}
            <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-5" aria-live="polite">
              {messages.map((m) =>
                m.role === "assistant" ? (
                  <div key={m.id} className="fade-in flex items-start gap-3">
                    <LogoMark
                      tone="light"
                      className="mt-0.5 size-8 shrink-0 rounded-full border border-ink/10 bg-white p-0.5"
                    />
                    <div className="max-w-[86%] min-w-0 rounded-2xl rounded-tl-sm border border-ink/8 bg-white px-4 py-3 text-sm leading-relaxed text-ink shadow-xs">
                      <FormattedReply
                        text={m.content}
                        className={m.language === "bn" ? "font-[var(--font-bangla)]" : ""}
                      />

                      <div className="mt-2 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (isSpeaking && speakingMessageId === m.id) {
                              stopSpeaking();
                            } else {
                              speakText(m.content, m.language, m.id);
                            }
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald hover:text-ink"
                        >
                          {isSpeaking && speakingMessageId === m.id ? (
                            <>
                              <Square className="size-3 fill-current" /> {t("doc.stopAudio")}
                            </>
                          ) : (
                            <>
                              <Volume2 className="size-3.5" /> {t("doc.listenAgain")}
                            </>
                          )}
                        </button>
                        {!m.isGreeting && (
                          <button
                            type="button"
                            onClick={() => handleCopy(m.id, m.content)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-ink/45 hover:text-ink"
                          >
                            {copiedId === m.id ? (
                              <>
                                <Check className="size-3 text-emerald" /> {t("doc.copied")}
                              </>
                            ) : (
                              <>
                                <Copy className="size-3" /> {t("doc.copy")}
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div key={m.id} className="fade-in flex justify-end">
                    <div className="max-w-[82%] min-w-0 rounded-2xl rounded-tr-sm bg-ink px-4 py-3 text-sm leading-relaxed text-cream">
                      {m.imageUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(m.imageUrl)}
                          className="mb-2 block overflow-hidden rounded-xl border border-cream/15 bg-black/20"
                        >
                          <img
                            src={m.imageUrl}
                            alt="Uploaded aquafarming photo"
                            className="max-h-48 w-auto rounded-xl object-cover"
                          />
                        </button>
                      )}
                      {m.content ? (
                        <p className={`break-words whitespace-pre-wrap [overflow-wrap:anywhere] ${m.language === "bn" ? "font-[var(--font-bangla)]" : ""}`}>
                          {m.content}
                        </p>
                      ) : (
                        (m.imageUrl || m.has_image) && (
                          <p className="text-xs text-cream/70 italic">Sent photo for analysis</p>
                        )
                      )}
                      {!m.imageUrl && m.has_image && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[10px] text-cream/65">
                          <ImagePlus className="size-3" /> Photo analyzed
                        </p>
                      )}
                    </div>
                  </div>
                ),
              )}

              {isThinking && (
                <div className="flex items-center gap-3">
                  <span className="grid size-8 place-items-center rounded-lg bg-emerald/15 text-emerald">
                    <Loader2 className="size-4 animate-spin" />
                  </span>
                  <p className="text-xs text-ink/60">
                    {isAnalyzingPhoto ? t("doc.analyzingPhoto") : langConfig.thinkingLabel}
                  </p>
                </div>
              )}
            </div>

            {/* Common Questions */}
            <div className="no-scrollbar flex gap-2 overflow-x-auto border-t border-ink/8 bg-cream/40 px-4 py-2.5">
              {langConfig.suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => submitQuestion(s, null)}
                  disabled={isThinking}
                  className="shrink-0 rounded-full border border-ink/12 bg-white px-3 py-1 text-xs text-ink/75 transition-colors hover:border-emerald hover:text-emerald disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>

            {error && (
              <p role="alert" className="mx-4 mt-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                {error}
              </p>
            )}

            {/* Attached Photo Preview Chip */}
            {(attachedImage || compressingImage) && (
              <div className="mx-3 mt-2 flex items-center gap-3 rounded-xl border border-emerald/25 bg-mint/10 p-2">
                {compressingImage ? (
                  <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-white text-emerald">
                    <Loader2 className="size-4 animate-spin" />
                  </div>
                ) : (
                  <img
                    src={attachedImage.dataUrl}
                    alt="Selected preview"
                    className="size-12 shrink-0 rounded-lg border border-ink/10 object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-ink">
                    {compressingImage
                      ? "Optimizing photo..."
                      : `${t("doc.photoReady")} · ~${attachedImage.sizeKb} KB`}
                  </p>
                  <p className="truncate text-[11px] text-ink/60">{t("doc.photoHint")}</p>
                </div>
                {!compressingImage && (
                  <button
                    type="button"
                    onClick={() => setAttachedImage(null)}
                    aria-label="Remove attached photo"
                    className="grid size-7 shrink-0 place-items-center rounded-lg text-ink/50 hover:bg-white hover:text-red-600"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>
            )}

            {/* ChatGPT-Style Multimodal Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitQuestion(input);
              }}
              className="flex items-end gap-2 border-t border-ink/10 bg-white p-3"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleFileChange}
              />

              {/* Photo Upload Button */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isThinking || compressingImage}
                title={t("doc.uploadPhoto")}
                aria-label={t("doc.uploadPhoto")}
                className={`grid size-10 shrink-0 place-items-center rounded-xl border transition-colors disabled:opacity-40 ${
                  attachedImage
                    ? "border-emerald bg-emerald/10 text-emerald"
                    : "border-ink/12 bg-cream/40 text-ink/70 hover:border-emerald hover:text-emerald"
                }`}
              >
                <ImagePlus className="size-4.5" />
              </button>

              {/* Inline Voice Mic Button */}
              <button
                type="button"
                onClick={toggleComposerMic}
                disabled={isThinking}
                title={isDictating ? t("doc.stopMic") : t("doc.micInput")}
                aria-label={isDictating ? t("doc.stopMic") : t("doc.micInput")}
                className={`grid size-10 shrink-0 place-items-center rounded-xl border transition-colors disabled:opacity-40 ${
                  isDictating
                    ? "border-red-500 bg-red-500 text-white shadow-sm"
                    : "border-ink/12 bg-cream/40 text-ink/70 hover:border-emerald hover:text-emerald"
                }`}
              >
                {isDictating ? <Square className="size-3.5 fill-current" /> : <Mic className="size-4.5" />}
              </button>

              {/* Auto-growing Textarea */}
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onPaste={handlePaste}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if ((input.trim() || attachedImage) && !isThinking && !compressingImage) {
                      submitQuestion(input);
                    }
                  }
                }}
                placeholder={attachedImage ? t("doc.photoHint") : langConfig.placeholder}
                maxLength={1500}
                className="max-h-28 min-h-10 min-w-0 flex-1 resize-none rounded-xl border border-ink/12 bg-cream/40 px-3.5 py-2.5 text-sm leading-snug text-ink outline-none placeholder:text-ink/40 focus:border-emerald"
              />

              {/* Send Button */}
              <button
                type="submit"
                disabled={(!input.trim() && !attachedImage) || isThinking || compressingImage}
                aria-label="Send question"
                className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald text-cream transition-colors hover:bg-ink disabled:opacity-35"
              >
                <Send className="size-4" />
              </button>
            </form>
          </section>
        </div>

        {/* Side Column: Farm Snapshot & Past Consultations */}
        <aside className="flex min-w-0 flex-col gap-5 xl:col-span-4">
          <div className="rounded-2xl border border-ink/10 bg-paper p-5">
            <h2 className="text-xs font-semibold tracking-wider text-ink/55 uppercase">
              {t("doc.snapshot")}
            </h2>
            <div className="mt-3 space-y-2.5">
              <div className="flex items-center gap-3 rounded-xl border border-ink/8 bg-white px-3.5 py-3">
                <CloudSun className="size-5 shrink-0 text-emerald" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">
                    {weather ? `${weather.location} · ${Math.round(weather.temperature_c)}°C` : "Weather loading"}
                  </p>
                  <p className="truncate text-xs text-ink/55">
                    {weather?.condition || "Updating conditions"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-ink/8 bg-white px-3.5 py-3">
                <ListChecks className="size-5 shrink-0 text-emerald" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">
                    {pendingActivities} pending task{pendingActivities === 1 ? "" : "s"}
                  </p>
                  <p className="text-xs text-ink/55">
                    {activities.length} total scheduled today
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-1 flex-col rounded-2xl border border-ink/10 bg-paper p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-xs font-semibold tracking-wider text-ink/55 uppercase">
                  <BookOpen className="size-3.5 text-emerald" /> {t("doc.pastConsultations")}
                </h2>
                <p className="mt-0.5 text-xs text-ink/50">{t("doc.tapToListen")}</p>
              </div>
              {voiceHistory.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAllSessions}
                  title="Clear all chats"
                  className="grid size-8 place-items-center rounded-lg text-ink/40 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>

            <div className="mt-4 max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
              {voiceHistory.length === 0 ? (
                <p className="rounded-xl border border-dashed border-ink/15 bg-white px-4 py-8 text-center text-xs text-ink/50">
                  {t("doc.noHistory")}
                </p>
              ) : (
                voiceHistory.map((item) => {
                  const sid = item.session_id || item.id;
                  const isActive = activeSessionId && activeSessionId === sid;
                  const isLoading = loadingSessionId === sid;
                  const msgCount = Number(item.message_count || 0);
                  const turns = msgCount > 0 ? Math.max(1, Math.round(msgCount / 2)) : 0;
                  return (
                    <div
                      key={sid}
                      className={`group rounded-xl border p-3.5 transition-colors ${
                        isActive
                          ? "border-emerald bg-mint/12 shadow-xs"
                          : "border-ink/8 bg-white hover:border-emerald/40"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenSession(item)}
                          disabled={isLoading}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="line-clamp-2 text-xs font-semibold break-words text-ink [overflow-wrap:anywhere]">
                            {item.title || item.question}
                          </p>
                          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed break-words text-ink/60 [overflow-wrap:anywhere]">
                            {item.answer}
                          </p>
                        </button>
                        {onDeleteSession && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteOneSession(e, sid)}
                            title="Delete chat"
                            aria-label="Delete chat"
                            className="grid size-6 shrink-0 place-items-center rounded-md text-ink/30 opacity-100 transition-colors hover:bg-red-50 hover:text-red-600 sm:opacity-0 sm:group-hover:opacity-100"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[10px] text-ink/45">
                        <div className="flex items-center gap-1.5">
                          <span>{item.date}</span>
                          {turns > 0 && (
                            <span className="rounded-full bg-cream px-1.5 py-0.5 font-medium text-ink/60">
                              {turns} {turns === 1 ? "msg" : "msgs"}
                            </span>
                          )}
                          {item.has_image && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-cream px-1.5 py-0.5 font-medium text-ink/65">
                              <ImagePlus className="size-2.5" /> Photo
                            </span>
                          )}
                        </div>
                        <span className="uppercase">
                          {isLoading ? (
                            <Loader2 className="size-3 animate-spin text-emerald" />
                          ) : item.language === "bn" ? (
                            "বাংলা"
                          ) : item.language === "hi" ? (
                            "हिन्दी"
                          ) : (
                            "EN"
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Lightweight Full-Size Photo Lightbox */}
      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxUrl("")}
          className="fixed inset-0 z-[90] grid place-items-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div className="relative max-h-[90vh] max-w-3xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxUrl("")}
              aria-label="Close photo preview"
              className="absolute -top-3 -right-3 grid size-9 place-items-center rounded-full bg-white text-ink shadow-md hover:bg-mint"
            >
              <X className="size-4" />
            </button>
            <img
              src={lightboxUrl}
              alt="Uploaded fish photo preview"
              className="max-h-[85vh] w-auto rounded-2xl border border-white/20 object-contain shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
