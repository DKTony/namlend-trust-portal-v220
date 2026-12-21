# Portal Audit Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the remaining 20 discrepancies (D13–D32) and the two interaction enhancements (E05–E06) from the 17 December 2026 OG Portal audit, frontend only, each verified with fixture data at 375, 768, 1280 and 1440 px.

**Architecture:** Every fix lives in `src/` (components, hooks, pages, i18n). Each batch adds focused unit tests (Vitest + Testing Library, queries mocked by `getFunctionName`) and a Playwright run against a fixture build: the real app compiled with `convex/react` and `@convex-dev/auth/react` swapped for stubs (`.tmp/claude-fx/`, gitignored, deleted at the end). D01–D12 (already in the working tree from the Codex sessions) carry over unchanged.

**Tech Stack:** React 18, Vite, Tailwind, Radix/shadcn, Vitest, Playwright 1.59 (Chromium).

**Spec:** `~/.codex/visualizations/2026/12/17/01a2821c-4271-79e1-a2e5-0101adf944ff/OG-Portal-Audit.html` (findings D13–D32, E01–E06), plus the user's standing instructions in the Codex and Claude sessions.

## Global Constraints

- No changes under `convex/`, `supabase/`, `src/services/`, `.claude/`, `agent-harness/`; no change to fee, allocation, APR, payoff or validation arithmetic (`src/utils/paymentValidation.ts`, `src/lib/loanProgress.ts`, `src/hooks/useLoanForm.ts`, `convex/lib/*`).
- Amounts render through `formatNAD` (`N$`), never `formatCurrency` (renders `R`). `formatNAD` itself is not changed (regulatory tests pin it).
- APR ceiling copy stays at 32%.
- Unsupported claims are removed, not reworded into new promises (user's D10–D12 choice). Where a real destination is missing, show lender contact guidance (`PolicyContact`, `LenderVerification`).
- `.env.local` and `.claude/launch.json` stay byte-identical (sha1 `6b30e1f…`, `51985ac…`). Never run `npx convex dev|deploy`.
- No commits or pushes without the user's go-ahead. Work stays on `feat/portal-visual-audit` (stacked on PR #68).
- Verification per batch: fixture run at 375/768/1280/1440 with no horizontal page overflow and no page errors, plus `npm run typecheck`, focused unit tests and changed-file lint. Full suite, build and ontology at the end.

## Review Focus

1. **A quote, total or status that changes after it was shown.** The borrower should never see a smaller total, a stale fee or an earlier status after a newer one (D13, D23, D24). Pinned in `PaymentBreakdown.test.tsx` and the D23 loading tests.
2. **Very long names, purposes and seven-digit amounts at 375 px.** All digits stay visible and nothing overflows the page (D14, D21). Pinned by the `long` fixture run at every width.
3. **Keyboard-only users.** Every new control is reachable, named, and focus lands on a visible heading after a step or route change (D16, D17, D19, D27). Pinned by Tab-order assertions in the fixture run.
4. **Reduced motion.** No decorative motion runs when the OS asks for reduced motion (D30). Pinned by a reduced-motion context with `document.getAnimations()` sampled.
5. **Tenant branding.** Every changed surface keeps ≥4.5:1 text contrast under both OG and the alternate fixture tenant (D15, D29). Pinned by measured contrast in the fixture run.

---

## Decisions taken without asking (defaults matching earlier choices)

| ID  | Default                                                                                                                                                                    | Why                                                        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| D18 | Remove the unused landing income select; Continue/Apply go to `/auth` with a return to `/loan-application` (no figures in the URL); calculator term uses explicit choices. | Audit recommendation; the select's value is never read.    |
| D20 | Replace "256-bit SSL", "Bank-Grade Security" and "every payment is encrypted" with what happens next.                                                                      | Same rule as D11/D12, which the user accepted.             |
| D21 | Fix clipping, wrapping and tabular figures; keep `formatNAD` output unchanged.                                                                                             | Changing the formatter would ripple into regulatory tests. |
| D22 | Fix the ratio formatting, show "Unavailable" for hard-coded/unsupported metrics, `formatNAD` for overdue money. Definitions stay for the finance owner.                    | No backend changes.                                        |
| D26 | Hide the inert Edit Budgets; drop named-bank CSV claims; label the period.                                                                                                 | No backend importer change.                                |
| D28 | Replace "Forgot password?" with lender contact guidance until a reset provider exists.                                                                                     | Same as D10 choice.                                        |

E01–E04 (landing hero, dashboard statement, milestone records, mobile auth identity) are redesigns and wait for the user's sign-off; they are **not** in this execution.

---

### Task 1 (Batch 5): D13 payment breakdown, D14 agreement reading order, D15 contrast

**Files:**

- Create: `src/components/payments/PaymentBreakdown.tsx`, `src/components/payments/PaymentBreakdown.test.tsx`
- Modify: `src/pages/Payment.tsx`, `src/components/modals/PaymentModal.tsx`
- Modify: `src/pages/LoanAgreement.tsx`, `src/components/agreement/AgreementDocument.tsx`, `src/pages/LoanAgreement.test.tsx`
- Modify (contrast, after measuring): `src/components/sections/HeroSection.tsx`, `src/components/ui/ThemedBadge.tsx`, `src/components/ui/ThemedInput.tsx`, `src/pages/LoanDetails.tsx`, `src/components/Layout/SidebarAccount.tsx`, `src/pages/Dashboard.tsx`

**Interfaces:**

- Produces: `PaymentBreakdown({ amount: number; fee: number | undefined; className?: string })`, used by both payment surfaces. Fee `undefined` → "Calculating fee…" and total "Pending"; once defined, one polite live announcement "Total to pay N$ X, including a processing fee of N$ Y."

- [x] Test `PaymentBreakdown`: pending shows no numeric total; resolved shows amount, fee, total; the live region text appears once per quote.
- [x] Replace both inline breakdowns; keep `data-testid` `payment-fee` / `payment-total`.
- [x] Agreement: "Review costs and schedule" jumps to section C; schedule rows stack below `sm` (date + total due first, capital and interest beneath), table unchanged from `sm`; Accept moves below the document; field errors linked via `aria-describedby`, first invalid field focused.
- [x] Measure the audit's pairs in the fixture build; fix any below 4.5:1 (text) / 3:1 (input borders, focus rings) for OG and the alternate tenant; re-measure.
- [x] Fixture run at four widths (fee pending→resolved, long schedule, accept with field errors, contrast table).

### Task 2 (Batch 6): D16 labelled fields, D17 step focus and progress values, D18 landing first interaction

**Files:** `src/pages/Auth.tsx`, `src/pages/LoanApplication/steps/{LoanDetailsStep,FinancialInfoStep}.tsx`, `src/pages/LoanApplication/index.tsx`, `src/pages/LoanApplication/components/LoanApplicationHeader.tsx`, `src/components/ui/progress.tsx`, `src/components/sections/HeroSection.tsx`, `src/components/finance/LoanCalculator.tsx`, `src/components/ui/slider.tsx`; tests beside each.

- [x] Auth inputs get `<Label htmlFor>`; busy buttons keep text; mismatch errors render inline with `aria-describedby` and focus the first invalid field.
- [x] Wizard `SelectTrigger`s get ids/labels; on step change focus moves to the step heading (`tabIndex=-1`); one polite "Step N of 3" announcement.
- [x] `Progress` forwards `value` (clamped 0–100) to Radix Root so `aria-valuenow` is set; every bar gets a name.
- [x] Landing: remove income select; Continue/Apply → `/auth?next=/loan-application` (allow-listed path only, no amounts); calculator thumbs named, term as explicit choices.

### Task 3 (Batch 7): D19 payment dialog close/focus, D20 security claims, D21 full amounts

**Files:** `src/components/modals/PaymentModal.tsx`, `src/components/ui/dialog.tsx` (only if needed), `src/pages/Dashboard.tsx`, `src/pages/Auth.tsx`, `src/pages/Payment.tsx`, `src/i18n/locales/en/payment.json`, `src/components/shared/StatCard.tsx`, `src/pages/BudgetTracker.tsx`, `src/components/finance/LoanCalculator.tsx`.

- [x] Payment dialog close target is hit-testable at 375 px; focus returns to the opener on close; no toast stacked over the in-dialog receipt.
- [x] Remove the fixed security strings.
- [x] Amounts never truncate (`StatCard`, pending chip, budget rows); `tabular-nums`; budget actions wrap inside 375 px.

### Task 4 (Batch 8): D22 staff metrics, D23 loading vs empty, D24 status meaning

**Files:** `src/pages/AdminDashboard/components/Analytics/PortfolioAnalytics.tsx`, `src/pages/AdminDashboard/hooks/{useLoanPortfolioMetrics,useFinancialMetrics}.ts`, `src/pages/AdminDashboard/components/Overview/FinancialSummaryCards.tsx`, `src/pages/Dashboard.tsx`, `src/pages/BudgetTracker.tsx`, `src/components/ui/ThemedBadge.tsx`, `src/components/ClientProfileDashboard.tsx`, new `src/lib/statusPresentation.ts` (+test).

- [x] Ratio displayed once as a percentage; unsupported metrics read "Unavailable"; overdue money via `formatNAD`.
- [x] Each region shows a skeleton with `aria-busy` while its own query is `undefined`; empty copy only after it resolves.
- [x] One status map (label, tone, icon) for payments/loans; `ThemedBadge` honours `variant`; neutral score icon; one completion percentage.

### Task 5 (Batch 9): D25 activity chart, D26 budget truth, D27 upload focus

**Files:** `src/pages/Dashboard.tsx`, `src/pages/BudgetTracker.tsx`, `src/i18n/locales/en/budget.json`, `src/pages/KYC.tsx`.

- [x] Chart titled by what it shows (completed payments), six buckets for six months, pending excluded or marked, values reachable without hover (visually hidden table).
- [x] Budget: period label, hide Edit Budgets, remove named-bank claim, visible focus on the drop zone.
- [x] KYC: one named focus stop per document ("Replace bank statement"), file input hidden from the Tab order, sticky actions do not cover focused rows.

### Task 6 (Batch 10): D28 dead-end routes, D29 tenant theme at payment, D30 reduced motion

**Files:** `src/pages/Auth.tsx`, `src/components/ips/IPSPaymentModal.tsx`, `src/components/BankingSection.tsx`, `src/context/BrandingContext.tsx`, `src/components/ui/{ThemedButton,ThemedCard}.tsx`, `src/components/payments/PaymentMethodPicker.tsx`, `src/components/ui/HeroCard.tsx`, `src/components/shared/NotificationCenter.tsx`, `src/components/sections/HeroSection.tsx`, `src/index.css`.

- [x] Forgot password → lender contact guidance; "different address" in IPS points to Banking registration; Banking Refresh only where it acts.
- [x] Tenant colours reach primary buttons/cards/selected method at payment; only the selected method shows a selected state.
- [x] `motion-safe:` on decorative animation; mock card removed or static + `aria-hidden`; instant scroll under reduced motion; static unread dot.

### Task 7 (Batch 11): D31 staff controls, D32 action feedback, E05 static cards, E06 consistent feedback

**Files:** `PortfolioAnalytics.tsx`, `AdminLayout.tsx`, `PlatformOverview.tsx`, `RevenueChart.tsx`, `PaymentInstructionReceipt.tsx`, `NotificationCenter.tsx`, `ErrorBoundary.tsx`, `ui/toast.tsx`, `ui/ThemedCard.tsx`, `ui/card.tsx`, `NotFound.tsx`, `App.tsx`.

- [x] Period selector removed or wired to the label only; empty refresh removed; enforcement state from the resolved flag; no internal phase notes.
- [x] Copy failure message (polite); "View Full History" goes to the history tab or is removed; toast close named; error boundary claims only what it did.
- [x] Static cards: no hover lift/cursor; 404 plain recovery; route-level loading uses a named status.

### Task 8: Gates

- [x] `npm run typecheck`, `npm run test:unit`, `npm run lint` (changed files), `npm run build`.
- [x] `npm run ontology:extract` → `ontology:check` → `ontology:test` (known pre-existing reds: SEC-GH-SECRET-1 date on this base, T6 E1 freshness).
- [x] Confirm `git diff --stat -- convex supabase src/services .claude agent-harness` is empty; sha1 of `.env.local` / `.claude/launch.json` unchanged; delete `.tmp/claude-fx`.
