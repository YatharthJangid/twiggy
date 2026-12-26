"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Mic, MicOff, ArrowUp, Square } from "lucide-react";

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

interface ChatComposerProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: (text: string) => void;
  onStop?: () => void;
  isStreaming: boolean;
  disabled?: boolean;
}

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  onStop,
  isStreaming,
  disabled,
}: ChatComposerProps) {
  const speechSupported = useSyncExternalStore(
    () => () => {},
    () => {
      const win = window as unknown as {
        SpeechRecognition?: SpeechRecognitionCtor;
        webkitSpeechRecognition?: SpeechRecognitionCtor;
      };
      return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
    },
    () => false
  );
  const [listening, setListening] = useState(false);
  const recogRef = useRef<SpeechRecognitionInstance | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      recogRef.current?.stop();
    };
  }, []);

  const toggleVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) return;

    if (listening) {
      recogRef.current?.stop();
      setListening(false);
      return;
    }

    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (ev) => {
      let transcript = "";
      for (let i = 0; i < ev.results.length; i++) {
        transcript += ev.results[i][0].transcript;
      }
      onChange(transcript);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recogRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (listening) {
      recogRef.current?.stop();
      setListening(false);
    }
    const trimmed = value.trim();
    if (!trimmed || disabled || isStreaming) return;
    onSubmit(trimmed);
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      className="sticky bottom-0 z-20 bg-[#FFFFFF]/95 px-4 pb-4 pt-2 lg:px-6"
    >
      <div className="mx-auto flex max-w-[740px] items-center gap-2 rounded-2xl border border-[#E2E2E2] bg-[#FFFFFF] px-4 py-2.5 shadow-[0_2px_12px_rgba(0,0,0,0.04)] transition-shadow focus-within:border-[#000000]/40 focus-within:shadow-[0_4px_20px_rgba(0,0,0,0.08)]">
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          placeholder="Ask Genie for dinner, spicy veg under ₹300, ya Hinglish mein bolo..."
          className="min-w-0 flex-1 bg-transparent py-1 text-[15px] text-[#000000] placeholder:text-[#545454]/75 focus:outline-none disabled:opacity-50"
        />

        {speechSupported && (
          <button
            type="button"
            onClick={toggleVoice}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
              listening
                ? "bg-[#FEF3C7] text-[#B45309]"
                : "text-[#545454] hover:bg-[#F6F6F6] hover:text-[#000000]"
            }`}
            title={listening ? "Stop voice input" : "Voice input"}
            aria-label="Toggle voice input"
          >
            {listening ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>
        )}

        {isStreaming && onStop ? (
          <button
            type="button"
            onClick={onStop}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#000000] text-[#FFFFFF] transition-colors hover:bg-[#1F1F1F]"
            aria-label="Stop generating"
          >
            <Square className="h-3 w-3 fill-[#FFFFFF]" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={disabled || !value.trim()}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#000000] text-[#FFFFFF] transition-colors hover:bg-[#1F1F1F] disabled:bg-[#EEEEEE] disabled:text-[#9CA3AF]"
            aria-label="Send message"
          >
            <ArrowUp className="h-4 w-4 stroke-[2.5]" />
          </button>
        )}
      </div>
    </form>
  );
}
