# Home Workflows Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A small 3D workflow under each of the six home page chapters, with still pictures where 3D can't run.

**Architecture:** Pure timing and visibility rules live in `workflow-beats.ts`. `workflow-scenes.ts` builds the six scenes and `workflow-engine.ts` draws the one in view on its own canvas. Each chapter has an empty slot under its text (`data-workflow`); `HomeStory` lays the canvas over the slot in view. The big phone's engine stays the only judge of speed: before giving up it asks `HomeStory` to turn the workflows off.

**Tech Stack:** Next.js 15, React 19, TypeScript, Tailwind 3, three 0.188, node:test, Playwright (`e2e/run.sh home`).

**Spec:** `docs/superpowers/specs/2026-12-24-home-workflows-design.md`

## Global Constraints

- Pure modules have no imports, so node can unit-test them.
- Workflows never overlap a text card or cause sideways scroll, at 390, 768, 1024 and 1440 px wide.
- `aria-hidden`, `pointer-events-none`; sample names and `OWNER` come from what `screens.ts` already shows.
- Leave the "Velox Gravity CLI & Session Proxy" box, `velox-gravity/` and `prompts/` alone.

## Review Focus

1. A device that ran the big phone smoothly must not lose it because of the workflows: they go first (Task 1 unit test, Task 3 e2e).
2. Fast scrolling past several chapters: only one workflow shows at a time, and each starts at its first step (Task 1 unit tests).
3. Small and landscape phones: the last workflow must not run into the next section (Task 3 e2e at 375×560).
4. Leaving and returning to the page many times must free both 3D contexts (the existing 17-visits step).
5. Turning reduce motion on while the page is open swaps to still pictures (Task 3 e2e).

---

### Task 1: Timing and visibility rules

**Files:** Create `src/lib/home3d/workflow-beats.ts`; modify `src/lib/home3d/quality.ts`; test `tests/unit/workflow-beats.test.mjs`, `tests/unit/quality.test.mjs`.

**Produces:**
- `WORKFLOWS = ['contact','catalog','leads','pay','workspace','search'] as const`, `type WorkflowId`, `LOOP_SECONDS = 5`
- `workflowInView(slots: readonly { top: number; height: number }[], viewport: number, wide: boolean): { index: number; opacity: number }` (index -1 when none)
- `nextClock(clock: number, opacity: number, dt: number): number`
- `contactBeats(t)` → `{ tap, wave, fly, saved }`; `catalogBeats(t)` → `{ tiles: number[], count }`; `leadsBeats(t)` → `{ sent, lead, file, arrived }`; `payBeats(t)` → `{ card, wave, paid, receipt }`; `searchBeats(t)` → `{ lens, found }` (lens 0…1 along the row); `t` runs 0…1 over a loop
- `rested(state: QualityState): QualityState` in `quality.ts`: same sharpness, a fresh warm-up and window, `fallback: false`

- [ ] Write the unit tests, see them fail, implement, see them pass (`npm run test:unit`), commit.

### Task 2: The scenes and their engine

**Files:** Create `src/lib/home3d/workflow-faces.ts` (drawn faces), `src/lib/home3d/workflow-scenes.ts`, `src/lib/home3d/workflow-engine.ts`; modify `src/lib/home3d/engine.ts`.

**Produces:**
- `createWorkflowEngine(canvas, { coarse, onFail }): WorkflowEngine` with `show(index: number, opacity: number)`, `resize(width, height)`, `setActive(active)`, `dispose()`. It sets `data-chapter` and `data-drawn` on the canvas.
- `EngineOptions.shedLoad?(): boolean` on the big phone's engine, asked once it would give up as too slow; `true` means something was turned off, so it starts judging afresh.

- [ ] Port the previewed scenes onto Task 1's beats; each scene is built when first needed; `npx tsc --noEmit` is clean. Checked in the browser by Task 3. Commit with Task 3's page.

### Task 3: The page

**Files:** Modify `src/app/page.tsx`, `src/components/home/HomeStory.tsx`; create `public/home/workflow-<id>.webp` ×6 and `e2e/workflow-stills.mjs` (makes them); test `e2e/home.mjs`.

- [ ] Write these e2e steps and see them fail: (a) on a phone and a computer each chapter's workflow fills its slot, clear of the text, and moves; (b) reduce motion shows six still pictures, also when turned on while the page is open; (c) a slow device swaps the workflows for pictures and keeps the big phone, and only then gives that up; (d) on a 375×560 phone the last workflow stays out of the next section.
- [ ] Slots, canvas and stills; see the steps pass, commit.

## Final checks

`npm run test:unit`, `npx tsc --noEmit`, and the home, shared, customer and dedicated suites. Then a pull request, a preview, and the owner's word before merging and deploying.
