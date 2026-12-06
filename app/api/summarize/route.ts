import { NextRequest, NextResponse } from "next/server";
import type { Summary } from "@/app/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

// Groq retired llama-3.3-70b-versatile for free/developer accounts on 16 Aug 2026 (404) —
// its official replacement is openai/gpt-oss-120b, which supports json_object mode.
const MODEL = "openai/gpt-oss-120b";

function fallbackSummary(raw: string): Summary {
  return {
    summary: raw || "সামারি তৈরি করা যায়নি।",
    keyPoints: [],
    decisions: [],
    actions: [],
    speakers: [],
    visualSummary: "",
  };
}

export async function POST(req: NextRequest) {
  try {
    const key = req.headers.get("x-groq-key")?.trim() || "";
    if (!key) {
      return NextResponse.json(
        { error: "আগে Groq API Key বসান — সেটিংসে console.groq.com থেকে নেওয়া ফ্রি Key-টা দিলেই সামারি তৈরি হবে।" },
        { status: 400 }
      );
    }
    const body = await req.json();
    const title: string = body.title || "মিটিং";
    const topic: string = body.topic || "";
    const mode: string = body.mode || "meeting";
    const transcript: string = body.transcript || "";
    const micTranscript: string = body.micTranscript || "";
    const notes: string = body.notes || "";
    const visualNotes: string[] = Array.isArray(body.visualNotes) ? body.visualNotes : [];

    if (!transcript.trim() && !notes.trim()) {
      return NextResponse.json(
        { error: "সামারি বানানোর মতো কোনো লেখা নেই। আগে রেকর্ড করে Whisper দিয়ে লেখা তৈরি করুন, অথবা নিজের নোট লিখুন।" },
        { status: 400 }
      );
    }

    const isClass = mode === "class";
    const prompt = `তুমি একজন মিটিং সামারি সহকারী। নিচের লেখা থেকে সহজ, স্বাভাবিক বাংলায় সামারি বানাও।

মিটিং: ${title}
বিষয়: ${topic}
মোড: ${isClass ? "অনলাইন ক্লাস — শুধু শিক্ষক যা পড়িয়েছেন সেটা থেকে নোট বানাবে। ছাত্রের (সানজিদের) কথা সামারিতে যাবে না।" : "ক্লায়েন্ট মিটিং"}

${
  isClass
    ? `শিক্ষকের লেখা (Whisper):\n${transcript}\n\n(ছাত্রের মাইকের লেখা সামারিতে ব্যবহার কোরো না — সেটা শুধু নিচে আলাদা করে দেওয়া আছে, উপেক্ষা করো।)`
    : `মিটিংয়ের লেখা (Whisper):\n${transcript}\n\nনিজের মাইকের লেখা:\n${micTranscript}`
}

নিজের নোট:
${notes}

স্ক্রিনে যা দেখানো হয়েছে (ভিজ্যুয়াল নোট):
${visualNotes.length ? visualNotes.join("\n") : "কিছু দেখানো হয়নি।"}

নিয়ম:
- শুধু লেখায় যা আছে সেটাই লেখো — বানিয়ে কিছু যোগ কোরো না।
- Action item-এ owner / due date শুধু তখনই দেবে যখন লেখায় স্পষ্টভাবে বলা আছে।
- বক্তা আলাদা করা: মাইকে দুজনের কথা মিশে যায়, তাই বক্তা ১ / বক্তা ২ হিসেবে সেরা অনুমান দাও — নিখুঁত হবে না।
- ক্লাস মোডে সেকশনগুলো হবে: ম্যাম যা পড়ালেন, গুরুত্বপূর্ণ ধারণা, মনে রাখার কথা, পরের ক্লাসে।

শুধুমাত্র এই JSON-টাই ফেরত দাও, আর কিছু না:
{"summary": "২-৪ বাক্যে সারসংক্ষেপ", "keyPoints": ["এক লাইনে একটা তথ্য"], "decisions": ["সিদ্ধান্ত"], "actions": [{"text": "কাজ", "owner": "", "due": ""}], "speakers": [{"name": "বক্তা ১", "points": ["পয়েন্ট"]}, {"name": "বক্তা ২", "points": ["পয়েন্ট"]}], "visualSummary": "স্ক্রিনে যা দেখানো হয়েছে তার বর্ণনা, না থাকলে খালি"}`;

    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "তুমি সহজ বাংলায় মিটিং সামারি বানাও। শুধু JSON ফেরত দাও।" },
          { role: "user", content: prompt },
        ],
      }),
    });
    if (!res.ok) {
      const status = res.status;
      const msg =
        status === 401 || status === 403
          ? "Groq Key-টা কাজ করছে না (ভুল বা মেয়াদ শেষ)। সেটিংসে ঠিক Key-টা বসান।"
          : status === 429
            ? "Groq-এর ফ্রি লিমিট শেষ হয়ে গেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।"
            : `সামারি তৈরি করা যায়নি (Groq: ${status})।`;
      return NextResponse.json({ error: msg }, { status: 502 });
    }
    const data = await res.json();
    const raw: string = data?.choices?.[0]?.message?.content || "";
    try {
      const parsed = JSON.parse(raw) as Summary;
      return NextResponse.json({
        summary: {
          summary: parsed.summary || raw,
          keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [],
          decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
          actions: Array.isArray(parsed.actions) ? parsed.actions : [],
          speakers: Array.isArray(parsed.speakers) ? parsed.speakers : [],
          visualSummary: parsed.visualSummary || "",
        },
      });
    } catch {
      return NextResponse.json({ summary: fallbackSummary(raw) });
    }
  } catch {
    return NextResponse.json(
      { error: "Groq-এর সাথে যোগাযোগ করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।" },
      { status: 502 }
    );
  }
}
