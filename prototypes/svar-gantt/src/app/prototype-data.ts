import type { ILink, ITask } from "@svar-ui/react-gantt";

export type ScheduleMode = "current" | "suggested";

export interface PrototypeTask extends ITask {
  id: number;
  text: string;
  owner: string;
  branch: string;
  status: string;
  locked: boolean;
  currentStart: Date;
  currentEnd: Date;
  suggestedStart: Date;
  suggestedEnd: Date;
}

export interface PrototypeDataset {
  tasks: PrototypeTask[];
  links: ILink[];
  lockedTaskIds: Set<number>;
  suggestedChangeCount: number;
  range: {
    start: Date;
    end: Date;
  };
}

const owners = ["林知夏", "陈屿", "周放", "宋遥", "许澄", "顾言"];
const statuses = ["待处理", "开发中", "联调中", "待验收"];

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

interface MakeTaskInput {
  id: number;
  text: string;
  owner: string;
  branch: string;
  status: string;
  locked: boolean;
  parent: number;
  type: "summary" | "task";
  open?: boolean;
  progress: number;
  currentStart: Date;
  currentEnd: Date;
  suggestedShift?: number;
}

function makeTask(task: MakeTaskInput): PrototypeTask {
  const suggestedShift = task.suggestedShift ?? 0;

  return {
    ...task,
    start: task.currentStart,
    end: task.currentEnd,
    duration: Math.max(
      1,
      Math.round(
        (task.currentEnd.getTime() - task.currentStart.getTime()) /
          (24 * 60 * 60 * 1000),
      ),
    ),
    currentStart: task.currentStart,
    currentEnd: task.currentEnd,
    suggestedStart: addDays(task.currentStart, suggestedShift),
    suggestedEnd: addDays(task.currentEnd, suggestedShift),
  };
}

export function createPrototypeDataset(): PrototypeDataset {
  const projectStart = new Date(2026, 6, 6);
  const tasks: PrototypeTask[] = [];
  const links: ILink[] = [];
  const lockedTaskIds = new Set<number>();
  let nextId = 1;
  let suggestedChangeCount = 0;

  for (let phaseIndex = 0; phaseIndex < 10; phaseIndex += 1) {
    const phaseId = nextId;
    nextId += 1;
    const phaseStart = addDays(projectStart, phaseIndex * 18);

    tasks.push(
      makeTask({
        id: phaseId,
        text: `阶段 ${phaseIndex + 1}`,
        owner: "项目组",
        branch: "—",
        status: phaseIndex < 2 ? "开发中" : "待处理",
        locked: false,
        parent: 0,
        type: "summary",
        open: true,
        progress: Math.max(0, 70 - phaseIndex * 7),
        currentStart: phaseStart,
        currentEnd: addDays(phaseStart, 31),
      }),
    );

    for (let streamIndex = 0; streamIndex < 9; streamIndex += 1) {
      const streamId = nextId;
      nextId += 1;
      const streamStart = addDays(phaseStart, streamIndex * 2);

      tasks.push(
        makeTask({
          id: streamId,
          text: `${phaseIndex + 1}.${streamIndex + 1} 工作流`,
          owner: owners[(phaseIndex + streamIndex) % owners.length],
          branch: "—",
          status: statuses[(phaseIndex + streamIndex) % statuses.length],
          locked: false,
          parent: phaseId,
          type: "summary",
          open: true,
          progress: (phaseIndex * 13 + streamIndex * 9) % 100,
          currentStart: streamStart,
          currentEnd: addDays(streamStart, 13),
        }),
      );

      let previousLeafId: number | undefined;

      for (let leafIndex = 0; leafIndex < 10; leafIndex += 1) {
        const leafId = nextId;
        nextId += 1;
        const start = addDays(streamStart, leafIndex);
        const duration = 2 + ((phaseIndex + streamIndex + leafIndex) % 4);
        const locked = leafId % 17 === 0;
        const suggestedShift = leafId % 5 === 0 ? 2 : 0;

        if (locked) lockedTaskIds.add(leafId);
        if (suggestedShift > 0) suggestedChangeCount += 1;

        tasks.push(
          makeTask({
            id: leafId,
            text: `${phaseIndex + 1}.${streamIndex + 1}.${leafIndex + 1} 任务`,
            owner: owners[(phaseIndex + streamIndex + leafIndex) % owners.length],
            branch: `feature/p${phaseIndex + 1}-s${streamIndex + 1}-t${leafIndex + 1}`,
            status:
              statuses[(phaseIndex * 3 + streamIndex + leafIndex) % statuses.length],
            locked,
            parent: streamId,
            type: "task",
            progress: (phaseIndex * 17 + streamIndex * 11 + leafIndex * 7) % 100,
            currentStart: start,
            currentEnd: addDays(start, duration),
            suggestedShift,
          }),
        );

        if (previousLeafId !== undefined) {
          links.push({
            id: `link-${previousLeafId}-${leafId}`,
            source: previousLeafId,
            target: leafId,
            type: "e2s",
          });
        }

        previousLeafId = leafId;
      }
    }
  }

  if (tasks.length !== 1_000) {
    throw new Error(`Prototype fixture must contain 1,000 tasks, got ${tasks.length}`);
  }

  return {
    tasks,
    links,
    lockedTaskIds,
    suggestedChangeCount,
    range: {
      start: addDays(projectStart, -7),
      end: addDays(projectStart, 225),
    },
  };
}

export function tasksForMode(
  tasks: PrototypeTask[],
  mode: ScheduleMode,
): PrototypeTask[] {
  return tasks.map((task) => ({
    ...task,
    start: mode === "current" ? task.currentStart : task.suggestedStart,
    end: mode === "current" ? task.currentEnd : task.suggestedEnd,
  }));
}
