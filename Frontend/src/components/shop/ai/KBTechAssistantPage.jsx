import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  Award,
  BarChart3,
  Camera,
  Check,
  Copy,
  Fish,
  FolderOpen,
  Home,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  MapPin,
  Menu,
  Mic,
  Search,
  ShoppingBag,
  Sparkles,
  Square,
  SquarePen,
  Stethoscope,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { compressImageFile, formatINR } from "../../../services/community.js";
import {
  askVoiceAssistant,
  clearVoiceHistory,
  deleteVoiceSession,
  fetchVoiceHistory,
  fetchVoiceSession,
  fetchWeather,
  synthesizeVoiceAudio,
} from "../../../services/dashboard.js";
import { streamChat } from "../../../services/chat.js";
import {
  answerFromCompanyKnowledge,
  classifyAssistantIntent,
  generateChatTitle,
  readAssistantSessions,
  saveAssistantSessions,
  searchNearbyProducts,
} from "./assistantAgent.js";

const GUEST_QUESTION_LIMIT = 5;
const GUEST_COUNT_KEY = "kbtech-guest-questions-used";

function readGuestCount() {
  if (typeof window === "undefined") return 0;
  try {
    const val = Number(window.localStorage.getItem(GUEST_COUNT_KEY) || "0");
    return Number.isFinite(val) && val > 0 ? Math.min(val, GUEST_QUESTION_LIMIT) : 0;
  } catch {
    return 0;
  }
}

function saveGuestCount(count) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      GUEST_COUNT_KEY,
      String(Math.min(Math.max(0, count), GUEST_QUESTION_LIMIT)),
    );
  } catch {
    // ignore storage errors
  }
}

const LANGUAGES = [
  {
    code: "en",
    short: "EN",
    label: "English",
    speechLang: "en-IN",
    placeholder: "Ask KBTech Assistant...",
    listening: "Listening...",
    suggestions: [
      { label: "I need rohu fish nearby", tag: "Market Agent" },
      { label: "Lowest price prawn & catla", tag: "Find Fish" },
      { label: "What should I do if pond ammonia rises?", tag: "Fish Doctor" },
      { label: "Who are the directors of KBTech?", tag: "Company Info" },
    ],
  },
  {
    code: "bn",
    short: "বাংলা",
    label: "বাংলা",
    speechLang: "bn-IN",
    placeholder: "KBTech Assistant-কে লিখুন...",
    listening: "শুনছি...",
    suggestions: [
      { label: "আমার কাছে রুই মাছ দরকার", tag: "মাছ খুঁজুন" },
      { label: "পুকুরে অ্যামোনিয়া বাড়লে কী করব?", tag: "ফিশ ডক্টর" },
      { label: "মাছের জন্য সঠিক অক্সিজেন ও হার্ডনেস কত?", tag: "পুকুরের যত্ন" },
      { label: "KBTech কোম্পানির ডিরেক্টর কারা?", tag: "কোম্পানি" },
    ],
  },
  {
    code: "hi",
    short: "हिन्दी",
    label: "हिन्दी",
    speechLang: "hi-IN",
    placeholder: "KBTech Assistant से पूछें...",
    listening: "सुन रहा हूँ...",
    suggestions: [
      { label: "मुझे पास में रोहू मछली चाहिए", tag: "मार्केट" },
      { label: "तालाब में अमोनिया बढ़ने पर क्या करें?", tag: "फिश डॉक्टर" },
      { label: "मछली के लिए सही pH और हार्डनेस क्या है?", tag: "तालाब देखभाल" },
      { label: "KBTech कंपनी के बारे में बताएं", tag: "कंपनी" },
    ],
  },
];

function getSpeechRecognitionCtor() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function FormattedText({ text }) {
  const lines = String(text || "").split(/\r?\n/);
  return (
    <div className="space-y-1.5 text-sm leading-relaxed break-words [overflow-wrap:anywhere]">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        const bullet = /^[-*•]\s+(.*)$/.exec(trimmed);
        const content = bullet ? bullet[1] : trimmed.replace(/^#+\s*/, "");
        const parts = content.split(/(\*\*[^*]+\*\*)/g).map((seg, i) =>
          seg.startsWith("**") && seg.endsWith("**") && seg.length > 4 ? (
            <strong key={i} className="font-bold text-ink">
              {seg.slice(2, -2)}
            </strong>
          ) : (
            seg
          ),
        );
        if (bullet) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-emerald" />
              <p className="min-w-0 flex-1">{parts}</p>
            </div>
          );
        }
        return <p key={idx}>{parts}</p>;
      })}
    </div>
  );
}

function ProductResultCards({ products = [], onOpenProduct }) {
  if (!products.length) return null;
  return (
    <div className="mt-3 space-y-2.5">
      {products.map((item) => (
        <div
          key={item.id}
          className="flex flex-col gap-3 rounded-2xl border border-emerald/25 bg-white p-3 shadow-xs transition-all hover:border-emerald sm:flex-row sm:items-center"
        >
          <button
            type="button"
            onClick={() => onOpenProduct?.(item)}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            <div className="size-18 shrink-0 overflow-hidden rounded-xl bg-ink-2">
              {item.image_url ? (
                <img
                  src={item.image_url}
                  alt={item.fish_name}
                  className="size-full object-cover"
                />
              ) : (
                <div className="grid size-full place-items-center text-mint/80">
                  <Fish className="size-7" aria-hidden="true" />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1">
                {item.is_best_match && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-mint px-2 py-0.5 text-[9px] font-bold text-ink">
                    <Sparkles className="size-2.5" />
                    Best Match
                  </span>
                )}
                {item.is_lowest_nearby && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-amber px-2 py-0.5 text-[9px] font-bold text-ink">
                    <Award className="size-2.5" />
                    Lowest
                  </span>
                )}
                {item.proximity_label && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-ink px-2 py-0.5 text-[9px] font-semibold text-mint">
                    <MapPin className="size-2.5" />
                    {item.proximity_label}
                  </span>
                )}
              </div>
              <p className="mt-1 truncate text-sm font-extrabold text-ink">
                {item.fish_name}
              </p>
              <p className="text-xs text-ink/60">
                <strong className="text-emerald">{formatINR(item.price)}</strong> /{" "}
                {item.unit || "kg"} • {item.quantity} {item.unit || "kg"} left
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenProduct?.(item)}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-ink px-4 text-xs font-bold text-mint transition-colors hover:bg-emerald hover:text-cream"
          >
            <ShoppingBag className="size-3.5" aria-hidden="true" />
            View Product &amp; Buy
          </button>
        </div>
      ))}
    </div>
  );
}

