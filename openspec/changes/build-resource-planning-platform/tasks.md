## 1. Engineering Decisions and Foundation

- [x] 1.1 Use the Matt Pocock decision-mapping flow to record the package-manager and unit, integration, and end-to-end test framework decisions.
- [x] 1.2 Use the Matt Pocock decision-mapping flow to record the background-work, logging, error-tracking, and performance-monitoring decisions.
- [x] 1.3 Build a disposable 1,000-task interaction prototype to evaluate table, drag-and-drop, and Gantt options against virtualization, dependency, and proposal-review needs.
- [x] 1.4 Use pnpm and the official `create-next-app@latest` to scaffold a Next.js App Router application with strict TypeScript on the selected Node.js LTS version, then pin the exact Node.js and pnpm versions, commit the lockfile, document environment variables, and exclude real secrets or machine-specific addresses.
- [ ] 1.5 Initialize shadcn/ui and Tailwind CSS, define the shared UI ownership rules, and verify business logic does not enter shared UI primitives.
- [ ] 1.6 Configure Prisma, Prisma Migrate, a server-only Prisma client, the Supabase pooled runtime URL, and the separate direct migration URL.
- [ ] 1.7 Configure Supabase Auth session handling for App Router server and client boundaries without granting direct browser access to business tables.
- [ ] 1.8 Add Zod validation for environment variables and establish reusable server-entry validation conventions for forms, Server Actions, and Route Handlers.
- [ ] 1.9 Deploy the authenticated application shell to Vercel using Node.js Runtime and verify Supabase Auth plus pooled Prisma connectivity.
- [ ] 1.10 Configure formatting, linting, type checking, Vitest and React Testing Library tests, PostgreSQL Testcontainer integration tests, and Playwright end-to-end tests as repository truth sources.
- [ ] 1.11 Create the modular-monolith skeleton and public module interfaces for workspaces, projects, task planning, resource planning, scheduling, time tracking, and activity.
- [ ] 1.12 Define shared domain primitives for identifiers, workspace calendar dates, UTC timestamps, integer minutes, optimistic versions, and stable business errors.
- [ ] 1.13 Add repository checks that prevent production modules from importing `__dev__` data, another business module's internal files, or Prisma into client code.

## 2. Workspace, Membership, and Access

- [ ] 2.1 Add Prisma migrations and test fixtures for users, workspaces, workspace memberships, projects, and project memberships.
- [ ] 2.2 Implement Supabase Auth-backed workspace resolution and reject unauthenticated, inactive, or non-member access with stable errors.
- [ ] 2.3 Implement workspace creation, invitation, role changes, member deactivation, and historical-record preservation.
- [ ] 2.4 Implement project creation, project membership management, project-scoped visibility, and project archival.
- [ ] 2.5 Implement centralized server-side authorization policies for workspace administrator, project administrator, project member, and read-only visitor actions.
- [ ] 2.6 Add Prisma migrations and domain rules for default member capacity, workspace workdays, public holidays, leave, and date-specific capacity overrides.
- [ ] 2.7 Implement the effective-capacity calculation and cover normal days, holidays, leave, and member overrides with unit tests.
- [ ] 2.8 Build workspace and project member-management screens with permission-aware controls and server-enforced writes.
- [ ] 2.9 Build the work-calendar and capacity-settings screens and verify calendar changes affect capacity queries.
- [ ] 2.10 Add integration tests covering project isolation, role denial, read-only writes, immediate access revocation, and the absence of direct browser access to Supabase business tables.

## 3. Projects and Task Hierarchy

- [ ] 3.1 Add Prisma migrations for tasks, parent relationships, project ownership, status references, responsible members, plan dates, deadlines, priority, lock state, and optimistic versions.
- [ ] 3.2 Implement project lifecycle queries and commands without exposing database access to pages or route handlers.
- [ ] 3.3 Implement task creation, editing, reordering, and movement with prevention of self-parenting and descendant-parenting cycles.
- [ ] 3.4 Enforce that only leaf tasks can own participants, planned effort, allocations, dependencies, and time entries.
- [ ] 3.5 Implement parent rollups for earliest start, latest end, planned minutes, actual minutes, and weighted completion.
- [ ] 3.6 Implement the unestimated-work and cancelled-task completion rules, including the not-calculable parent state.
- [ ] 3.7 Implement safe subtree removal and descendant-move workflows with explicit user confirmation.
- [ ] 3.8 Build the virtualized task-tree workbench with hierarchy editing, inline task fields, expansion state, and clear parent-derived values.
- [ ] 3.9 Add unit and integration tests for hierarchy mutation, leaf-only invariants, rollups, archival, and concurrent task edits.

