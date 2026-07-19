# SVAR Community Gantt Prototype

> PROTOTYPE — disposable technical evidence for OpenSpec change
> `build-resource-planning-platform`, task `1.3`. Do not promote this code to
> production.

## Question

Can `@svar-ui/react-gantt` Community 2.7.1 support a 1,000-task Next.js Client
Component with multi-level hierarchy, dynamic columns, finish-to-start links,
task-level schedule locking, drag/resize, and current/suggested plan switching
without PRO or private APIs?

## Scope

- Deterministically generated 1,000-task fixture: 10 phases, 90 workstreams,
  and 900 leaf tasks.
- 810 finish-to-start links.
- Locked leaf tasks intercepted through the public `IApi.intercept` API.
- Dynamic “开发分支” column through the public `columns` prop.
- Current/suggested mode switching by supplying two immutable public task
  datasets.
- The Gantt interaction leaf is loaded with Next.js `dynamic(..., { ssr:
  false })` because direct server prerendering causes the library's generated
  grid background to differ during hydration.
- No Prisma, Supabase, authentication, persistence, server mutation, or real
  business module.
- No attempt to reproduce PRO baselines, resource planning, calendar, rollup,
  or auto-scheduling features.

## Run

From the repository root:

```bash
rtk pnpm --dir prototypes/svar-gantt prototype
```

Then open `http://localhost:3000`.

## License evidence

The installed package declares `MIT` in `package.json` and includes the full MIT
license text in `license.txt`. The prototype imports only its documented public
package entry point and CSS export; it contains no license key, domain
registration, trial activation, private package, fork, patch, or monkey patch.

## Verdict

SVAR React Gantt Community 2.7.1 passes the technical gate for the V1 Gantt
workbench, with two integration constraints and one product trade-off:

- A bounded host height is mandatory. With a 718px viewport, 1,000 expanded
  tasks produce about 22 rendered rows and 21 task bars; after scrolling to
  12,000px, the DOM remains bounded and shows the corresponding later task
  window.
- In Next.js 16, the Gantt leaf must be client-only through
  `dynamic(..., { ssr: false })`. Direct prerendering caused a hydration mismatch
  in the library-generated grid background; client-only mounting removed all
  browser warnings and errors.
- Community supports hierarchy, 810 dependency relationships, dynamic columns,
  public-API task locking, unlocked drag, unlocked resize, and fast
  current/suggested dataset switching. The measured development-mode React
  commits were 17.2ms for removing the dynamic branch column and 26.8ms for
  switching 1,000 tasks to the suggested dataset.
- Simultaneous current/proposed bars are not accepted as a Community capability:
  SVAR lists baselines as PRO, and this prototype intentionally did not recreate
  that paid feature. V1 must either use current/suggested mode switching or
  choose a different MIT library after a new decision.

The prototype passed `pnpm lint` and a Next.js production build. The browser
verified hierarchy collapse, dependency rendering, deep vertical scrolling,
locked-task rejection, unlocked drag, unlocked resize, dynamic columns, and
schedule-mode switching without console errors.

Delete or absorb this directory before production implementation; its findings,
not its code, are the durable output.
