"use client";

import {
  Gantt,
  Willow,
  type IApi,
  type IColumnConfig,
  type ITask,
} from "@svar-ui/react-gantt";
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  createPrototypeDataset,
  tasksForMode,
  type ScheduleMode,
} from "./prototype-data";

const baseColumns: IColumnConfig[] = [
  {
    id: "text",
    header: [{ text: "任务" }],
    width: 270,
    flexgrow: 1,
    resize: true,
  },
  {
    id: "owner",
    header: [{ text: "负责人" }],
    width: 96,
    resize: true,
  },
  {
    id: "status",
    header: [{ text: "状态" }],
    width: 86,
    resize: true,
  },
  {
    id: "locked",
    header: [{ text: "锁定" }],
    width: 64,
    align: "center",
    template: (locked: boolean) => (locked ? "🔒" : "—"),
  },
];

const branchColumn: IColumnConfig = {
  id: "branch",
  header: [{ text: "开发分支" }],
  width: 190,
  resize: true,
};

function ModeButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-md px-3 py-2 text-sm font-medium transition ${
        active
          ? "bg-slate-950 text-white"
          : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
      }`}
    >
      {children}
    </button>
  );
}

export function GanttPrototype() {
  const dataset = useMemo(() => createPrototypeDataset(), []);
  const [mode, setMode] = useState<ScheduleMode>("current");
  const [showBranch, setShowBranch] = useState(true);
  const [lastEvent, setLastEvent] = useState("等待交互");
  const [renderDuration, setRenderDuration] = useState<number | null>(null);
  const renderStartedAt = useRef<number | null>(null);

  const columns = useMemo(
    () => (showBranch ? [...baseColumns, branchColumn] : baseColumns),
    [showBranch],
  );

  const tasks = useMemo(
    () => tasksForMode(dataset.tasks, mode),
    [dataset.tasks, mode],
  );

  useLayoutEffect(() => {
    if (renderStartedAt.current === null) return;
    setRenderDuration(performance.now() - renderStartedAt.current);
    renderStartedAt.current = null;
  }, [mode, showBranch]);

  const changeMode = (nextMode: ScheduleMode) => {
    renderStartedAt.current = performance.now();
    setMode(nextMode);
    setLastEvent(
      nextMode === "current"
        ? "切换到当前计划"
        : `切换到建议计划（${dataset.suggestedChangeCount} 项移动）`,
    );
  };

  const toggleBranchColumn = () => {
    renderStartedAt.current = performance.now();
    setShowBranch((visible) => !visible);
    setLastEvent(showBranch ? "隐藏开发分支列" : "显示开发分支列");
  };

  const initGantt = useCallback(
    (api: IApi) => {
      const blockLockedTask = (event?: { id?: string | number }) => {
        if (event?.id === undefined) return true;

        const id = Number(event.id);
        if (!dataset.lockedTaskIds.has(id)) return true;

        setLastEvent(`已拦截锁定任务 #${id} 的计划变更`);
        return false;
      };

      api.intercept("drag-task", blockLockedTask);
      api.intercept("update-task", blockLockedTask);
      api.on("update-task", (event?: { id?: string | number; task?: ITask }) => {
        if (event?.id === undefined) return;
        const start = event.task?.start?.toLocaleDateString("zh-CN") ?? "未知日期";
        const end = event.task?.end?.toLocaleDateString("zh-CN") ?? "未知日期";
        setLastEvent(`任务 #${event.id} 已拖动/缩放：${start} → ${end}`);
      });
    },
    [dataset.lockedTaskIds],
  );

  return (
    <main className="flex min-h-screen flex-col bg-slate-100 text-slate-950">
      <header className="border-b border-slate-200 bg-white px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-700">
              Disposable prototype · OpenSpec task 1.3
            </p>
            <h1 className="mt-1 text-xl font-semibold">SVAR Community 甘特图能力验证</h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-600">
              仅使用生成数据和公开社区版 API；锁定任务显示 🔒，可拖动或缩放未锁定叶子任务。
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <ModeButton
              active={mode === "current"}
              onClick={() => changeMode("current")}
            >
              当前计划
            </ModeButton>
            <ModeButton
              active={mode === "suggested"}
              onClick={() => changeMode("suggested")}
            >
              建议计划
            </ModeButton>
            <ModeButton active={showBranch} onClick={toggleBranchColumn}>
              开发分支列
            </ModeButton>
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <Metric label="任务" value={dataset.tasks.length.toLocaleString("zh-CN")} />
          <Metric label="依赖" value={dataset.links.length.toLocaleString("zh-CN")} />
          <Metric label="锁定叶子" value={dataset.lockedTaskIds.size.toString()} />
          <Metric label="建议变更" value={dataset.suggestedChangeCount.toString()} />
          <Metric label="当前模式" value={mode === "current" ? "当前" : "建议"} />
          <Metric
            label="最近切换提交"
            value={renderDuration === null ? "—" : `${renderDuration.toFixed(1)} ms`}
          />
        </dl>
      </header>

      <section className="p-4">
        <div className="mb-3 flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-sm">
          <span className="mr-2 font-semibold text-slate-950">最近事件</span>
          <span aria-live="polite">{lastEvent}</span>
        </div>

        <div className="h-[720px] overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
          <Willow fonts={false}>
            <Gantt
              key={`${mode}-${showBranch ? "branch" : "compact"}`}
              tasks={tasks}
              links={dataset.links}
              columns={columns}
              start={dataset.range.start}
              end={dataset.range.end}
              cellWidth={34}
              cellHeight={38}
              scaleHeight={52}
              scales={[
                { unit: "month", step: 1, format: "%F %Y" },
                { unit: "day", step: 1, format: "%d" },
              ]}
              init={initGantt}
            />
          </Willow>
        </div>
      </section>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-semibold text-slate-900">{value}</dd>
    </div>
  );
}
