# Meeting Summary Tool — Next.js version

Record a meeting with your mic, transcribe it with Groq's free Whisper,
and get a clean Bengali summary — with decisions, action items, who said
what, and what was shown on screen.

This is the **Next.js version**, built to be pushed to GitHub and deployed
on Vercel. It is **not** the Muse Space version — there is no
`@hatch/space-sdk`, no Bun server actions, and no SQLite file here.

## What it does

- **Recorder page:** meeting title, topic, and mode — 💼 Client Meeting
  (ক্লায়েন্ট মিটিং) or 🎓 Online Class (অনলাইন ক্লাস). In class mode the
  summary comes only from the teacher's words, never from Sanjid's mic words.
- **Mic recording:** MediaRecorder, Start/Stop, timer, audio player,
  download the recording as `.webm`. For a phone WhatsApp call, keep the
  phone on speaker near the laptop mic so the client's voice is picked up.
  Tell the client the meeting is being recorded.
- **Transcription:** `POST /api/transcribe` calls Groq Whisper
  (`whisper-large-v3-turbo`, free, no card). The recording is sent to Groq
  only when you run transcription, with your own key.
- **Summary:** `POST /api/summarize` calls Groq's free chat model
  (`llama-3.3-70b-versatile`) and returns a short Bengali summary, key
  points, decisions, action items (owner / due date only when stated), and
  a "কে কী বললেন" speaker 1 / speaker 2 section. Speaker separation is
  best-effort — the mic mixes both voices, so it cannot be perfect, and
  the UI says so honestly.
- **Screen / visual notes:** a Share Screen button (`getDisplayMedia`)
  captures a frame about every 15 seconds, and you can upload a
  screenshot/photo. Each frame is described (Groq vision, best-effort)
  and included in the summary under "যা দেখানো হয়েছে". The site cannot
  see another tab's video or a phone screen automatically — you must share
  your screen or upload a screenshot.
- **Save:** meetings are saved in the browser's localStorage, with a list,
  open, delete, copy summary, and download as `.txt` / `.md`.
- **Share:** a saved summary can be shared as a link (`/share?d=…`) that
  encodes only the summary — never the transcript or private notes — and
  opens read-only. There is no separate login system; meetings live in
  this browser.

## Groq key (free, no card)

1. Go to https://console.groq.com — create a free account (Google login works).
2. API Keys → Create API Key. The key starts with `gsk-`. Copy it once.
3. Open the app, paste the key in the Groq Key card, save it.
4. The key is stored only in your browser's localStorage and sent with
   each request to Groq. It is never hardcoded and never committed.

Free limits (Nov 2026): 20 requests/min, 2,000/day, 7,200 audio
seconds/hour, 28,800/day (~8 hours/day), 25 MB max file.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. No env vars are required — the Groq key is
entered in the UI.

## Deploy on Vercel

1. Push this folder to GitHub.
2. In Vercel, Import Project → select the repository.
3. Framework: Next.js (auto-detected). Build command: `npm run build`.
4. No environment variables are required — the Groq key is entered in
   the UI by each user.
5. Deploy.

## Tech

Next.js 14 App Router, TypeScript, Tailwind CSS, React 18. API routes
under `app/api/`. No database — meetings live in localStorage.
