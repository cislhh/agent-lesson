import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Azo Missions",
  description: "排期优先的团队项目管理平台",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
