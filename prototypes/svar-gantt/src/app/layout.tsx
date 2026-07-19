import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SVAR Community 甘特图原型",
  description: "一次性 1,000 任务交互能力验证",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