## 4. Workflow, Board, Tags, and Custom Fields

- [ ] 4.1 Add Prisma migrations for workflow statuses, system categories, directed transitions, tags, task-tag associations, custom-field definitions, options, and typed task values.
- [ ] 4.2 Implement administrator commands for creating, ordering, editing, and deactivating workflow statuses with active-task migration protection.
- [ ] 4.3 Implement allowed-transition validation as a task-planning domain rule and record successful transitions in activity history.
- [ ] 4.4 Build the project workflow configuration screen and verify project members cannot mutate its configuration.
- [ ] 4.5 Build the status-backed board, including drag-to-transition, rejected-transition rollback, and consistent task filtering.
- [ ] 4.6 Implement administrator tag-dictionary management and member assignment of active tags while preserving disabled historical tags.
- [ ] 4.7 Implement administrator custom-field management for text, number, single-select, multi-select, and date fields.
- [ ] 4.8 Enforce that populated field types cannot change and that deactivated fields retain historical values but reject new edits.
- [ ] 4.9 Render and edit custom-field values in task details and task-tree columns without granting members configuration access.
- [ ] 4.10 Add unit, integration, and board interaction tests for workflow configuration, transitions, tags, and custom-field permissions and validation.

## 5. Participant Effort and Resource Capacity Planning

- [ ] 5.1 Add Prisma migrations for task participants, participant planned minutes, and per-date daily allocations.
- [ ] 5.2 Implement the responsible-member-is-participant invariant and task planned-minute sum from participant effort.
- [ ] 5.3 Implement deterministic automatic distribution of planned minutes across effective workdays.
- [ ] 5.4 Implement manual daily-allocation editing with sum validation and explicit planned-total change handling.
- [ ] 5.5 Implement cross-project daily capacity, remaining capacity, and overload queries from active-project allocations.
- [ ] 5.6 Implement manual overload confirmation, warning persistence, and affected-member calculation.
- [ ] 5.7 Build participant and planned-effort editing in task details with immediate capacity feedback.
- [ ] 5.8 Build the workspace resource timeline with member rows, project allocations, effective capacity, remaining capacity, and overload indicators.
- [ ] 5.9 Add unit and integration tests for distribution, leave and holiday handling, manual redistribution, total mismatches, and cross-project overload.
- [ ] 5.10 Verify the resource timeline with generated data for 50 members, 20 active projects, and 5,000 active tasks.

## 6. Gantt and Dependency Planning

- [ ] 6.1 Add Prisma migrations and commands for finish-to-start dependencies and schedule-lock state.
- [ ] 6.2 Implement dependency graph traversal and complete direct and indirect cycle-path reporting.
- [ ] 6.3 Implement plan-date and dependency-conflict queries shared by the task tree, Gantt, and scheduling snapshot.
- [ ] 6.4 Integrate SVAR React Gantt Community as a client-only interaction leaf with bounded host and theme height, virtualized rendering, and synchronization with task hierarchy, filters, expansion, and parent rollups.
- [ ] 6.5 Implement unlocked-task drag and resize with allocation redistribution choice, optimistic feedback, and failure rollback.
- [ ] 6.6 Implement dependency creation, removal, link rendering, and textual conflict explanations.
- [ ] 6.7 Implement task locking and require explicit unlock before manual or automated movement.
- [ ] 6.8 Add deadline, dependency, and overload indicators plus current-plan and suggested-plan modes with change counts, date differences, and task-level explanations; do not add same-row dual bars or depend on SVAR PRO, paid/private APIs, forks, monkey patches, or a Baselines imitation.
- [ ] 6.9 Add unit, integration, and interaction tests for date edits, cycle prevention, lock behavior, rollback, and task-tree synchronization.
- [ ] 6.10 Verify bounded windowed rendering, scrolling, hierarchy, dependency rendering, editing, mode switching, and hydration-error-free client mounting with a 1,000-task project fixture.

## 7. Explainable Scheduling