export default function KBTechAssistantPage({
  user,
  buyerLoc,
  listings = [],
  initialPrompt = "",
  onClearInitialPrompt,
  onBack,
  onOpenProduct,
  onOpenFarmServices,
  onRequireSignIn,
  onNotify,
}) {
  const [langCode, setLangCode] = useState("en");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState("");
  const [sessions, setSessions] = useState(() => readAssistantSessions(user?.id));
  const [activeSessionId, setActiveSessionId] = useState(() => (user ? "" : `chat-${Date.now()}`));
  const [guestCount, setGuestCount] = useState(readGuestCount);
  const [weatherContext, setWeatherContext] = useState(null);
  const [loadingSessionId, setLoadingSessionId] = useState("");
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [attachedImage, setAttachedImage] = useState(null);
  const [isThinking, setIsThinking] = useState(false);
  const [thinkingLabel, setThinkingLabel] = useState("Thinking...");
  const [isDictating, setIsDictating] = useState(false);
  const [speakingId, setSpeakingId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [feedbackMap, setFeedbackMap] = useState(() => {
    try {
      const raw = window.localStorage.getItem("kbtech-assistant-feedback");
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [dislikePromptId, setDislikePromptId] = useState(null);
  const [dislikeNote, setDislikeNote] = useState("");
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const driveInputRef = useRef(null);
  const attachMenuRef = useRef(null);
  const threadRef = useRef(null);
  const textareaRef = useRef(null);
  const recognitionRef = useRef(null);
  const audioRef = useRef(null);
  const sentInitialRef = useRef("");
  const [viewportBox, setViewportBox] = useState({
    height: null,
    top: 0,
    keyboardOpen: false,
  });

  const activeLang = useMemo(
    () => LANGUAGES.find((l) => l.code === langCode) || LANGUAGES[0],
    [langCode],
  );

  // Keep header & composer perfectly locked above the Android/iOS soft keyboard
  useEffect(() => {
    if (typeof window === "undefined") return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";

    const vv = window.visualViewport;
    let maxHeight = vv ? vv.height : window.innerHeight;

    const syncViewport = () => {
      if (!vv) return;
      if (vv.height > maxHeight) maxHeight = vv.height;
      const keyboardOpen = maxHeight - vv.height > 120;
      setViewportBox({
        height: Math.round(vv.height),
        top: Math.max(0, Math.round(vv.offsetTop || 0)),
        keyboardOpen,
      });
      if (window.scrollY !== 0) window.scrollTo(0, 0);
      if (keyboardOpen && threadRef.current) {
        window.requestAnimationFrame(() => {
          threadRef.current?.scrollTo({
            top: threadRef.current.scrollHeight,
            behavior: "auto",
          });
        });
      }
    };

    if (vv) {
      syncViewport();
      vv.addEventListener("resize", syncViewport);
      vv.addEventListener("scroll", syncViewport);
    }

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      if (vv) {
        vv.removeEventListener("resize", syncViewport);
        vv.removeEventListener("scroll", syncViewport);
      }
    };
  }, []);

  const activeSessionIdRef = useRef(activeSessionId);
  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  const guestLimitReached = !user && guestCount >= GUEST_QUESTION_LIMIT;
  const remainingFreeQuestions = Math.max(0, GUEST_QUESTION_LIMIT - guestCount);

  // Sync live weather context & real AI-VoiceAssistantDoctor chat history for signed-in users
  const refreshServerHistory = useCallback(async () => {
    if (!user) return;
    try {
      const items = await fetchVoiceHistory({ limit: 30 });
      if (Array.isArray(items) && items.length > 0) {
        const mapped = items.map((item) => ({
          id: item.session_id || item.id,
          session_id: item.session_id || item.id,
          title: item.title || item.question || "Saved Consultation",
          language: item.language || "en",
          updatedAt: item.updated_at ? new Date(item.updated_at).getTime() : Date.now(),
          isServer: true,
        }));
        setSessions((prev) => {
          const localOnly = prev.filter((s) => !s.isServer && s.messages?.length);
          const merged = [...mapped];
          for (const loc of localOnly) {
            if (!merged.some((m) => m.id === loc.id)) merged.push(loc);
          }
          return merged;
        });
      }
    } catch {
      // Keep local cached sessions if offline
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setSessions(readAssistantSessions(null));
      setWeatherContext(null);
      return;
    }
    setSessions(readAssistantSessions(user.id));
    refreshServerHistory();

    // Load live weather context just like AI-VoiceAssistantDoctor
    const loc =
      buyerLoc?.lat != null
        ? { lat: buyerLoc.lat, lon: buyerLoc.lon }
        : user?.location?.lat != null
          ? { lat: user.location.lat, lon: user.location.lon }
          : buyerLoc?.city
            ? { city: buyerLoc.city }
            : null;
    if (loc) {
      fetchWeather(loc)
        .then((w) => setWeatherContext(w))
        .catch(() => {});
    }
  }, [user, buyerLoc?.lat, buyerLoc?.lon, buyerLoc?.city, refreshServerHistory]);

  // Close attach popover when tapping outside
  useEffect(() => {
    if (!attachMenuOpen) return;
    const onPointerDown = (e) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target)) {
        setAttachMenuOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setAttachMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [attachMenuOpen]);

  // Scroll ONLY the inner message thread (never scrollIntoView, which pushes the fixed header off-screen on mobile)
  useEffect(() => {
    const el = threadRef.current;
    if (!el) return;
    window.requestAnimationFrame(() => {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    });
  }, [messages, isThinking]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop?.();
      audioRef.current?.pause?.();
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const persistCurrentChat = useCallback(
    (sessionId, nextMessages) => {
      if (!nextMessages.length) return;
      const title = generateChatTitle(nextMessages);
      setSessions((prev) => {
        const filtered = prev.filter((s) => s.id !== sessionId);
        // Strip large base64 dataURLs from saved history so localStorage stays tiny
        const compactMsgs = nextMessages.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          source: m.source,
          products: m.products?.slice(0, 5),
        }));
        const next = [{ id: sessionId, title, updatedAt: Date.now(), messages: compactMsgs }, ...filtered].slice(0, 25);
        saveAssistantSessions(user?.id, next.filter((s) => !s.isServer));
        return next;
      });
    },
    [user?.id],
  );

  const stopSpeaking = useCallback(() => {
    audioRef.current?.pause?.();
    audioRef.current = null;
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  }, []);

  const speakText = useCallback(
    async (msgId, text) => {
      if (speakingId === msgId) {
        stopSpeaking();
        return;
      }
      stopSpeaking();
      const plain = String(text || "").replace(/\*\*/g, "").replace(/[#*_`]/g, "").trim();
      if (!plain) return;
      setSpeakingId(msgId);

      // Prefer neural Fish Doctor voice TTS if user is signed in
      if (user) {
        try {
          const blob = await synthesizeVoiceAudio({ text: plain, language: langCode });
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audioRef.current = audio;
          audio.onended = () => {
            URL.revokeObjectURL(url);
            setSpeakingId(null);
          };
          audio.onerror = () => {
            URL.revokeObjectURL(url);
            setSpeakingId(null);
          };
          await audio.play();
          return;
        } catch {
          // Fall through to browser speech synthesis
        }
      }

      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          const utter = new SpeechSynthesisUtterance(plain);
          utter.lang = activeLang.speechLang;
          utter.onend = () => setSpeakingId(null);
          utter.onerror = () => setSpeakingId(null);
          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // ignore
        }
      }
      setSpeakingId(null);
    },
    [activeLang.speechLang, langCode, speakingId, stopSpeaking, user],
  );

  const handleToggleMic = () => {
    if (isDictating) {
      recognitionRef.current?.stop?.();
      setIsDictating(false);
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      onNotify?.("Voice input is not supported in this browser.", {
        title: "Voice Input",
        type: "info",
      });
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = activeLang.speechLang;
      rec.interimResults = false;
      rec.continuous = false;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || "";
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onend = () => setIsDictating(false);
      rec.onerror = () => setIsDictating(false);
      recognitionRef.current = rec;
      setIsDictating(true);
      rec.start();
    } catch {
      setIsDictating(false);
    }
  };

  const triggerAttachPicker = (kind) => {
    setAttachMenuOpen(false);
    if (!user) {
      onNotify?.("Sign in to analyze fish or pond photos with AI Fish Doctor.", {
        title: "Sign In Needed",
        type: "info",
      });
      onRequireSignIn?.();
      return;
    }
    if (kind === "camera") cameraInputRef.current?.click();
    else if (kind === "gallery") galleryInputRef.current?.click();
    else driveInputRef.current?.click();
  };

  const handleAttachPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.type && !file.type.startsWith("image/")) {
      onNotify?.("Please select an image file (JPG, PNG, WEBP, or HEIC).", {
        title: "Image Required",
        type: "info",
      });
      return;
    }
    try {
      const dataUrl = await compressImageFile(file);
      setAttachedImage({ name: file.name, dataUrl });
    } catch {
      onNotify?.("Could not load that image. Try another photo.", {
        title: "Image Error",
        type: "error",
      });
    }
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(String(text || "").replace(/\*\*/g, ""));
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const saveFeedbackEntry = useCallback((msgId, entry) => {
    setFeedbackMap((prev) => {
      const next = { ...prev, [msgId]: entry };
      try {
        window.localStorage.setItem("kbtech-assistant-feedback", JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleLike = (msg, msgIdx) => {
    const current = feedbackMap[msg.id]?.rating;
    if (current === "like") {
      saveFeedbackEntry(msg.id, { rating: null });
      return;
    }
    const prevUser = [...messages.slice(0, msgIdx)].reverse().find((m) => m.role === "user");
    saveFeedbackEntry(msg.id, {
      rating: "like",
      question: prevUser?.content || "",
      answer: msg.content,
      at: Date.now(),
    });
    setDislikePromptId(null);
    setDislikeNote("");
    onNotify?.("Glad that helped! Your feedback trains better KBTech answers.", {
      title: "Thanks for the feedback",
    });
  };

  const handleDislikeToggle = (msg, msgIdx) => {
    const current = feedbackMap[msg.id]?.rating;
    if (current === "dislike" && dislikePromptId === msg.id) {
      setDislikePromptId(null);
      return;
    }
    const prevUser = [...messages.slice(0, msgIdx)].reverse().find((m) => m.role === "user");
    saveFeedbackEntry(msg.id, {
      rating: "dislike",
      question: prevUser?.content || "",
      answer: msg.content,
      at: Date.now(),
    });
    setDislikePromptId(msg.id);
    setDislikeNote("");
  };

  const sendMessage = useCallback(
    async (rawText) => {
      const text = String(rawText ?? input).trim();
      const imagePayload = attachedImage?.dataUrl || "";
      if ((!text && !imagePayload) || isThinking) return;

      // Enforce exact 5-free-question guest limit (shared with ChatBot.jsx via localStorage!)
      if (!user && guestCount >= GUEST_QUESTION_LIMIT) {
        const userMsg = {
          id: `u-${Date.now()}`,
          role: "user",
          content: text || "Analyze this fish / pond photo.",
        };
        const limitMsg = {
          id: `a-${Date.now() + 1}`,
          role: "assistant",
          content:
            "You have used all **5 free questions**. Please **sign in** or **create an account** to continue using **Your KBTech Assistant** with unlimited chat, live AI Fish Doctor voice & photo analysis, and saved history.",
          requiresSignIn: true,
          source: "kbtech",
        };
        setMessages((prev) => [...prev, userMsg, limitMsg]);
        setInput("");
        setAttachedImage(null);
        return;
      }

      stopSpeaking();
      const userMsg = {
        id: `u-${Date.now()}`,
        role: "user",
        content: text || "Analyze this fish / pond photo.",
        image: imagePayload,
      };
      const baseMessages = [...messages, userMsg];
      setMessages(baseMessages);
      setInput("");
      setAttachedImage(null);
      setIsThinking(true);

      const intent = imagePayload ? "doctor" : classifyAssistantIntent(text);
      const historyForApi = baseMessages
        .slice(-7, -1)
        .map(({ role, content }) => ({ role, content }));

      let replyText = "";
      let products = [];
      let source = "assistant";
      let serverQuota = null;
      let requiresSignIn = false;
      let nextSessionId = activeSessionIdRef.current || "";

      try {
        if (intent === "product") {
          setThinkingLabel(
            buyerLoc?.label
              ? `Finding fresh listings near ${buyerLoc.label}...`
              : "Searching live KBTech Market...",
          );
          const result = await searchNearbyProducts({
            query: text,
            buyerLoc,
            fallbackListings: listings,
            language: langCode,
          });
          replyText = result.reply;
          products = result.products || [];
          source = "market";
        } else if (intent === "doctor" || imagePayload) {
          setThinkingLabel(imagePayload ? "Analyzing fish photo..." : "Consulting AI Fish Doctor...");
          if (user) {
            try {
              // Exact AI-VoiceAssistantDoctor data pipeline: session_id + live weather + Drive image upload + MongoDB persistence
              const res = await askVoiceAssistant({
                question: text,
                language: langCode,
                weather: weatherContext || undefined,
                image: imagePayload || undefined,
                history: historyForApi,
                session_id:
                  activeSessionIdRef.current &&
                  !String(activeSessionIdRef.current).startsWith("chat-")
                    ? activeSessionIdRef.current
                    : undefined,
              });
              replyText = res?.answer || res?.reply || "";
              if (res?.session_id) {
                nextSessionId = res.session_id;
                activeSessionIdRef.current = res.session_id;
                setActiveSessionId(res.session_id);
              }
              source = "doctor";
              refreshServerHistory();
            } catch {
              // Fall back to RAG chat below
            }
          }
          if (!replyText && !imagePayload) {
            const ctrl = new AbortController();
            const timer = window.setTimeout(() => ctrl.abort(), 6000);
            try {
              replyText = await streamChat(
                [...historyForApi, { role: "user", content: text }],
                {
                  onToken: (_full, access, quota) => {
                    if (access === "sign_in_required") requiresSignIn = true;
                    if (quota) serverQuota = quota;
                  },
                  language: langCode,
                  signal: ctrl.signal,
                },
              );
              source = "kbtech";
            } catch {
              replyText = await answerFromCompanyKnowledge(text, langCode);
              source = "offline";
            } finally {
              window.clearTimeout(timer);
            }
          }
          if (!replyText && imagePayload) {
            replyText =
              "Photo analysis could not reach the Fish Doctor server right now. Please try again in a moment or check your internet connection.";
          }
        } else if (intent === "company") {
          setThinkingLabel("Checking KBTech platform knowledge...");
          replyText = await answerFromCompanyKnowledge(text, langCode);
          source = "kbtech";
        } else {
          setThinkingLabel("Your KBTech Assistant is thinking...");
          const ctrl = new AbortController();
          const timer = window.setTimeout(() => ctrl.abort(), 6000);
          try {
            replyText = await streamChat(
              [...historyForApi, { role: "user", content: text }],
              {
                onToken: (_full, access, quota) => {
                  if (access === "sign_in_required") requiresSignIn = true;
                  if (quota) serverQuota = quota;
                },
                language: langCode,
                signal: ctrl.signal,
              },
            );
            source = "kbtech";
          } catch {
            if (!replyText) {
              replyText = await answerFromCompanyKnowledge(text, langCode);
              source = "kbtech";
            }
          } finally {
            window.clearTimeout(timer);
          }
        }
      } finally {
        // Always update & enforce guest 5-question counter (even on product/local answers!)
        if (!user) {
          if (serverQuota && typeof serverQuota.used === "number") {
            const clamped = Math.min(serverQuota.used, GUEST_QUESTION_LIMIT);
            setGuestCount(clamped);
            saveGuestCount(clamped);
          } else {
            setGuestCount((prev) => {
              const next = Math.min(prev + 1, GUEST_QUESTION_LIMIT);
              saveGuestCount(next);
              return next;
            });
          }
        }

        const assistantMsg = {
          id: `a-${Date.now()}`,
          role: "assistant",
          content:
            replyText ||
            "I couldn't generate an answer just now. Please try asking again.",
          products,
          source,
          requiresSignIn,
        };
        const finalMessages = [...baseMessages, assistantMsg];
        setMessages(finalMessages);
        const persistId = nextSessionId || activeSessionId || `chat-${Date.now()}`;
        if (!nextSessionId && !activeSessionId) {
          setActiveSessionId(persistId);
        }
        persistCurrentChat(persistId, finalMessages);
        setIsThinking(false);
      }
    },
    [
      activeSessionId,
      attachedImage,
      buyerLoc,
      guestCount,
      input,
      isThinking,
      langCode,
      listings,
      messages,
      persistCurrentChat,
      refreshServerHistory,
      stopSpeaking,
      user,
      weatherContext,
    ],
  );

  // If opened from a product page ("Ask AI about Rohu"), send prompt automatically once
  useEffect(() => {
    if (!initialPrompt || sentInitialRef.current === initialPrompt) return;
    sentInitialRef.current = initialPrompt;
    onClearInitialPrompt?.();
    sendMessage(initialPrompt);
  }, [initialPrompt, onClearInitialPrompt, sendMessage]);

  const submitDislikeImprovement = (msg, msgIdx, reasonText) => {
    const reason = String(reasonText || dislikeNote).trim() || "Please give a clearer, more helpful answer";
    const prevUser = [...messages.slice(0, msgIdx)].reverse().find((m) => m.role === "user");
    saveFeedbackEntry(msg.id, {
      rating: "dislike",
      reason,
      question: prevUser?.content || "",
      answer: msg.content,
      at: Date.now(),
    });
    setDislikePromptId(null);
    setDislikeNote("");
    onNotify?.("Feedback saved. Generating an improved answer...", {
      title: "Improving Answer",
      type: "info",
    });
    if (prevUser?.content) {
      const refined =
        reason === "Need product links"
          ? `${prevUser.content} nearby with product link`
          : `${prevUser.content} (${reason})`;
      sendMessage(refined);
    }
  };

  const startNewChat = () => {
    stopSpeaking();
    setActiveSessionId(`chat-${Date.now()}`);
    setMessages([]);
    setInput("");
    setAttachedImage(null);
    setDrawerOpen(false);
    setSearchOpen(false);
    setChatSearch("");
  };

  const filteredSessions = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter((s) => (s.title || "").toLowerCase().includes(q));
  }, [sessions, chatSearch]);

  const openSavedSession = async (sess) => {
    stopSpeaking();
    setDrawerOpen(false);
    const sid = sess.session_id || sess.id;
    // Load full consultation directly from AI-VoiceAssistantDoctor backend when it's a server session
    if (sess.isServer && user && sid) {
      setLoadingSessionId(sid);
      try {
        const full = await fetchVoiceSession(sid);
        const loadedMessages = Array.isArray(full?.messages) ? full.messages : [];
        const nextId = full?.is_legacy ? "" : full?.session_id || sid;
        activeSessionIdRef.current = nextId;
        setActiveSessionId(nextId);
        setMessages(loadedMessages);
        return;
      } catch {
        onNotify?.("Could not load saved consultation from server.", {
          title: "History",
          type: "info",
        });
      } finally {
        setLoadingSessionId("");
      }
    }
    activeSessionIdRef.current = sid;
    setActiveSessionId(sid);
    setMessages(sess.messages || []);
  };

  const deleteSavedSession = async (id) => {
    const target = sessions.find((s) => s.id === id);
    if (target?.isServer && user) {
      deleteVoiceSession(target.session_id || id).catch(() => {});
    }
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      saveAssistantSessions(user?.id, next.filter((s) => !s.isServer));
      return next;
    });
    if (activeSessionId === id) {
      startNewChat();
    }
  };

  const handleClearAllChats = async () => {
    if (user) {
      await clearVoiceHistory().catch(() => {});
    }
    saveAssistantSessions(user?.id, []);
    setSessions([]);
    startNewChat();
  };

  return (
    <div
      className="fixed inset-x-0 top-0 bottom-0 z-50 flex overflow-hidden bg-[#f8faf8] text-ink"
      style={
        viewportBox.height != null
          ? { height: `${viewportBox.height}px`, top: `${viewportBox.top}px`, bottom: "auto" }
          : undefined
      }
    >
      {/* Mobile Drawer Backdrop */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-20 bg-ink/45 backdrop-blur-xs lg:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      {/* ChatGPT-Style Navigation & Chat History Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-[80vw] max-w-[300px] flex-col border-r border-white/10 bg-[#141716] text-white transition-transform duration-200 lg:static lg:w-72 lg:translate-x-0 ${
          drawerOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Top Navigation List (ChatGPT mobile style: Home pill, Farm Management, Fish Doctor, Fresh Fish Market) */}
        <div className="space-y-1 px-3 pt-4 pb-3">
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              onBack?.();
            }}
            className="flex h-11 w-full items-center gap-3.5 rounded-full bg-white/10 px-4 text-left text-[15px] font-semibold text-white transition-colors hover:bg-white/16"
          >
            <Home className="size-5 shrink-0 text-white" strokeWidth={2} />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              onOpenFarmServices?.("overview");
            }}
            className="flex h-11 w-full items-center gap-3.5 rounded-full px-4 text-left text-[15px] font-medium text-white/90 transition-colors hover:bg-white/8"
          >
            <BarChart3 className="size-5 shrink-0 text-white/85" strokeWidth={1.9} />
            <span>Farm Management</span>
          </button>

          <button
            type="button"
            onClick={() => {
              startNewChat();
              sendMessage(
                langCode === "bn"
                  ? "পুকুরের জল ও মাছের স্বাস্থ্য সম্পর্কে পরামর্শ দিন"
                  : langCode === "hi"
                    ? "तालाब के पानी और मछली स्वास्थ्य पर सलाह दें"
                    : "How can I check my pond water and fish health today?",
              );
            }}
            className="flex h-11 w-full items-center gap-3.5 rounded-full px-4 text-left text-[15px] font-medium text-white/90 transition-colors hover:bg-white/8"
          >
            <Stethoscope className="size-5 shrink-0 text-white/85" strokeWidth={1.9} />
            <span>Fish Doctor</span>
          </button>

          <button
            type="button"
            onClick={() => {
              startNewChat();
              sendMessage(
                langCode === "bn"
                  ? "এই অ্যাপে কী কী মাছ বিক্রি হয়?"
                  : langCode === "hi"
                    ? "इस ऐप में कौन-सी मछली मिलती है?"
                    : "any fish sell in this app?",
              );
            }}
            className="flex h-11 w-full items-center gap-3.5 rounded-full px-4 text-left text-[15px] font-medium text-white/90 transition-colors hover:bg-white/8"
          >
            <Fish className="size-5 shrink-0 text-white/85" strokeWidth={1.9} />
            <span>Fresh Fish Market</span>
          </button>
        </div>

        <div className="mx-4 border-t border-white/10" />

        {/* Optional Live Search Bar (toggled by bottom 🔍 button) */}
        {searchOpen && (
          <div className="px-4 pt-3">
            <div className="flex h-9 items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3">
              <Search className="size-3.5 shrink-0 text-white/50" />
              <input
                type="text"
                autoFocus
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
                placeholder="Search chats..."
                className="w-full bg-transparent text-xs text-white outline-none placeholder:text-white/45"
              />
              {chatSearch && (
                <button
                  type="button"
                  onClick={() => setChatSearch("")}
                  aria-label="Clear search"
                  className="text-white/50 hover:text-white"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Clean Chats History List */}
        <div className="flex-1 overflow-y-auto px-3 pt-4 pb-20">
          <div className="mb-2 flex items-center justify-between px-3">
            <p className="text-[12px] font-semibold text-white/55">Chats</p>
            {filteredSessions.length > 0 && (
              <button
                type="button"
                onClick={handleClearAllChats}
                className="text-[10px] font-semibold text-white/40 transition-colors hover:text-red-300"
              >
                Clear all
              </button>
            )}
          </div>
          {filteredSessions.length === 0 ? (
            <p className="px-3 py-3 text-xs text-white/40">
              {chatSearch ? "No matching chats." : "No saved chats yet. Ask anything to start!"}
            </p>
          ) : (
            <ul className="space-y-0.5">
              {filteredSessions.map((sess) => {
                const isActive = activeSessionId === sess.id;
                return (
                  <li key={sess.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openSavedSession(sess)}
                      className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[14px] transition-colors ${
                        isActive
                          ? "font-semibold text-white"
                          : "font-normal text-white/85 hover:bg-white/8"
                      }`}
                    >
                      <span className="truncate">{sess.title}</span>
                      {loadingSessionId === sess.id && (
                        <Loader2 className="size-3 shrink-0 animate-spin text-mint" />
                      )}
                      {isActive && loadingSessionId !== sess.id && (
                        <span
                          className="size-2 shrink-0 rounded-full bg-mint"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label="Delete chat"
                      onClick={() => deleteSavedSession(sess.id)}
                      className="grid size-8 shrink-0 place-items-center rounded-full text-white/35 transition-colors hover:bg-red-500/20 hover:text-red-300"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Floating ChatGPT-style Bottom Dock: [New] pill on left + [Search | Close] pill on right */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-[#141716] via-[#141716]/95 to-transparent px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={startNewChat}
            className="pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full bg-mint px-5 text-[14px] font-bold text-ink shadow-lg transition-transform hover:bg-white active:scale-95"
          >
            <SquarePen className="size-4" strokeWidth={2.3} />
            <span>New</span>
          </button>

          <div className="pointer-events-auto inline-flex h-11 items-center gap-0.5 rounded-full border border-white/12 bg-white/10 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search chats"
              title="Search chats"
              className={`grid size-9 place-items-center rounded-full transition-colors ${
                searchOpen
                  ? "bg-white/20 text-mint"
                  : "text-white/85 hover:bg-white/12 hover:text-white"
              }`}
            >
              <Search className="size-4.5" />
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close sidebar"
              title="Close menu"
              className="grid size-9 place-items-center rounded-full text-white/85 transition-colors hover:bg-white/12 hover:text-white lg:hidden"
            >
              <X className="size-4.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Chat Column */}
      <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {/* Clean single-row header: [☰] [Logo] Your KBTech Assistant ... [EN | বাংলা | हिन्दी] */}
        <header className="shrink-0 border-b border-ink/10 bg-white/95 px-2.5 py-2.5 backdrop-blur-md sm:px-5 sm:py-3">
          <div className="flex items-center justify-between gap-2">
            {/* Left: Menu button + Logo + Title */}
            <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open menu & chat history"
                title="Menu & Chat History"
                className="grid size-8.5 shrink-0 place-items-center rounded-xl border border-ink/10 bg-cream/60 text-ink/80 transition-colors hover:bg-cream hover:text-ink lg:hidden"
              >
                <Menu className="size-4.5" />
              </button>

              <button
                type="button"
                onClick={onBack}
                title="Go to Home"
                aria-label="Go to KBTech Home"
                className="flex min-w-0 items-center gap-2 rounded-xl py-0.5 pr-1 text-left transition-opacity hover:opacity-80 sm:gap-2.5"
              >
                <span className="grid size-7.5 shrink-0 place-items-center overflow-hidden rounded-lg border border-emerald/25 bg-white p-0.5 shadow-[0_4px_14px_-6px_rgba(11,122,83,0.45)] ring-1 ring-mint/30 sm:size-9 sm:rounded-xl">
                  <img
                    src="/kbtech-icon-192.png"
                    alt="KBTech"
                    className="size-full rounded-md object-cover sm:rounded-lg"
                  />
                </span>

                <h1 className="truncate text-[13px] leading-tight font-extrabold tracking-tight text-ink sm:text-[16px]">
                  Your KBTech Assistant
                </h1>
              </button>
            </div>

            {/* Right: Language switcher (replaces Back button) */}
            <div className="inline-flex shrink-0 items-center rounded-full border border-ink/12 bg-cream/85 p-0.5 shadow-2xs">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLangCode(l.code)}
                  className={`rounded-full px-1.5 py-1 text-[9.5px] leading-none font-bold transition-colors sm:px-2.5 sm:py-1 sm:text-[11px] ${
                    langCode === l.code
                      ? "bg-ink text-mint shadow-2xs"
                      : "text-ink/65 hover:text-ink"
                  }`}
                >
                  {l.short}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* Scrollable Message Thread */}
        <div
          ref={threadRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6 sm:py-6"
        >
          <div className="mx-auto max-w-3xl space-y-6">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center pt-6 pb-8 text-center sm:pt-12">
                <div className="relative flex size-16 items-center justify-center rounded-2xl border border-emerald/25 bg-white p-2 shadow-sm">
                  <img
                    src="/kbtech-icon-192.png"
                    alt="KBTech"
                    className="size-full rounded-xl object-cover"
                  />
                  <span className="absolute -right-1.5 -bottom-1.5 grid size-6 place-items-center rounded-full bg-emerald text-white shadow">
                    <Stethoscope className="size-3.5" />
                  </span>
                </div>
                <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                  Your KBTech Assistant
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-ink/60 sm:text-sm">
                  Ask for <strong>nearby fish</strong> (with instant buy links), consult{" "}
                  <strong>AI Fish Doctor</strong> by voice or photo in BN / EN / HI, or ask
                  anything about <strong>KBTech</strong>.
                </p>

                <div className="mt-6 grid w-full max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {activeLang.suggestions.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => sendMessage(s.label)}
                      className="group rounded-2xl border border-ink/10 bg-white p-3.5 text-left shadow-xs transition-all hover:border-emerald/50 hover:shadow-md"
                    >
                      <span className="inline-block rounded-full bg-sage px-2 py-0.5 text-[9px] font-bold text-emerald uppercase">
                        {s.tag}
                      </span>
                      <p className="mt-1.5 text-xs font-semibold text-ink group-hover:text-emerald sm:text-[13px]">
                        {s.label}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, msgIdx) =>
                msg.role === "user" ? (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] space-y-2 rounded-3xl rounded-tr-lg bg-ink px-4 py-3 text-sm text-cream shadow-sm sm:max-w-[75%]">
                      {msg.image && (
                        <img
                          src={msg.image}
                          alt="Uploaded fish photo"
                          className="max-h-52 w-auto rounded-2xl object-cover"
                        />
                      )}
                      <p className="leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className="flex items-start gap-3">
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center overflow-hidden rounded-xl border border-emerald/25 bg-white p-0.5 shadow-xs">
                      <img
                        src="/kbtech-icon-192.png"
                        alt="KBTech Assistant"
                        className="size-full rounded-lg object-cover"
                      />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-center gap-2">
                        <span className="text-xs font-bold text-ink">
                          Your KBTech Assistant
                        </span>
                        {msg.source === "market" && (
                          <span className="rounded-full bg-mint/30 px-2 py-0.5 text-[9px] font-bold text-emerald">
                            Live Market
                          </span>
                        )}
                        {msg.source === "doctor" && (
                          <span className="rounded-full bg-sage px-2 py-0.5 text-[9px] font-bold text-emerald">
                            Fish Doctor
                          </span>
                        )}
                      </div>

                      <div className="text-ink/85">
                        <FormattedText text={msg.content} />
                      </div>

                      {msg.products?.length > 0 && (
                        <ProductResultCards
                          products={msg.products}
                          onOpenProduct={onOpenProduct}
                        />
                      )}

                      {msg.requiresSignIn && !user && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={onRequireSignIn}
                            className="inline-flex h-9 items-center rounded-xl bg-ink px-4 text-xs font-bold text-mint hover:bg-emerald hover:text-cream"
                          >
                            Sign In for Unlimited AI
                          </button>
                        </div>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-1 text-ink/45">
                        <button
                          type="button"
                          onClick={() => speakText(msg.id, msg.content)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium hover:bg-ink/6 hover:text-ink"
                        >
                          {speakingId === msg.id ? (
                            <>
                              <Square className="size-3 fill-current text-emerald" />
                              Stop
                            </>
                          ) : (
                            <>
                              <Volume2 className="size-3.5" />
                              Listen
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.content)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium hover:bg-ink/6 hover:text-ink"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="size-3.5 text-emerald" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="size-3.5" />
                              Copy
                            </>
                          )}
                        </button>
                        <span className="mx-0.5 h-3.5 w-px bg-ink/12" aria-hidden="true" />
                        <button
                          type="button"
                          onClick={() => handleLike(msg, msgIdx)}
                          aria-label="Good response"
                          title="Good response"
                          className={`grid size-7 place-items-center rounded-lg transition-colors ${
                            feedbackMap[msg.id]?.rating === "like"
                              ? "bg-emerald/15 text-emerald"
                              : "hover:bg-ink/6 hover:text-ink"
                          }`}
                        >
                          <ThumbsUp
                            className={`size-3.5 ${
                              feedbackMap[msg.id]?.rating === "like" ? "fill-current" : ""
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDislikeToggle(msg, msgIdx)}
                          aria-label="Bad response — improve answer"
                          title="Improve this answer"
                          className={`grid size-7 place-items-center rounded-lg transition-colors ${
                            feedbackMap[msg.id]?.rating === "dislike"
                              ? "bg-red-100 text-red-600"
                              : "hover:bg-ink/6 hover:text-ink"
                          }`}
                        >
                          <ThumbsDown
                            className={`size-3.5 ${
                              feedbackMap[msg.id]?.rating === "dislike" ? "fill-current" : ""
                            }`}
                          />
                        </button>
                      </div>

                      {dislikePromptId === msg.id && (
                        <div className="mt-2.5 max-w-md space-y-2 rounded-2xl border border-ink/12 bg-white p-3 shadow-xs">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] font-bold text-ink">
                              How can Your KBTech Assistant improve this answer?
                            </p>
                            <button
                              type="button"
                              aria-label="Close feedback"
                              onClick={() => setDislikePromptId(null)}
                              className="grid size-6 place-items-center rounded-full text-ink/45 hover:bg-cream hover:text-ink"
                            >
                              <X className="size-3.5" />
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              "More details",
                              "Simpler answer",
                              "Need product links",
                              "Fix info",
                            ].map((reason) => (
                              <button
                                key={reason}
                                type="button"
                                onClick={() => submitDislikeImprovement(msg, msgIdx, reason)}
                                className="rounded-full border border-emerald/25 bg-sage/60 px-2.5 py-1 text-[10px] font-bold text-emerald transition-colors hover:bg-emerald hover:text-white"
                              >
                                {reason}
                              </button>
                            ))}
                          </div>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={dislikeNote}
                              onChange={(e) => setDislikeNote(e.target.value)}
                              placeholder="Tell us what was missing..."
                              className="h-8 flex-1 rounded-xl border border-ink/12 bg-cream/50 px-2.5 text-[11px] outline-none focus:border-emerald"
                            />
                            <button
                              type="button"
                              onClick={() => submitDislikeImprovement(msg, msgIdx, dislikeNote)}
                              className="h-8 shrink-0 rounded-xl bg-ink px-3 text-[11px] font-bold text-mint hover:bg-emerald hover:text-cream"
                            >
                              Improve
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ),
              )
            )}

            {isThinking && (
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid size-8 shrink-0 place-items-center overflow-hidden rounded-xl border border-emerald/25 bg-white p-0.5">
                  <img
                    src="/kbtech-icon-192.png"
                    alt=""
                    className="size-full rounded-lg object-cover"
                  />
                </span>
                <div className="inline-flex items-center gap-2 rounded-2xl border border-emerald/20 bg-white px-3.5 py-2.5 text-xs font-semibold text-emerald shadow-xs">
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>{thinkingLabel}</span>
                </div>
              </div>
            )}

            <div className="h-1" />
          </div>
        </div>

        {/* Pinned ChatGPT-Style Bottom Composer */}
        <div
          className={`shrink-0 border-t border-ink/8 bg-white/95 px-3 pt-2 backdrop-blur-md sm:px-6 ${
            viewportBox.keyboardOpen
              ? "pb-2"
              : "pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-4"
          }`}
        >
          <div className="mx-auto max-w-3xl space-y-2">
            {!user && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald/20 bg-sage/55 px-3 py-1.5 text-[11px]">
                <span className="font-semibold text-ink/80">
                  {guestLimitReached
                    ? "Free limit reached (5/5 used) — sign in for unlimited AI & voice."
                    : `${remainingFreeQuestions} / ${GUEST_QUESTION_LIMIT} free questions left`}
                </span>
                <button
                  type="button"
                  onClick={onRequireSignIn}
                  className="shrink-0 font-bold text-emerald hover:underline"
                >
                  Sign In
                </button>
              </div>
            )}

            {attachedImage && (
              <div className="inline-flex items-center gap-2 rounded-2xl border border-emerald/25 bg-sage/60 p-1.5 pr-2.5">
                <img
                  src={attachedImage.dataUrl}
                  alt="Preview"
                  className="size-10 rounded-xl object-cover"
                />
                <span className="max-w-[160px] truncate text-xs font-semibold text-ink">
                  {attachedImage.name}
                </span>
                <button
                  type="button"
                  onClick={() => setAttachedImage(null)}
                  aria-label="Remove attached photo"
                  className="grid size-6 place-items-center rounded-full bg-ink/10 text-ink hover:bg-ink hover:text-white"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="flex items-end gap-1.5 rounded-[26px] border border-ink/15 bg-cream/65 p-1.5 shadow-sm focus-within:border-emerald focus-within:bg-white"
            >
              {/* Hidden pickers: Camera, Phone Gallery (no capture), Files/Google Drive */}
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleAttachPhoto}
                className="hidden"
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                onChange={handleAttachPhoto}
                className="hidden"
              />
              <input
                ref={driveInputRef}
                type="file"
                accept="image/*,.heic,.heif,.webp,.png,.jpg,.jpeg"
                onChange={handleAttachPhoto}
                className="hidden"
              />

              <div ref={attachMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setAttachMenuOpen((v) => !v)}
                  aria-label="Upload image from camera, phone, or drive"
                  aria-expanded={attachMenuOpen}
                  title="Upload photo (Camera / Gallery / Drive)"
                  className={`grid size-9 place-items-center rounded-full transition-colors ${
                    attachMenuOpen
                      ? "bg-emerald/15 text-emerald"
                      : "text-ink/65 hover:bg-emerald/12 hover:text-emerald"
                  }`}
                >
                  <ImagePlus className="size-4.5" />
                </button>

                {attachMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Upload photo options"
                    className="pop-in absolute bottom-full left-0 z-40 mb-2.5 w-56 overflow-hidden rounded-2xl border border-ink/12 bg-white p-1.5 shadow-[0_18px_48px_-14px_rgba(7,17,14,0.32)]"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => triggerAttachPicker("camera")}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-ink transition-colors hover:bg-sage/70"
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-sage text-emerald">
                        <Camera className="size-4" aria-hidden="true" />
                      </span>
                      <span>
                        <span className="block font-bold">Take Photo</span>
                        <span className="block text-[10px] font-normal text-ink/55">
                          Open phone camera
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => triggerAttachPicker("gallery")}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-ink transition-colors hover:bg-sage/70"
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-700">
                        <ImageIcon className="size-4" aria-hidden="true" />
                      </span>
                      <span>
                        <span className="block font-bold">Phone Gallery</span>
                        <span className="block text-[10px] font-normal text-ink/55">
                          Choose from Photos
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => triggerAttachPicker("drive")}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-ink transition-colors hover:bg-sage/70"
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-amber/20 text-amber-900">
                        <FolderOpen className="size-4" aria-hidden="true" />
                      </span>
                      <span>
                        <span className="block font-bold">Files / Google Drive</span>
                        <span className="block text-[10px] font-normal text-ink/55">
                          Drive, iCloud or device files
                        </span>
                      </span>
                    </button>
                  </div>
                )}
              </div>

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onFocus={() => {
                  window.setTimeout(() => {
                    if (window.scrollY !== 0) window.scrollTo(0, 0);
                    threadRef.current?.scrollTo({
                      top: threadRef.current.scrollHeight,
                      behavior: "smooth",
                    });
                  }, 220);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder={isDictating ? activeLang.listening : activeLang.placeholder}
                className="max-h-28 min-h-[36px] flex-1 resize-none overflow-hidden bg-transparent py-2 text-sm text-ink outline-none placeholder:truncate placeholder:text-ink/45"
              />

              <button
                type="button"
                onClick={handleToggleMic}
                aria-label={isDictating ? "Stop listening" : "Speak with mic"}
                title={isDictating ? "Stop listening" : "Voice input"}
                className={`grid size-9 shrink-0 place-items-center rounded-full transition-colors ${
                  isDictating
                    ? "animate-pulse bg-red-600 text-white"
                    : "text-ink/65 hover:bg-emerald/12 hover:text-emerald"
                }`}
              >
                {isDictating ? <Square className="size-4 fill-current" /> : <Mic className="size-4.5" />}
              </button>

              <button
                type="submit"
                disabled={isThinking || (!input.trim() && !attachedImage)}
                aria-label="Send message"
                className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-mint transition-colors hover:bg-emerald hover:text-cream disabled:opacity-40"
              >
                <ArrowUp className="size-4.5" />
              </button>
            </form>

            {!viewportBox.keyboardOpen && (
              <p className="text-center text-[10px] text-ink/45">
                Your KBTech Assistant • Kanan Biotech Pvt. Ltd. • Market search, Fish Doctor &amp; company help.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
