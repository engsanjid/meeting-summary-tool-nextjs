export type Mode = "meeting" | "class";

export interface ActionItem {
  text: string;
  owner?: string;
  due?: string;
}

export interface SpeakerSection {
  name: string;
  points: string[];
}

export interface Summary {
  summary: string;
  keyPoints: string[];
  decisions: string[];
  actions: ActionItem[];
  speakers: SpeakerSection[];
  visualSummary?: string;
}

export interface Meeting {
  id: string;
  title: string;
  topic: string;
  mode: Mode;
  date: string;
  durationSec: number;
  transcript: string;
  micTranscript: string;
  notes: string;
  visualNotes: string[];
  summary: Summary | null;
}

export const emptySummary = (): Summary => ({
  summary: "",
  keyPoints: [],
  decisions: [],
  actions: [],
  speakers: [],
  visualSummary: "",
});

export function summaryToMarkdown(m: Meeting): string {
  const s = m.summary;
  if (!s) return `${m.title}\n\nকোনো সামারি নেই।`;
  const lines: string[] = [];
  lines.push(`# ${m.title}`);
  lines.push("");
  lines.push(`তারিখ: ${m.date} | মোড: ${m.mode === "class" ? "অনলাইন ক্লাস" : "ক্লায়েন্ট মিটিং"}`);
  if (m.topic) lines.push(`বিষয়: ${m.topic}`);
  lines.push("");
  lines.push("## সারসংক্ষেপ");
  lines.push(s.summary || "-");
  lines.push("");
  lines.push("## মূল পয়েন্ট");
  s.keyPoints.forEach((p) => lines.push(`- ${p}`));
  lines.push("");
  lines.push("## সিদ্ধান্ত");
  s.decisions.forEach((p) => lines.push(`- ${p}`));
  lines.push("");
  lines.push("## কাজের তালিকা");
  s.actions.forEach((a) =>
    lines.push(`- ${a.text}${a.owner ? ` — ${a.owner}` : ""}${a.due ? ` (${a.due})` : ""}`)
  );
  lines.push("");
  lines.push("## কে কী বললেন");
  s.speakers.forEach((sp) => {
    lines.push(`### ${sp.name}`);
    sp.points.forEach((p) => lines.push(`- ${p}`));
  });
  if (s.visualSummary) {
    lines.push("");
    lines.push("## যা দেখানো হয়েছে");
    lines.push(s.visualSummary);
  }
  return lines.join("\n");
}

export function summaryToText(m: Meeting): string {
  return summaryToMarkdown(m);
}
