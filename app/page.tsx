"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Meeting, Mode, Summary } from "@/app/lib/types";
import { summaryToMarkdown } from "@/app/lib/types";

const KEY_STORAGE = "mst-groq-key";
const MEETINGS_STORAGE = "mst-meetings";

interface VisualItem {
  id: string;
  image: string;
  text: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  start: () => void;
  stop: () => void;
}

function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function downloadFile(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Home() {
  const [groqKey, setGroqKey] = useState("");
  const [keySaved, setKeySaved] = useState(false);
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [mode, setMode] = useState<Mode>("meeting");
  const [lang, setLang] = useState("bn-BD");
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState("");
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [micTranscript, setMicTranscript] = useState("");
  const [transcript, setTranscript] = useState("");
  const [notes, setNotes] = useState("");
  const [visualItems, setVisualItems] = useState<VisualItem[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [currentId, setCurrentId] = useState("");
  const [screenSharing, setScreenSharing] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const groqKeyRef = useRef("");
  groqKeyRef.current = groqKey;

  useEffect(() => {
    try {
      const k = localStorage.getItem(KEY_STORAGE) || "";
      if (k) {
        setGroqKey(k);
        setKeySaved(true);
      }
      const raw = localStorage.getItem(MEETINGS_STORAGE);
      if (raw) setMeetings(JSON.parse(raw) as Meeting[]);
    } catch {
      // localStorage unavailable — meetings just won't persist.
    }
  }, []);

  const persistMeetings = (list: Meeting[]) => {
    setMeetings(list);
    try {
      localStorage.setItem(MEETINGS_STORAGE, JSON.stringify(list));
    } catch {
      // ignore
    }
  };

  const saveKey = () => {
    const k = groqKey.trim();
    if (!k) {
      setError("Key খালি — console.groq.com থেকে ফ্রি Key বানিয়ে এখানে বসান।");
      return;
    }
    try {
      localStorage.setItem(KEY_STORAGE, k);
    } catch {
      // ignore
    }
    setKeySaved(true);
    setError("");
    setStatus("Groq Key সেভ হয়েছে — Key শুধু এই ব্রাউজারেই থাকবে, কোথাও পাঠানো হবে না।");
  };

  const removeKey = () => {
    try {
      localStorage.removeItem(KEY_STORAGE);
    } catch {
      // ignore
    }
    setGroqKey("");
    setKeySaved(false);
    setStatus("Groq Key মুছে ফেলা হয়েছে।");
  };

  const startLiveTranscript = () => {
    try {
      const w = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (!SR) return;
      const rec = new SR();
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => {
        let text = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          text += e.results[i][0].transcript;
        }
        if (text.trim()) setMicTranscript((prev) => (prev ? prev + " " : "") + text.trim());
      };
      rec.start();
      recognitionRef.current = rec;
    } catch {
      // Live transcript is best-effort; recording still works.
    }
  };

  const startRecording = async () => {
    setError("");
    setStatus("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: "audio/webm" });
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      rec.start(1000);
      mediaRecorderRef.current = rec;
      setRecording(true);
      setSeconds(0);
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
      startLiveTranscript();
      setStatus("রেকর্ড চলছে — ফোন স্পিকারে রাখুন, ক্লায়েন্টকে জানান রেকর্ড হচ্ছে।");
    } catch {
      setError("মাইকের অনুমতি পাওয়া যায়নি। ব্রাউজারে মাইক Allow করুন, তারপর আবার চেষ্টা করুন।");
    }
  };

  const stopRecording = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    if (timerRef.current) clearInterval(timerRef.current);
    mediaRecorderRef.current?.stop();
    setRecording(false);
    setStatus("রেকর্ড থেমেছে — এখন Whisper দিয়ে লেখা তৈরি করুন।");
  };

  const transcribe = async () => {
    if (!audioBlob) {
      setError("আগে রেকর্ড করুন — কোনো অডিও নেই।");
      return;
    }
    if (!groqKey.trim()) {
      setError("আগে Groq API Key বসান — সেটিংসে console.groq.com থেকে নেওয়া ফ্রি Key-টা দিলেই Whisper দিয়ে লেখা তৈরি হবে।");
      return;
    }
    setBusy(true);
    setError("");
    setStatus("Whisper দিয়ে লেখা তৈরি হচ্ছে…");
    try {
      const form = new FormData();
      form.append("audio", audioBlob, "meeting.webm");
      const res = await fetch("/api/transcribe", {
        method: "POST",
        headers: { "x-groq-key": groqKey.trim() },
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "লেখা তৈরি করা যায়নি।");
        setStatus("");
        return;
      }
      setTranscript(data.text || "");
      setStatus("লেখা তৈরি হয়েছে — এখন সামারি বানান।");
    } catch {
      setError("Groq-এর সাথে যোগাযোগ করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।");
    } finally {
      setBusy(false);
    }
  };

  const describeImage = useCallback(async (imageDataUrl: string): Promise<string> => {
    const key = groqKeyRef.current.trim();
    if (!key) return "";
    try {
      const res = await fetch("/api/describe-image", {
        method: "POST",
        headers: { "x-groq-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({ imageDataUrl }),
      });
      const data = await res.json();
      return res.ok ? data.text || "" : "";
    } catch {
      return "";
    }
  }, []);

  const addVisualItem = async (imageDataUrl: string, source: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const text = await describeImage(imageDataUrl);
    setVisualItems((prev) => [
      ...prev,
      { id, image: imageDataUrl, text: text || `${source} — ছবি নেওয়া হয়েছে। নিচে কী দেখানো হয়েছে লিখে দিন।` },
    ]);
  };

  const captureScreenFrame = useCallback(async () => {
    const video = screenVideoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement("canvas");
    const scale = 640 / video.videoWidth;
    canvas.width = 640;
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.6);
    setVisualItems((prev) => {
      if (prev.length >= 12) return prev;
      return prev;
    });
    await addVisualItem(dataUrl, "স্ক্রিন শেয়ার");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startScreenShare = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenStreamRef.current = stream;
      setScreenSharing(true);
      setStatus("স্ক্রিন শেয়ার চলছে — প্রতি ~১৫ সেকেন্ডে একটা ছবি নেওয়া হবে।");
      // Attach to the preview video once it renders.
      setTimeout(() => {
        if (screenVideoRef.current) screenVideoRef.current.srcObject = stream;
      }, 100);
      stream.getVideoTracks()[0]?.addEventListener("ended", () => stopScreenShare());
      screenTimerRef.current = setInterval(() => {
        captureScreenFrame();
      }, 15000);
      // First frame after a short delay.
      setTimeout(() => captureScreenFrame(), 3000);
    } catch {
      setError("স্ক্রিন শেয়ার করা যায়নি — শেয়ার করার উইন্ডো / ট্যাব বেছে নিন, অথবা Cancel চাপলে হবে না।");
    }
  };

  const stopScreenShare = () => {
    if (screenTimerRef.current) clearInterval(screenTimerRef.current);
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    setScreenSharing(false);
    setStatus("স্ক্রিন শেয়ার থেমেছে।");
  };

  const onScreenshotUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      if (dataUrl.startsWith("data:image/")) addVisualItem(dataUrl, "স্ক্রিনশট");
    };
    reader.readAsDataURL(file);
  };

  const makeSummary = async () => {
    if (!groqKey.trim()) {
      setError("আগে Groq API Key বসান — সেটিংসে console.groq.com থেকে নেওয়া ফ্রি Key-টা দিলেই সামারি তৈরি হবে।");
      return;
    }
    setBusy(true);
    setError("");
    setStatus("সামারি বানানো হচ্ছে…");
    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "x-groq-key": groqKey.trim(), "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title || "মিটিং",
          topic,
          mode,
          transcript,
          micTranscript,
          notes,
          visualNotes: visualItems.map((v) => v.text),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "সামারি তৈরি করা যায়নি।");
        setStatus("");
        return;
      }
      setSummary(data.summary as Summary);
      setStatus("সামারি তৈরি হয়েছে।");
    } catch {
      setError("Groq-এর সাথে যোগাযোগ করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।");
    } finally {
      setBusy(false);
    }
  };

  const currentMeeting = (): Meeting => ({
    id: currentId || `${Date.now()}`,
    title: title || "মিটিং",
    topic,
    mode,
    date: new Date().toLocaleString("bn-BD"),
    durationSec: seconds,
    transcript,
    micTranscript,
    notes,
    visualNotes: visualItems.map((v) => v.text),
    summary,
  });

  const saveMeeting = () => {
    const m = currentMeeting();
    const list = meetings.some((x) => x.id === m.id)
      ? meetings.map((x) => (x.id === m.id ? m : x))
      : [m, ...meetings];
    persistMeetings(list);
    setCurrentId(m.id);
    setStatus("মিটিং সেভ হয়েছে — এই ব্রাউজারে থাকবে।");
  };

  const openMeeting = (m: Meeting) => {
    setCurrentId(m.id);
    setTitle(m.title);
    setTopic(m.topic);
    setMode(m.mode);
    setTranscript(m.transcript);
    setMicTranscript(m.micTranscript);
    setNotes(m.notes);
    setSummary(m.summary);
    setVisualItems(m.visualNotes.map((t, i) => ({ id: `${m.id}-${i}`, image: "", text: t })));
    setAudioUrl("");
    setAudioBlob(null);
    setSeconds(m.durationSec);
    setStatus("সেভ করা মিটিং খোলা হয়েছে।");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteMeeting = (id: string) => {
    if (!window.confirm("মুছে ফেলবে? মুছলে আর ফেরত পাওয়া যাবে না।")) return;
    persistMeetings(meetings.filter((m) => m.id !== id));
  };

  const shareLink = (): string => {
    if (!summary) return "";
    const payload = { title: title || "মিটিং", date: new Date().toLocaleString("bn-BD"), mode, summary };
    const encoded = btoa(
      encodeURIComponent(JSON.stringify(payload))
        .replace(/%([0-9A-F]{2})/g, (_m, p) => String.fromCharCode(parseInt(p, 16)))
    )
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    return `${window.location.origin}/share?d=${encoded}`;
  };

  const copyShareLink = async () => {
    const link = shareLink();
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setStatus("শেয়ার লিংক কপি হয়েছে — এতে শুধু সামারি যাবে, আসল লেখা আর প্রাইভেট নোট যাবে না।");
    } catch {
      setError("লিংক কপি করা যায়নি — লিংকটা হাতে কপি করুন: " + link);
    }
  };

  const copySummary = async () => {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(summaryToMarkdown(currentMeeting()));
      setStatus("সামারি কপি হয়েছে।");
    } catch {
      setError("কপি করা যায়নি।");
    }
  };

  const visualNotesText = visualItems.map((v) => v.text).join("\n");

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-2xl px-4 py-6">
        <header>
          <h1 className="text-2xl font-bold text-blue-900">Meeting Summary Tool</h1>
          <p className="mt-1 text-sm text-slate-600">
            মিটিং রেকর্ড করুন, Groq Whisper দিয়ে লেখা তৈরি করুন, বাংলায় সামারি পান।
          </p>
          <p className="mt-2 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
            ফোনে WhatsApp কলে কথা বললে ফোনটা স্পিকারে রাখুন, ল্যাপটপের মাইকের কাছে রাখুন। রেকর্ডের আগে
            ক্লায়েন্টকে জানিয়ে নিন যে মিটিংটা রেকর্ড হচ্ছে।
          </p>
        </header>

        {error && <p className="mt-4 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-800">{error}</p>}
        {status && !error && <p className="mt-4 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-900">{status}</p>}

        {/* Groq key */}
        <section className="mt-5 rounded-xl bg-white border border-slate-200 p-4 shadow-sm">
          <h2 className="font-semibold text-blue-900">Groq Key — ফ্রি</h2>
          <p className="text-sm text-slate-600">
            console.groq.com থেকে ফ্রি Key বানান (কার্ড লাগে না, Key <code>gsk-</code> দিয়ে শুরু হয়)। Key শুধু এই
            ব্রাউজারেই থাকবে, কোথাও পাঠানো হবে না — প্রতিটা অনুরোধের সাথে শুধু Groq-এ যাবে।
          </p>
          {keySaved ? (
            <div className="mt-3 flex items-center gap-3">
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm text-emerald-800">Key বসানো আছে ✓</span>
              <button onClick={removeKey} className="rounded-lg border px-3 py-1 text-sm">
                Key মুছুন
              </button>
            </div>
          ) : (
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                type="password"
                value={groqKey}
                onChange={(e) => setGroqKey(e.target.value)}
                placeholder="gsk-..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2"
              />
              <button onClick={saveKey} className="rounded-lg bg-blue-900 px-4 py-2 text-white">
                Key সেভ করুন
              </button>
            </div>
          )}
        </section>

        {/* Meeting details */}
        <section className="mt-5 rounded-xl bg-white border border-slate-200 p-4 shadow-sm">
          <h2 className="font-semibold text-blue-900">১. মিটিংয়ের তথ্য</h2>
          <div className="mt-3 flex gap-2">
            <button
              onClick={() => setMode("meeting")}
              className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium ${mode === "meeting" ? "bg-blue-900 text-white" : "border border-slate-300"}`}
            >
              💼 ক্লায়েন্ট মিটিং
            </button>
            <button
              onClick={() => setMode("class")}
              className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium ${mode === "class" ? "bg-blue-900 text-white" : "border border-slate-300"}`}
            >
              🎓 অনলাইন ক্লাস
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {mode === "class"
              ? "ক্লাস মোডে সামারি হবে শুধু শিক্ষকের পড়ানো থেকে — তোমার কথা সামারিতে যাবে না।"
              : "মিটিং মোডে দুজনের কথাই সামারিতে যাবে।"}
          </p>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="ক্লায়েন্টের নাম / মিটিংয়ের শিরোনাম"
            className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="মিটিংয়ের বিষয়"
            className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          <div className="mt-2 flex items-center gap-2 text-sm">
            <label>লাইভ লেখার ভাষা:</label>
            <select value={lang} onChange={(e) => setLang(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1">
              <option value="bn-BD">বাংলা</option>
              <option value="en-US">English</option>
            </select>
          </div>
        </section>

        {/* Recorder */}
        <section className="mt-5 rounded-xl bg-white border border-slate-200 p-4 shadow-sm">
          <h2 className="font-semibold text-blue-900">২. রেকর্ড করুন</h2>
          <p className="mt-1 text-3xl font-mono font-bold">{fmtTime(seconds)}</p>
          <div className="mt-3 flex gap-2">
            {!recording ? (
              <button onClick={startRecording} className="flex-1 rounded-lg bg-red-600 px-4 py-2 font-medium text-white">
                ▶ Start — রেকর্ড শুরু
              </button>
            ) : (
              <button onClick={stopRecording} className="flex-1 rounded-lg bg-slate-800 px-4 py-2 font-medium text-white">
                ■ Stop — রেকর্ড থামান
              </button>
            )}
          </div>
          {audioUrl && (
            <div className="mt-3">
              <audio controls src={audioUrl} className="w-full" />
              <a href={audioUrl} download={`meeting-audio-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.webm`} className="mt-2 inline-block text-sm text-blue-800 underline">
                ⬇ রেকর্ড ডাউনলোড করুন (.webm)
              </a>
            </div>
          )}
          <button onClick={transcribe} disabled={busy || !audioBlob} className="mt-3 w-full rounded-lg bg-blue-900 px-4 py-2 font-medium text-white disabled:opacity-50">
            {busy ? "লেখা তৈরি হচ্ছে…" : "🎧 Whisper দিয়ে লেখা তৈরি করুন"}
          </button>
          <p className="mt-2 text-xs text-slate-500">
            লাইভ লেখা শুধু তোমার মাইকের কথা ধরে। ক্লায়েন্টের কথা লেখা হয় রেকর্ড থেকে, Whisper দিয়ে — Stop-এর পর।
          </p>
          <label className="mt-3 block text-sm font-medium">লাইভ লেখা (শুধু তোমার মাইক)</label>
          <textarea value={micTranscript} onChange={(e) => setMicTranscript(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" placeholder="তুমি যা বলবে, এখানে লেখা হবে…" />
          <label className="mt-3 block text-sm font-medium">Whisper লেখা (ক্লায়েন্ট + তুমি)</label>
          <textarea value={transcript} onChange={(e) => setTranscript(e.target.value)} rows={5} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" placeholder="Whisper চালালে এখানে লেখা আসবে…" />
          <label className="mt-3 block text-sm font-medium">নিজের নোট</label>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" placeholder="মিটিং চলাকালীন নোট লিখুন…" />
        </section>

        {/* Screen share / visual */}
        <section className="mt-5 rounded-xl bg-white border border-slate-200 p-4 shadow-sm">
          <h2 className="font-semibold text-blue-900">৩. স্ক্রিনে যা দেখানো হচ্ছে</h2>
          <p className="mt-1 text-sm text-slate-600">
            এই সাইট নিজে থেকে অন্য ট্যাবের ভিডিও বা ফোনের স্ক্রিন দেখতে পারে না। ক্লায়েন্ট কিছু দেখালে তুমি নিচের
            যেকোনো একটা করো — তাহলেই সেটা সামারিতে যাবে।
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            {!screenSharing ? (
              <button onClick={startScreenShare} className="flex-1 rounded-lg bg-blue-900 px-4 py-2 font-medium text-white">
                🖥 Share Screen
              </button>
            ) : (
              <button onClick={stopScreenShare} className="flex-1 rounded-lg bg-slate-800 px-4 py-2 font-medium text-white">
                Share বন্ধ করুন
              </button>
            )}
            <label className="flex-1 cursor-pointer rounded-lg border border-slate-300 px-4 py-2 text-center font-medium">
              📷 স্ক্রিনশট আপলোড
              <input type="file" accept="image/*" className="hidden" onChange={(e) => onScreenshotUpload(e.target.files?.[0])} />
            </label>
          </div>
          {screenSharing && <video ref={screenVideoRef} autoPlay muted playsInline className="mt-3 w-full rounded-lg border" />}
          {visualItems.length > 0 && (
            <div className="mt-3 space-y-3">
              {visualItems.map((v) => (
                <div key={v.id} className="rounded-lg border border-slate-200 p-2">
                  {v.image && <img src={v.image} alt="স্ক্রিনে দেখানো হয়েছে" className="max-h-48 w-full rounded object-contain bg-slate-100" />}
                  <textarea
                    value={v.text}
                    onChange={(e) => setVisualItems((prev) => prev.map((x) => (x.id === v.id ? { ...x, text: e.target.value } : x)))}
                    rows={2}
                    className="mt-2 w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                  />
                  <button onClick={() => setVisualItems((prev) => prev.filter((x) => x.id !== v.id))} className="text-xs text-red-700 underline">
                    মুছুন
                  </button>
                </div>
              ))}
            </div>
          )}
          <p className="mt-2 hidden">{visualNotesText}</p>
        </section>

        {/* Summary */}
        <section className="mt-5 rounded-xl bg-white border border-slate-200 p-4 shadow-sm">
          <h2 className="font-semibold text-blue-900">৪. সামারি</h2>
          <button onClick={makeSummary} disabled={busy} className="mt-3 w-full rounded-lg bg-blue-900 px-4 py-2 font-medium text-white disabled:opacity-50">
            {busy ? "সামারি বানানো হচ্ছে…" : "✨ সামারি বানান"}
          </button>
          {summary && (
            <div className="mt-4 space-y-4">
              <div>
                <h3 className="font-semibold">সারসংক্ষেপ</h3>
                <p className="whitespace-pre-wrap">{summary.summary}</p>
              </div>
              <div>
                <h3 className="font-semibold">মূল পয়েন্ট</h3>
                <ul className="list-disc pl-5">
                  {summary.keyPoints.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-semibold">সিদ্ধান্ত</h3>
                <ul className="list-disc pl-5">
                  {summary.decisions.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-semibold">কাজের তালিকা</h3>
                <ul className="list-disc pl-5">
                  {summary.actions.map((a, i) => (
                    <li key={i}>
                      {a.text}
                      {a.owner ? ` — ${a.owner}` : ""}
                      {a.due ? ` (${a.due})` : ""}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-semibold">কে কী বললেন</h3>
                <p className="text-xs text-slate-500">
                  মাইকে দুজনের কথা মিশে যায়, তাই এটা সেরা অনুমান মাত্র — ১০০% নিখুঁত হবে না।
                </p>
                {summary.speakers.map((sp, i) => (
                  <div key={i} className="mt-2">
                    <p className="font-medium">{sp.name}</p>
                    <ul className="list-disc pl-5">
                      {sp.points.map((p, j) => (
                        <li key={j}>{p}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              {summary.visualSummary && (
                <div>
                  <h3 className="font-semibold">যা দেখানো হয়েছে</h3>
                  <p className="whitespace-pre-wrap">{summary.visualSummary}</p>
                </div>
              )}
              <div className="flex flex-wrap gap-2 pt-2">
                <button onClick={copySummary} className="rounded-lg border px-3 py-2 text-sm">
                  📋 সামারি কপি
                </button>
                <button
                  onClick={() => downloadFile(`${title || "meeting"}.md`, summaryToMarkdown(currentMeeting()), "text/markdown")}
                  className="rounded-lg border px-3 py-2 text-sm"
                >
                  ⬇ .md ডাউনলোড
                </button>
                <button
                  onClick={() => downloadFile(`${title || "meeting"}.txt`, summaryToMarkdown(currentMeeting()), "text/plain")}
                  className="rounded-lg border px-3 py-2 text-sm"
                >
                  ⬇ .txt ডাউনলোড
                </button>
                <button onClick={copyShareLink} className="rounded-lg border px-3 py-2 text-sm">
                  🔗 শেয়ার লিংক কপি
                </button>
              </div>
            </div>
          )}
          <button onClick={saveMeeting} className="mt-4 w-full rounded-lg bg-emerald-700 px-4 py-2 font-medium text-white">
            💾 মিটিং সেভ করুন
          </button>
          <p className="mt-2 text-xs text-slate-500">
            মিটিং এই ব্রাউজারেই সেভ থাকে (localStorage)। কোনো আলাদা লগইন নেই — অন্য ডিভাইসে দেখতে চাইলে শেয়ার
            লিংক ব্যবহার করুন।
          </p>
        </section>

        {/* Saved meetings */}
        <section className="mt-5 rounded-xl bg-white border border-slate-200 p-4 shadow-sm">
          <h2 className="font-semibold text-blue-900">৫. সেভ করা মিটিং</h2>
          {meetings.length === 0 && <p className="mt-2 text-sm text-slate-500">এখনো কোনো মিটিং সেভ করা হয়নি।</p>}
          <ul className="mt-2 space-y-2">
            {meetings.map((m) => (
              <li key={m.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                <button onClick={() => openMeeting(m)} className="text-left">
                  <span className="font-medium">{m.title}</span>
                  <span className="block text-xs text-slate-500">{m.date}</span>
                </button>
                <button onClick={() => deleteMeeting(m.id)} className="rounded-lg border px-2 py-1 text-sm text-red-700">
                  🗑 মুছুন
                </button>
              </li>
            ))}
          </ul>
        </section>

        <footer className="mt-6 text-center text-xs text-slate-400">
          Meeting Summary Tool — Next.js ভার্সন। Groq ফ্রি Key দিয়ে চলে, কার্ড লাগে না।
        </footer>
      </div>
    </main>
  );
}
