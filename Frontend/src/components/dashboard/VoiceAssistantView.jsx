import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, CloudSun, ListChecks, Loader2, Mic, MicOff, Phone, PhoneOff, Send, Stethoscope, Trash2, Volume2, VolumeX } from "lucide-react";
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
      `Hello ${name}. I'm your fish-health and pond advisor from Kanan Biotech. Tell me how your pond is doing today — you can ask about fish care, water quality, weather, or today's farm tasks.`,
    placeholder: "Type your question here...",
    startLabel: "Start voice call",
    listeningLabel: "Listening to you...",
    speakingLabel: "Speaking — mic will turn back on automatically",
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
      `নমস্কার ${name}। আমি কানন বায়োটেকের মৎস্য পরামর্শদাতা। আপনার পুকুর, মাছের স্বাস্থ্য, আজকের আবহাওয়া বা খামারের কাজ সম্পর্কে নির্দ্বিধায় বলুন।`,
    placeholder: "বাংলায় আপনার প্রশ্ন লিখুন...",
    startLabel: "কথা শুরু করুন",
    listeningLabel: "আপনার কথা শুনছি...",
    speakingLabel: "উত্তর দিচ্ছি — শেষ হলে মাইক নিজেই চালু হবে",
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
      `नमस्ते ${name}। मैं कानन बायोटेक से आपका मत्स्य सलाहकार हूँ। मछलियों की देखभाल, तालाब के पानी, आज के मौसम या अपने फार्म के कामों के बारे में पूछें।`,
    placeholder: "हिन्दी में अपना सवाल लिखें...",
    startLabel: "बात शुरू करें",
    listeningLabel: "आपकी बात सुन रहा हूँ...",
    speakingLabel: "बोल रहा हूँ — खत्म होते ही माइक फिर से चालू होगा",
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
  // Split on sentence endings (English '.', '!', '?', Bengali '।', Hindi '।').
  const raw = clean.match(/[^.!?।]+[.!?।]*/g) || [clean];
  const chunks = [];
  for (const part of raw) {
    const s = part.trim();
    if (!s) continue;
    // Merge very short leading fragments (< 18 chars) so intonation sounds natural.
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

export default function VoiceAssistantView({
  farmerName,
  weather,
  activities,
  voiceHistory,
  onAskVoice,
  onRefreshHistory,
  onClearHistory,
}) {
  const { language, t } = useLanguage();
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [inCall, setInCall] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [messages, setMessages] = useState([]);

  const recognitionRef = useRef(null);
  const scrollRef = useRef(null);
  const audioRef = useRef(null);
  const audioUrlRef = useRef(null);
  const ttsAbortRef = useRef(null);
  const inCallRef = useRef(false);
  const isThinkingRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const isListeningRef = useRef(false);
  const resumeTimerRef = useRef(null);
  const committedTranscriptRef = useRef("");
  const currentSessionFinalRef = useRef("");
  const pendingUtteranceRef = useRef("");
  const userStoppedToSendRef = useRef(false);
  const startListeningRef = useRef(() => {});
  const submitQuestionRef = useRef(() => {});

  const langConfig = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];
  const pendingActivities = activities.filter((a) => !a.completed).length;
  const speechSupported = Boolean(getSpeechRecognitionCtor());

  useEffect(() => {
    inCallRef.current = inCall;
  }, [inCall]);

  useEffect(() => {
    isThinkingRef.current = isThinking;
  }, [isThinking]);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  useEffect(() => {
    setMessages([
      {
        id: `greet-${language}`,
        role: "assistant",
        content: langConfig.greeting(farmerName),
        language,
        isGreeting: true,
      },
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, farmerName]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, isThinking]);

  const clearResumeTimer = useCallback(() => {
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  const stopRecognition = useCallback(() => {
    clearResumeTimer();
    const rec = recognitionRef.current;
    recognitionRef.current = null;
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
    isListeningRef.current = false;
    setIsListening(false);
  }, [clearResumeTimer]);

  const stopSpeaking = useCallback(() => {
    clearResumeTimer();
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
    isSpeakingRef.current = false;
    setIsSpeaking(false);
  }, [clearResumeTimer]);

  // Schedule microphone re-activation shortly after advisor finishes speaking
  // so speaker echo does not bleed into the next user utterance.
  const scheduleMicResume = useCallback(
    (delayMs = 450) => {
      clearResumeTimer();
      if (!inCallRef.current || !speechSupported) return;
      resumeTimerRef.current = setTimeout(() => {
        resumeTimerRef.current = null;
        if (
          inCallRef.current &&
          !isSpeakingRef.current &&
          !isThinkingRef.current &&
          !isListeningRef.current
        ) {
          startListeningRef.current();
        }
      }, delayMs);
    },
    [clearResumeTimer, speechSupported],
  );

  const speakFallbackBrowser = useCallback(
    (text, langCode, resumeAfter) => {
      if (typeof window === "undefined" || !window.speechSynthesis) {
        if (resumeAfter) scheduleMicResume(350);
        return;
      }
      const targetLang = (LANGUAGES.find((l) => l.code === langCode) || LANGUAGES[0]).speechLang;
      const clean = String(text)
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/[#_`]/g, "")
        .trim();

      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.lang = targetLang;
      utterance.rate = 0.94;
      utterance.pitch = 0.88; // Warm, deeper male register fallback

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

      utterance.onstart = () => {
        isSpeakingRef.current = true;
        setIsSpeaking(true);
      };
      utterance.onend = () => {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        if (resumeAfter) {
          scheduleMicResume(380);
        }
      };
      utterance.onerror = () => {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        if (resumeAfter) scheduleMicResume(450);
      };

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        if (resumeAfter) scheduleMicResume(450);
      }
    },
    [scheduleMicResume],
  );

  const speakText = useCallback(
    async (text, langCode = language, { resumeAfter = false } = {}) => {
      if (!text) {
        if (resumeAfter) scheduleMicResume(300);
        return;
      }
      stopSpeaking();
      stopRecognition();

      const controller = new AbortController();
      ttsAbortRef.current = controller;
      isSpeakingRef.current = true;
      setIsSpeaking(true);

      // Pipeline sentence-by-sentence: play sentence 1 immediately while
      // prefetching sentence 2+ in parallel for much faster first voice reply.
      const chunks = splitSpeechChunks(text);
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
            if (!playedAny && i === 0) {
              throw new Error("TTS unavailable");
            }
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
            audio.play().then(() => {
              playedAny = true;
            }).catch(done);
          });
        }

        isSpeakingRef.current = false;
        setIsSpeaking(false);
        if (resumeAfter && !controller.signal.aborted) {
          scheduleMicResume(320);
        }
      } catch (err) {
        if (controller.signal.aborted || err?.name === "AbortError") return;
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        if (!playedAny) {
          speakFallbackBrowser(text, langCode, resumeAfter);
        } else if (resumeAfter) {
          scheduleMicResume(320);
        }
      } finally {
        if (ttsAbortRef.current === controller) ttsAbortRef.current = null;
      }
    },
    [language, scheduleMicResume, speakFallbackBrowser, stopRecognition, stopSpeaking],
  );

  const startListening = useCallback(
    ({ preserveText = false } = {}) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setError("Voice input requires Chrome or Edge. You can type your question below.");
        inCallRef.current = false;
        setInCall(false);
        return;
      }

      stopSpeaking();
      stopRecognition();
      setError("");
      userStoppedToSendRef.current = false;
      currentSessionFinalRef.current = "";
      if (!preserveText) {
        committedTranscriptRef.current = "";
        pendingUtteranceRef.current = "";
        setTranscript("");
      }

      const recognition = new Ctor();
      recognition.lang = langConfig.speechLang;
      // Keep mic ON continuously until the USER manually turns it off to send.
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        isListeningRef.current = true;
        setIsListening(true);
      };

      recognition.onresult = (event) => {
        let sessionFinal = "";
        let interim = "";
        for (let i = 0; i < event.results.length; i += 1) {
          const chunk = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            sessionFinal += ` ${chunk}`;
          } else {
            interim += ` ${chunk}`;
          }
        }
        currentSessionFinalRef.current = sessionFinal.replace(/\s+/g, " ").trim();
        const combined = `${committedTranscriptRef.current} ${currentSessionFinalRef.current} ${interim}`
          .replace(/\s+/g, " ")
          .trim();
        pendingUtteranceRef.current = combined;
        setTranscript(combined);
      };

      recognition.onerror = (event) => {
        if (event.error === "no-speech" || event.error === "aborted") return;
        isListeningRef.current = false;
        setIsListening(false);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          inCallRef.current = false;
          setInCall(false);
          setError("Microphone access was blocked. Allow microphone permission in your browser settings.");
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        isListeningRef.current = false;
        setIsListening(false);

        // Save finalized text from this recognition cycle so nothing is lost
        // if Chrome auto-cycles continuous recognition during a long pause.
        committedTranscriptRef.current = `${committedTranscriptRef.current} ${currentSessionFinalRef.current}`
          .replace(/\s+/g, " ")
          .trim();
        currentSessionFinalRef.current = "";

        if (userStoppedToSendRef.current) {
          userStoppedToSendRef.current = false;
          const spoken = (pendingUtteranceRef.current || committedTranscriptRef.current).trim();
          committedTranscriptRef.current = "";
          pendingUtteranceRef.current = "";
          setTranscript("");
          if (spoken && !isThinkingRef.current) {
            submitQuestionRef.current(spoken);
          }
          return;
        }

        // User has NOT turned off the mic yet — keep it open and preserve text!
        if (inCallRef.current && !isSpeakingRef.current && !isThinkingRef.current) {
          resumeTimerRef.current = setTimeout(() => {
            resumeTimerRef.current = null;
            if (inCallRef.current && !isSpeakingRef.current && !isThinkingRef.current && !isListeningRef.current) {
              startListeningRef.current({ preserveText: true });
            }
          }, 200);
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        recognitionRef.current = null;
        isListeningRef.current = false;
        setIsListening(false);
      }
    },
    [langConfig.speechLang, stopRecognition, stopSpeaking],
  );

  const stopMicAndSend = useCallback(() => {
    const spoken = (pendingUtteranceRef.current || committedTranscriptRef.current).trim();
    userStoppedToSendRef.current = true;
    clearResumeTimer();
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
        return;
      } catch {
        // Fallback below if stop() throws
      }
    }
    userStoppedToSendRef.current = false;
    recognitionRef.current = null;
    isListeningRef.current = false;
    setIsListening(false);
    committedTranscriptRef.current = "";
    currentSessionFinalRef.current = "";
    pendingUtteranceRef.current = "";
    setTranscript("");
    if (spoken && !isThinkingRef.current) {
      submitQuestionRef.current(spoken);
    }
  }, [clearResumeTimer]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  const submitQuestion = useCallback(
    async (rawText) => {
      const question = String(rawText || "").trim();
      if (!question || isThinkingRef.current) return;
      setError("");
      setInput("");
      setTranscript("");
      stopRecognition();

      const userMsg = {
        id: crypto.randomUUID(),
        role: "user",
        content: question,
        language,
      };
      const historyPayload = messages
        .filter((m) => !m.isGreeting)
        .slice(-8)
        .map((m) => ({ role: m.role, content: m.content }));

      setMessages((prev) => [...prev, userMsg]);
      isThinkingRef.current = true;
      setIsThinking(true);

      try {
        const res = await onAskVoice({
          question,
          language,
          weather,
          history: historyPayload,
        });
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
        onRefreshHistory?.();

        if (autoSpeak) {
          // Turn mic back on automatically right after speaking completes
          // when a live voice call is active.
          speakText(res.reply, replyLang, { resumeAfter: inCallRef.current });
        } else if (inCallRef.current) {
          scheduleMicResume(400);
        }
      } catch (err) {
        isThinkingRef.current = false;
        setIsThinking(false);
        setError(err.message || "Unable to reach the advisor right now.");
        if (inCallRef.current) {
          inCallRef.current = false;
          setInCall(false);
        }
      }
    },
    [autoSpeak, language, messages, onAskVoice, onRefreshHistory, scheduleMicResume, speakText, stopRecognition, weather],
  );

  useEffect(() => {
    submitQuestionRef.current = submitQuestion;
  }, [submitQuestion]);

  useEffect(() => {
    return () => {
      inCallRef.current = false;
      stopRecognition();
      stopSpeaking();
    };
  }, [stopRecognition, stopSpeaking]);

  const startCall = () => {
    if (!speechSupported) {
      setError("Live voice requires Chrome or Edge. You can still type your question below.");
      return;
    }
    inCallRef.current = true;
    setInCall(true);
    startListening();
  };

  const endCall = () => {
    inCallRef.current = false;
    setInCall(false);
    userStoppedToSendRef.current = false;
    committedTranscriptRef.current = "";
    currentSessionFinalRef.current = "";
    pendingUtteranceRef.current = "";
    setTranscript("");
    stopRecognition();
    stopSpeaking();
  };

  const statusText = isListening
    ? langConfig.listeningLabel
    : isThinking
      ? langConfig.thinkingLabel
      : isSpeaking
        ? langConfig.speakingLabel
        : inCall
          ? "Call active — waiting to listen..."
          : `Ready · ${langConfig.label}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header>
        <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          <img
            src="/fish-doctor-logo.jpg"
            alt="Fish Doctor logo"
            className="size-10 rounded-xl border border-ink/10 bg-white object-contain p-0.5 shadow-xs"
          />
          {t("doc.deskTitle")}
        </h1>
      </header>

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Main Consultation Panel */}
        <div className="flex min-w-0 flex-col gap-5 xl:col-span-8">
          {/* Calm Live Consultation Bar (no sci-fi orb) */}
          <section className="overflow-hidden rounded-2xl border border-ink/10 bg-ink p-5 text-cream sm:p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-1 items-center gap-4">
                <div className="relative size-16 shrink-0">
                  <div
                    className={`grid size-16 place-items-center rounded-2xl bg-cream p-1.5 ring-2 transition-all ${
                      isListening
                        ? "ring-mint shadow-[0_0_20px_rgba(95,242,176,0.45)]"
                        : isSpeaking
                          ? "ring-mint"
                          : "ring-cream/20"
                    }`}
                  >
                    <LogoMark tone="light" className="size-full" />
                  </div>
                  {isListening && (
                    <span className="absolute -right-1 -bottom-1 flex h-6 items-center gap-0.5 rounded-full border-2 border-ink bg-mint px-1.5">
                      {[0, 0.14, 0.28].map((delay, idx) => (
                        <span
                          key={idx}
                          className="voice-bar h-3 w-0.5 rounded-full bg-ink"
                          style={{ animationDelay: `${delay}s` }}
                        />
                      ))}
                    </span>
                  )}
                  {!isListening && isSpeaking && (
                    <span className="absolute -right-1 -bottom-1 grid size-6 place-items-center rounded-full border-2 border-ink bg-mint text-ink">
                      <Volume2 className="size-3" />
                    </span>
                  )}
                  {!isListening && !isSpeaking && isThinking && (
                    <span className="absolute -right-1 -bottom-1 grid size-6 place-items-center rounded-full border-2 border-ink bg-mint text-ink">
                      <Loader2 className="size-3 animate-spin" />
                    </span>
                  )}
                  {!isListening && !isSpeaking && !isThinking && inCall && (
                    <span className="absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full border-2 border-ink bg-mint" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold tracking-tight text-cream">
                      {t("doc.advisorName")}
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${
                        inCall ? "bg-mint/20 text-mint" : "bg-cream/10 text-cream/65"
                      }`}
                    >
                      {inCall ? t("doc.liveCall") : t("doc.standby")}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm text-cream/75">{statusText}</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                {/* Compact Speaker Toggle */}
                <button
                  type="button"
                  onClick={() => {
                    if (autoSpeak) stopSpeaking();
                    setAutoSpeak((v) => !v);
                  }}
                  title={autoSpeak ? t("doc.speakerOn") : t("doc.muted")}
                  aria-label={autoSpeak ? t("doc.speakerOn") : t("doc.muted")}
                  className={`grid size-11 shrink-0 place-items-center rounded-full border transition-colors ${
                    autoSpeak
                      ? "border-cream/20 bg-ink-2 text-mint hover:border-mint/50"
                      : "border-cream/15 bg-ink-2 text-cream/45 hover:text-cream/80"
                  }`}
                >
                  {autoSpeak ? <Volume2 className="size-4.5" /> : <VolumeX className="size-4.5" />}
                </button>

                {!inCall ? (
                  <button
                    type="button"
                    onClick={startCall}
                    disabled={isThinking}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-mint px-5 text-sm font-semibold whitespace-nowrap text-ink transition-colors hover:bg-mint-soft disabled:opacity-50"
                  >
                    <Phone className="size-4" />
                    {langConfig.startLabel}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (isListening) {
                          stopMicAndSend();
                        } else if (isSpeaking) {
                          stopSpeaking();
                          scheduleMicResume(200);
                        } else {
                          startListening();
                        }
                      }}
                      className={`inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold whitespace-nowrap transition-colors ${
                        isListening
                          ? "bg-mint text-ink hover:bg-mint-soft"
                          : "border border-mint/40 bg-mint/15 text-mint hover:bg-mint/25"
                      }`}
                    >
                      {isListening ? <Send className="size-4" /> : <Mic className="size-4" />}
                      {isListening ? t("doc.offMicSend") : t("doc.turnOnMic")}
                    </button>
                    <button
                      type="button"
                      onClick={endCall}
                      title={t("doc.endCall")}
                      aria-label={t("doc.endCall")}
                      className="grid size-11 shrink-0 place-items-center rounded-full bg-red-600 text-white transition-colors hover:bg-red-700"
                    >
                      <PhoneOff className="size-4.5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {transcript && (
              <div className="mt-4 max-h-24 overflow-y-auto rounded-xl border border-mint/20 bg-ink-2/90 px-3.5 py-2.5">
                <p className="text-xs leading-relaxed break-words whitespace-pre-wrap text-mint italic [overflow-wrap:anywhere]">
                  “{transcript}”
                </p>
              </div>
            )}
          </section>

          {/* Conversation Transcript */}
          <section className="flex h-[440px] flex-col overflow-hidden rounded-2xl border border-ink/10 bg-paper">
            <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-5" aria-live="polite">
              {messages.map((m) =>
                m.role === "assistant" ? (
                  <div key={m.id} className="fade-in flex items-start gap-3">
                    <LogoMark
                      tone="light"
                      className="mt-0.5 size-8 shrink-0 rounded-full border border-ink/10 bg-white p-0.5"
                    />
                    <div className="max-w-[85%] min-w-0 rounded-2xl rounded-tl-sm border border-ink/8 bg-white px-4 py-3 text-sm leading-relaxed text-ink shadow-xs">
                      <p className={`break-words whitespace-pre-wrap [overflow-wrap:anywhere] ${m.language === "bn" ? "font-[var(--font-bangla)]" : ""}`}>{m.content}</p>
                      <button
                        type="button"
                        onClick={() => speakText(m.content, m.language, { resumeAfter: false })}
                        className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-emerald hover:text-ink"
                      >
                        <Volume2 className="size-3.5" /> {t("doc.listenAgain")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div key={m.id} className="fade-in flex justify-end">
                    <div className="max-w-[82%] min-w-0 rounded-2xl rounded-tr-sm bg-ink px-4 py-3 text-sm leading-relaxed text-cream">
                      <p className={`break-words whitespace-pre-wrap [overflow-wrap:anywhere] ${m.language === "bn" ? "font-[var(--font-bangla)]" : ""}`}>{m.content}</p>
                    </div>
                  </div>
                ),
              )}

              {isThinking && (
                <div className="flex items-center gap-3">
                  <span className="grid size-8 place-items-center rounded-lg bg-emerald/15 text-emerald">
                    <Loader2 className="size-4 animate-spin" />
                  </span>
                  <p className="text-xs text-ink/60">{langConfig.thinkingLabel}</p>
                </div>
              )}
            </div>

            {/* Common Questions */}
            <div className="no-scrollbar flex gap-2 overflow-x-auto border-t border-ink/8 bg-cream/40 px-4 py-2.5">
              {langConfig.suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => submitQuestion(s)}
                  disabled={isThinking}
                  className="shrink-0 rounded-full border border-ink/12 bg-white px-3 py-1 text-xs text-ink/75 transition-colors hover:border-emerald hover:text-emerald disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>

            {error && (
              <p role="alert" className="mx-4 mb-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                {error}
              </p>
            )}

            {/* Message Box */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitQuestion(input);
              }}
              className="flex items-center gap-2 border-t border-ink/10 bg-white p-3"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={langConfig.placeholder}
                maxLength={1500}
                className="h-10 min-w-0 flex-1 rounded-xl border border-ink/12 bg-cream/40 px-3.5 text-sm text-ink outline-none placeholder:text-ink/40 focus:border-emerald"
              />
              <button
                type="submit"
                disabled={!input.trim() || isThinking}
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
                  onClick={onClearHistory}
                  title="Clear history"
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
                voiceHistory.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => speakText(item.answer, item.language, { resumeAfter: false })}
                    className="block w-full rounded-xl border border-ink/8 bg-white p-3.5 text-left transition-colors hover:border-emerald/40"
                  >
                    <p className="line-clamp-2 text-xs font-semibold break-words text-ink [overflow-wrap:anywhere]">{item.question}</p>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed break-words text-ink/60 [overflow-wrap:anywhere]">{item.answer}</p>
                    <div className="mt-2 flex items-center justify-between text-[10px] text-ink/45">
                      <span>{item.date}</span>
                      <span className="uppercase">{item.language === "bn" ? "বাংলা" : item.language === "hi" ? "हिन्दी" : "EN"}</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
