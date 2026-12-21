import { Fragment, useEffect, useRef, useState } from "react";
import { ArrowUp, ChevronDown, RotateCcw, X } from "lucide-react";
import { Link } from "react-router-dom";
import { LogoMark } from "./Logo.jsx";
import { useUI } from "../context/UIContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { streamChat } from "../services/chat.js";

const GUEST_QUESTION_LIMIT = 5;
const GUEST_COUNT_KEY = "kbtech-guest-questions-used";

function readGuestCount() {
  try {
    const val = Number(localStorage.getItem(GUEST_COUNT_KEY) || "0");
    return Number.isFinite(val) && val > 0 ? Math.min(val, GUEST_QUESTION_LIMIT) : 0;
  } catch {
    return 0;
  }
}

function saveGuestCount(count) {
  try {
    localStorage.setItem(GUEST_COUNT_KEY, String(Math.min(Math.max(0, count), GUEST_QUESTION_LIMIT)));
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
}

function renderInline(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={i} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

function MessageText({ text }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5">
      {lines.map((line, i) => {
        const bullet = line.match(/^\s*[-*•]\s+(.*)/);
        if (bullet) {
          return (
            <p key={i} className="flex gap-2">
              <span className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-current opacity-50" />
              <span>{renderInline(bullet[1])}</span>
            </p>
          );
        }
        if (!line.trim()) return <div key={i} className="h-1" />;
        return <p key={i}>{renderInline(line.replace(/^#+\s*/, ""))}</p>;
      })}
    </div>
  );
}

export default function ChatBot() {
  const { chatOpen, setChatOpen, chatDraft, setChatDraft } = useUI();
  const { user } = useAuth();
  const { language, t } = useLanguage();

  const makeGreeting = () => ({
    id: "greeting",
    role: "assistant",
    content: t("chat.greeting"),
  });

  const [messages, setMessages] = useState([makeGreeting()]);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [teaser, setTeaser] = useState(false);
  const [unread, setUnread] = useState(true);
  const [guestCount, setGuestCount] = useState(readGuestCount);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const abortRef = useRef(null);

  const suggestions = [t("chat.s1"), t("chat.s2"), t("chat.s3"), t("chat.s4")];
  const guestLimitReached = !user && guestCount >= GUEST_QUESTION_LIMIT;
  const remainingQuestions = Math.max(0, GUEST_QUESTION_LIMIT - guestCount);

  // Immediately update the greeting bubble whenever the user switches language!
  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.id === "greeting" ? { ...m, content: t("chat.greeting") } : m)),
    );
  }, [language, t]);

  useEffect(() => {
    const timer = setTimeout(() => setTeaser(true), 4500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!chatOpen) return;
    setTeaser(false);
    setUnread(false);
    if (chatDraft) {
      setInput(chatDraft);
      setChatDraft("");
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 250);
    const onKey = (e) => e.key === "Escape" && setChatOpen(false);
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", onKey);
    };
  }, [chatOpen, chatDraft, setChatDraft, setChatOpen]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, status]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const send = async (text) => {
    const content = text.trim();
    if (!content || status === "streaming" || status === "thinking") return;
    setError("");
    setInput("");

    if (!user && guestCount >= GUEST_QUESTION_LIMIT) {
      const userMsg = { id: crypto.randomUUID(), role: "user", content };
      const replyMsg = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: t("chat.limitReply"),
        requiresSignIn: true,
      };
      setMessages((prev) => [...prev, userMsg, replyMsg]);
      return;
    }

    const userMsg = { id: crypto.randomUUID(), role: "user", content };
    const replyId = crypto.randomUUID();
    const history = [...messages.filter((m) => m.id !== "greeting"), userMsg];
    setMessages((prev) => [...prev, userMsg]);
    setStatus("thinking");

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await streamChat(history, {
        signal: controller.signal,
        language,
        onToken: (full, access, quota) => {
          setStatus("streaming");
          if (!user && quota && typeof quota.used === "number") {
            setGuestCount(quota.used);
            saveGuestCount(quota.used);
          } else if (!user) {
            setGuestCount((prev) => {
              const next = Math.min(prev + 1, GUEST_QUESTION_LIMIT);
              saveGuestCount(next);
              return next;
            });
          }

          setMessages((prev) => {
            const exists = prev.some((m) => m.id === replyId);
            const reply = {
              id: replyId,
              role: "assistant",
              content: full,
              requiresSignIn: access === "sign_in_required",
            };
            if (exists) return prev.map((m) => (m.id === replyId ? reply : m));
            return [...prev, reply];
          });
        },
      });
    } catch (err) {
      if (err.name !== "AbortError") setError(err.message);
    } finally {
      setStatus("idle");
    }
  };

  const reset = () => {
    abortRef.current?.abort();
    setMessages([makeGreeting()]);
    setError("");
    setStatus("idle");
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      send(input);
    }
  };

  const busy = status !== "idle";

  return (
    <>
      {teaser && !chatOpen && (
        <div className="chat-teaser pop-in fixed right-4 bottom-20 z-40 w-[min(calc(100vw-2rem),255px)] sm:right-5 sm:bottom-22 md:right-7 md:bottom-24">
          <div className="relative rounded-2xl rounded-br-md border border-ink/10 bg-paper p-3 pr-8 text-ink shadow-xl">
            <button
              type="button"
              onClick={() => setTeaser(false)}
              aria-label="Dismiss message"
              className="absolute top-2 right-2 grid size-6 place-items-center rounded-full text-ink/40 hover:bg-ink/5 hover:text-ink"
            >
              <X className="size-3.5" />
            </button>
            <button type="button" onClick={() => setChatOpen(true)} className="flex items-start gap-2.5 text-left">
              <LogoMark tone="light" className="size-7 shrink-0" />
              <span>
                <span className="block text-xs font-semibold">KBTech</span>
                <span className="mt-0.5 block text-xs leading-snug text-ink/65">
                  {t("chat.teaser")}
                </span>
              </span>
            </button>
          </div>
        </div>
      )}

      <section
        aria-label={t("chat.title")}
        aria-hidden={!chatOpen}
        inert={!chatOpen}
        className={`chat-panel fixed z-[60] flex flex-col overflow-hidden bg-paper text-ink shadow-[0_40px_120px_-30px_rgba(0,0,0,0.6)] transition-all duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] max-sm:inset-0 sm:right-6 sm:bottom-24 sm:h-[min(640px,calc(100dvh-8rem))] sm:w-[min(400px,calc(100vw-3rem))] sm:rounded-[26px] sm:border sm:border-ink/10 md:right-8 md:bottom-28 ${
          chatOpen
            ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
            : "pointer-events-none translate-y-6 scale-95 opacity-0"
        } origin-bottom-right`}
      >
        <header className="flex items-center gap-3 border-b border-ink/10 px-5 py-4">
          <div className="relative">
            <LogoMark tone="light" className="size-10" />
            <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-paper bg-emerald" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-semibold tracking-tight">{t("chat.title")}</h2>
            <p className="text-xs text-ink/50">
              {busy
                ? t("chat.thinking")
                : !user
                  ? `${remainingQuestions}/${GUEST_QUESTION_LIMIT} ${t("chat.remaining")}`
                  : t("chat.onlineMember")}
            </p>
          </div>
          <button
            type="button"
            onClick={reset}
            aria-label="Start a new conversation"
            className="grid size-9 place-items-center rounded-full text-ink/50 transition-colors hover:bg-ink/5 hover:text-ink"
          >
            <RotateCcw className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setChatOpen(false)}
            aria-label="Close assistant"
            className="grid size-9 place-items-center rounded-full text-ink/50 transition-colors hover:bg-ink/5 hover:text-ink"
          >
            <X className="size-5" />
          </button>
        </header>

        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-5 py-5" aria-live="polite">
          {messages.map((m) =>
            m.role === "assistant" ? (
              <div key={m.id} className="fade-in flex gap-2.5">
                <LogoMark tone="light" className="mt-0.5 size-7 shrink-0" />
                <div className="max-w-[85%] rounded-2xl rounded-tl-md bg-sage/70 px-4 py-3 text-[14px] leading-relaxed">
                  <MessageText text={m.content} />
                  {m.requiresSignIn && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Link
                        to="/register"
                        onClick={() => setChatOpen(false)}
                        className="inline-flex rounded-full bg-emerald px-4 py-2 text-xs font-semibold text-cream transition-colors hover:bg-ink"
                      >
                        {t("chat.createAccount")}
                      </Link>
                      <Link
                        to="/login"
                        onClick={() => setChatOpen(false)}
                        className="inline-flex rounded-full border border-ink/20 bg-white px-4 py-2 text-xs font-semibold text-ink transition-colors hover:border-ink"
                      >
                        {t("chat.signIn")}
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div key={m.id} className="fade-in flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-tr-md bg-ink px-4 py-3 text-[14px] leading-relaxed whitespace-pre-wrap text-cream">
                  {m.content}
                </div>
              </div>
            ),
          )}

          {status === "thinking" && (
            <div className="flex gap-2.5" aria-label="Assistant is typing">
              <LogoMark tone="light" className="mt-0.5 size-7 shrink-0" />
              <div className="flex items-center gap-1 rounded-2xl rounded-tl-md bg-sage/70 px-4 py-4">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="typing-dot size-1.5 rounded-full bg-ink"
                    style={{ animationDelay: `${i * 150}ms` }}
                  />
                ))}
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          )}

          {messages.length === 1 && !guestLimitReached && (
            <div className="pt-2">
              <p className="mb-2 text-[11px] font-medium text-ink/45">
                {t("chat.tryAsking")}
              </p>
              <div className="flex flex-wrap gap-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="rounded-full border border-ink/15 px-3 py-1.5 text-[13px] text-ink/75 transition-colors hover:border-emerald hover:bg-emerald hover:text-cream"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="border-t border-ink/10 p-3"
        >
          {guestLimitReached ? (
            <div className="rounded-2xl border border-emerald/25 bg-sage/40 p-3 text-center">
              <p className="text-xs font-medium text-ink">{t("chat.limitBanner")}</p>
              <div className="mt-2.5 flex justify-center gap-2">
                <Link
                  to="/register"
                  onClick={() => setChatOpen(false)}
                  className="inline-flex rounded-full bg-emerald px-4 py-1.5 text-xs font-semibold text-cream transition-colors hover:bg-ink"
                >
                  {t("chat.createAccount")}
                </Link>
                <Link
                  to="/login"
                  onClick={() => setChatOpen(false)}
                  className="inline-flex rounded-full border border-ink/20 bg-white px-4 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-ink"
                >
                  {t("chat.signIn")}
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex items-end gap-2 rounded-2xl border border-ink/15 bg-white px-3 py-2 transition-colors focus-within:border-emerald">
              <label htmlFor="chat-input" className="sr-only">
                {t("chat.placeholder")}
              </label>
              <textarea
                id="chat-input"
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                maxLength={2000}
                placeholder={t("chat.placeholder")}
                className="max-h-32 min-h-[36px] flex-1 resize-none bg-transparent py-2 text-[14px] outline-none placeholder:text-ink/40 [field-sizing:content] focus-visible:outline-none"
              />
              <button
                type="submit"
                disabled={!input.trim() || busy}
                aria-label="Send message"
                className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald text-cream transition-all hover:bg-ink disabled:opacity-30"
              >
                <ArrowUp className="size-4" />
              </button>
            </div>
          )}
          <p className="mt-2 text-center text-[11px] text-ink/40">{t("chat.disclaimer")}</p>
        </form>
      </section>

      <button
        type="button"
        onClick={() => setChatOpen(!chatOpen)}
        aria-label={chatOpen ? "Close assistant" : "Open assistant"}
        aria-expanded={chatOpen}
        className={`chat-toggle fixed right-4 bottom-4 z-[61] grid size-14 place-items-center rounded-full bg-mint text-ink shadow-[0_16px_40px_-10px_rgba(95,242,176,0.7)] transition-all duration-300 hover:scale-105 active:scale-95 sm:right-5 sm:bottom-5 md:right-8 md:bottom-8 md:size-16 ${
          chatOpen ? "max-sm:hidden" : ""
        }`}
      >
        {!chatOpen && <span className="pulse-ring absolute inset-0 rounded-full bg-mint" aria-hidden="true" />}
        <span className="relative">
          {chatOpen ? (
            <ChevronDown className="size-6" />
          ) : (
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12Z" strokeLinejoin="round" />
              <path d="M8.5 11h.01M12 11h.01M15.5 11h.01" strokeLinecap="round" strokeWidth="2.6" />
            </svg>
          )}
        </span>
        {unread && !chatOpen && (
          <span className="absolute top-0.5 right-0.5 size-3.5 rounded-full border-2 border-mint bg-red-500" />
        )}
      </button>
    </>
  );
}