- [ ] 7.1 Implement a versioned immutable schedule-snapshot builder for selected projects and tasks.
- [ ] 7.2 Implement the pure dependency topological-sort stage and deterministic processing order.
- [ ] 7.3 Implement capacity-feasible participant allocation across effective workdays without automated overload.
- [ ] 7.4 Implement parallel participant scheduling and derive each task range from all participant allocations.
- [ ] 7.5 Implement deadline, priority, locked-task, predecessor, leave, and existing-allocation constraint handling.
- [ ] 7.6 Produce structured explanations for every moved task and every unable-to-schedule result.
- [ ] 7.7 Add persistence for schedule proposals, individual proposed changes, base versions, selections, and proposal state.
- [ ] 7.8 Build proposal generation status, current-plan and suggested-plan Gantt mode switching, date-difference and explanation details, individual-selection, and select-all interfaces without same-screen dual plan bars.
- [ ] 7.9 Implement stale-proposal detection from plan and affected-entity versions.
- [ ] 7.10 Implement permission and invariant revalidation followed by atomic application of the selected proposal changes.
- [ ] 7.11 Persist schedule versions with before-and-after differences and expose a version comparison view.
- [ ] 7.12 Add deterministic unit tests, transaction integration tests, and a typical-data performance test that completes proposal generation within three seconds.

## 8. Time Tracking and Reporting

- [ ] 8.1 Add Prisma migrations for time entries with member, leaf task, workspace date, positive integer minutes, note, and optimistic version.
- [ ] 8.2 Implement participant-only manual time entry creation and reject parent-task, non-participant, and invalid-minute submissions.
- [ ] 8.3 Implement member edit and delete permissions plus administrator corrections with before-and-after activity records.
- [ ] 8.4 Implement actual-minute aggregation by leaf task, parent task, project, member, and date range.
- [ ] 8.5 Build the personal daily and weekly manual time-entry interface without running timer controls.
- [ ] 8.6 Build project planned-versus-actual reports by task, member, and date range.
- [ ] 8.7 Build workspace cross-project member reports with access-scoped results.
- [ ] 8.8 Add unit and integration tests for time validation, permissions, audit, deletion, rollups, and variance calculations.

## 9. Activity, Notifications, Search, and Overview

- [ ] 9.1 Add Prisma migrations and a module interface for activity records that capture actor, time, entity, action, and relevant before-and-after values.
- [ ] 9.2 Connect critical membership, project, task, plan, workflow, custom-field, time-entry, and proposal changes to the activity module.
- [ ] 9.3 Add notification persistence and generation for assignment, material plan changes, overload, deadline risk, and proposal application.
- [ ] 9.4 Build the notification center with authorization rechecks and safe summary-only payloads.
- [ ] 9.5 Implement a shared task-filter contract for project, title, responsibility, participant, status, priority, tags, and supported custom-field values.
- [ ] 9.6 Apply consistent filter semantics to task tree, board, Gantt, and list queries, and add personal saved filters.
- [ ] 9.7 Build the personal work view with cross-project tasks, daily allocations, priority, status, and time-entry actions.
- [ ] 9.8 Build the workspace overview with project health, overdue work, unestimated work, and resource-risk links to source facts.
- [ ] 9.9 Add integration and end-to-end tests for audit coverage, notification authorization, cross-view filters, saved filters, personal work, and overview data.

## 10. Product Hardening and Release Verification

- [ ] 10.1 Add an end-to-end scenario covering workspace setup, workflow configuration, task hierarchy, participant effort, resource conflict, scheduling proposal, application, time entry, and variance reporting.
- [ ] 10.2 Add cross-module authorization tests proving that direct server requests cannot bypass hidden client controls.
- [ ] 10.3 Add concurrency tests for task versions, configuration changes, stale proposals, and atomic rollback on partial validation failure.
- [ ] 10.4 Add generated target-scale fixtures and enforce performance budgets for task tree, Gantt, resource timeline, reports, and scheduling; optimize PostgreSQL queries, batching, aggregation, and indexes before introducing any rebuildable read model or cache.
- [ ] 10.5 Audit keyboard operation, focus management, semantic labels, and non-color risk communication across core workbenches.
- [ ] 10.6 Add structured logging, safe unknown-error responses, and trace identifiers without sensitive payloads.
- [ ] 10.7 Document local setup, Supabase and Vercel environment variables, Prisma migrations, seed data, module interfaces, test commands, and troubleshooting.
- [ ] 10.8 Run the agreed release verification suite, verify the Vercel preview with Supabase Auth and pooled Prisma access, resolve failures, and validate the OpenSpec change before declaring the first release ready.
