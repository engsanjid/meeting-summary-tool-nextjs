import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Meeting Summary Tool",
  description: "মিটিং রেকর্ড করুন, Groq Whisper দিয়ে লেখা তৈরি করুন, বাংলায় সামারি পান।",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn">
      <body className="antialiased">{children}</body>
    </html>
  );
}
