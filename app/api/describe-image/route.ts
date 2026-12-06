import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

// Vision model on Groq (image understanding). If it fails, the client
// falls back to a manual note — never block the meeting on this.
// Groq retired meta-llama/llama-4-scout-17b-16e-instruct on 17 Jul 2026 (404) —
// Groq's current vision model is qwen/qwen3.8-27b (multimodal, text + image).
const MODEL = "qwen/qwen3.8-27b";

export async function POST(req: NextRequest) {
  try {
    const key = req.headers.get("x-groq-key")?.trim() || "";
    if (!key) return NextResponse.json({ error: "Groq Key বসানো নেই।" }, { status: 400 });
    const body = await req.json();
    const imageDataUrl: string = body.imageDataUrl || "";
    if (!imageDataUrl.startsWith("data:image/")) {
      return NextResponse.json({ error: "ছবি পাওয়া যায়নি।" }, { status: 400 });
    }
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.2,
        max_tokens: 400,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: "এই ছবিতে / স্ক্রিনে কী দেখানো হচ্ছে, সহজ বাংলায় ২-৩ বাক্যে লেখো। শুধু যা দেখা যাচ্ছে সেটাই লেখো, বানিয়ে কিছু যোগ কোরো না।" },
              { type: "image_url", image_url: { url: imageDataUrl } },
            ],
          },
        ],
      }),
    });
    if (!res.ok) return NextResponse.json({ error: `ছবি বোঝা যায়নি (Groq: ${res.status})।` }, { status: 502 });
    const data = await res.json();
    const text: string = data?.choices?.[0]?.message?.content || "";
    return NextResponse.json({ text: text.trim() });
  } catch {
    return NextResponse.json({ error: "ছবি বোঝা যায়নি।" }, { status: 502 });
  }
}
