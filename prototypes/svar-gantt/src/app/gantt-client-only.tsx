"use client";

import dynamic from "next/dynamic";

export const ClientOnlyGanttPrototype = dynamic(
  () =>
    import("./gantt-prototype").then((module) => module.GanttPrototype),
  {
    ssr: false,
    loading: () => (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 text-sm text-slate-600">
        正在装载 1,000 条甘特图验证数据…
      </main>
    ),
  },
);
