import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

function groqErrorMessage(status: number): string {
  if (status === 401 || status === 403)
    return "Groq Key-টা কাজ করছে না (ভুল বা মেয়াদ শেষ)। সেটিংসে ঠিক Key-টা বসান।";
  if (status === 429)
    return "Groq-এর ফ্রি লিমিট শেষ হয়ে গেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।";
  if (status === 413)
    return "রেকর্ডিংটা Groq-এর ফ্রি সীমার (২৫ MB) চেয়ে বড়। ছোট করে আবার রেকর্ড করুন।";
  return `Whisper দিয়ে লেখা তৈরি করা যায়নি (Groq: ${status})।`;
}

export async function POST(req: NextRequest) {
  try {
    const key = req.headers.get("x-groq-key")?.trim() || "";
    if (!key) {
      return NextResponse.json(
        { error: "আগে Groq API Key বসান — নিচের সেটিংসে console.groq.com থেকে নেওয়া ফ্রি Key-টা দিলেই Whisper দিয়ে লেখা তৈরি হবে।" },
        { status: 400 }
      );
    }
    const form = await req.formData();
    const audio = form.get("audio");
    if (!audio || typeof audio === "string") {
      return NextResponse.json({ error: "কোনো অডিও ফাইল পাওয়া যায়নি।" }, { status: 400 });
    }
    const out = new FormData();
    out.append("file", audio, (audio as File).name || "meeting.webm");
    out.append("model", "whisper-large-v3-turbo");
    out.append("response_format", "json");

    const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: out,
    });
    if (!res.ok) {
      return NextResponse.json({ error: groqErrorMessage(res.status) }, { status: 502 });
    }
    const data = await res.json();
    return NextResponse.json({ text: data.text || "" });
  } catch {
    return NextResponse.json(
      { error: "Groq-এর সাথে যোগাযোগ করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।" },
      { status: 502 }
    );
  }
}
