"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Summary } from "@/app/lib/types";

interface SharedData {
  title: string;
  date: string;
  mode: string;
  summary: Summary;
}

function ShareView() {
  const params = useSearchParams();
  const [data, setData] = useState<SharedData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const d = params.get("d");
    if (!d) {
      setError("কোনো শেয়ার করা সামারি পাওয়া যায়নি।");
      return;
    }
    try {
      const json = decodeURIComponent(
        atob(d.replace(/-/g, "+").replace(/_/g, "/"))
          .split("")
          .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
          .join("")
      );
      setData(JSON.parse(json) as SharedData);
    } catch {
      setError("এই শেয়ার লিংকটা পড়া যাচ্ছে না — লিংকটা ঠিকভাবে কপি হয়েছে কিনা দেখুন।");
    }
  }, [params]);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-2xl px-4 py-6">
        <p className="text-sm font-semibold text-blue-900">Meeting Summary Tool — শেয়ার করা সামারি</p>
        {error && <p className="mt-4 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-800">{error}</p>}
        {data && (
          <article className="mt-4 rounded-xl bg-white border border-slate-200 p-5 shadow-sm">
            <h1 className="text-xl font-bold text-blue-900">{data.title}</h1>
            <p className="text-sm text-slate-500">
              {data.date} | {data.mode === "class" ? "অনলাইন ক্লাস" : "ক্লায়েন্ট মিটিং"}
            </p>
            <p className="mt-3 text-sm text-slate-500">
              এটা শুধু সামারি — আসল লেখা (ট্রান্সক্রিপ্ট) আর প্রাইভেট নোট এখানে দেওয়া হয়নি।
            </p>
            <h2 className="mt-5 font-semibold">সারসংক্ষেপ</h2>
            <p className="mt-1 whitespace-pre-wrap">{data.summary.summary}</p>
            <h2 className="mt-5 font-semibold">মূল পয়েন্ট</h2>
            <ul className="list-disc pl-5">
              {data.summary.keyPoints.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
            <h2 className="mt-5 font-semibold">সিদ্ধান্ত</h2>
            <ul className="list-disc pl-5">
              {data.summary.decisions.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
            <h2 className="mt-5 font-semibold">কাজের তালিকা</h2>
            <ul className="list-disc pl-5">
              {data.summary.actions.map((a, i) => (
                <li key={i}>
                  {a.text}
                  {a.owner ? ` — ${a.owner}` : ""}
                  {a.due ? ` (${a.due})` : ""}
                </li>
              ))}
            </ul>
            <h2 className="mt-5 font-semibold">কে কী বললেন</h2>
            {data.summary.speakers.map((sp, i) => (
              <div key={i} className="mt-2">
                <p className="font-medium">{sp.name}</p>
                <ul className="list-disc pl-5">
                  {sp.points.map((p, j) => (
                    <li key={j}>{p}</li>
                  ))}
                </ul>
              </div>
            ))}
            {data.summary.visualSummary && (
              <>
                <h2 className="mt-5 font-semibold">যা দেখানো হয়েছে</h2>
                <p className="mt-1 whitespace-pre-wrap">{data.summary.visualSummary}</p>
              </>
            )}
          </article>
        )}
      </div>
    </main>
  );
}

export default function SharePage() {
  return (
    <Suspense fallback={<main className="p-6">লোড হচ্ছে…</main>}>
      <ShareView />
    </Suspense>
  );
}
