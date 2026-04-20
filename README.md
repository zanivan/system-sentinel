# System Sentinel — Automated Design System Auditing

An AI-powered compliance auditor that reviews code for **design token drift**: hardcoded CSS values (hex colors, `px` spacing, rogue font stacks) that should have been references to the design system's tokens.

Built on [Output.ai](https://output.ai) — durable workflows, versioned prompts, traced LLM calls, and LLM-judge evaluations in one codebase.

---

## What is System Sentinel?

### The problem: token drift

Every mature design system eventually suffers the same decay. A designer ships `tokens.json` with `color.brand.primary = #0B5FFF`. A week later, a rushed PR lands with `color: #0B5FFE`. Storybook still passes. Lint still passes. Nothing visually changed. But the **covenant between design and code has quietly broken**, and over a few sprints you end up with forty shades of "primary blue" in production, a light/dark mode rollout that takes a quarter instead of a week, and a design team that no longer trusts the system they built.

Token drift is death by a thousand cuts. It's not a single bug — it's the accumulated cost of every review where a reviewer didn't notice `padding: 17px` should have been `spacing.md` (16px), or that the "error red" in the new modal doesn't match the "error red" in the toast.

### The solution: a strict auditor in the PR loop

System Sentinel is a workflow you point at a git diff or a file. It:

1. **Reads** the code and your `tokens.json`.
2. **Audits** every CSS value against the tokens using a strict prompt — zero tolerance for raw hex, named colors, or off-scale `px` on spacing properties.
3. **Maps** each violation to the closest token, or marks it a warning if nothing close exists.
4. **Reports** a structured JSON verdict you can fail CI on.

A second LLM-as-judge evaluator (`compliance_test`) verifies the auditor itself — given a fixture with known bad values, does it catch all of them? This keeps the prompt honest as models evolve.

---

## Project structure

```
system-sentinel/
├── tokens.json                               # Design token source of truth
└── src/workflows/audit_pr/
    ├── workflow.ts                           # Orchestration: loadCode → analyzeCode → reportViolation
    ├── steps.ts                              # Durable steps (I/O + the LLM audit call)
    ├── evaluators.ts                         # compliance_test — LLM judge for the auditor
    ├── types.ts                              # Zod schemas: AuditInput, Violation, AuditReport
    ├── utils.ts                              # readTokens(), parseUnifiedDiff()
    ├── prompts/
    │   ├── audit_compliance@v1.prompt        # Strict color/spacing/radius/type auditor
    │   └── judge_compliance@v1.prompt        # Judge that scores the auditor against a fixture
    ├── scenarios/
    │   └── bad_component.json                # Input payload for `output workflow run`
    └── __fixtures__/
        └── bad_component.css                 # Seeded violations for demos and evals
```

Durability, retries, and trace capture are inherited from Output.ai's Temporal-backed runtime. `audit_pr` is configured with `maximumAttempts: 3` on each activity.

---

## Getting started

### Prerequisites

- Node.js ≥ 24.3
- Docker + Docker Compose (Temporal, Postgres, Redis)
- An Anthropic API key

### 1. Install and configure

```bash
npm install
npx output credentials init
npx output credentials edit   # add anthropic.api_key
```

### 2. Boot the Output.ai dev stack

```bash
npm run output:dev
```

This starts Temporal (UI at http://localhost:8080), Postgres, Redis, the Output.ai API server, and the worker that executes `audit_pr`.

### 3. Run the audit

In a second terminal, run the workflow against the seeded fixture:

```bash
npx output workflow run audit_pr bad_component
```

`bad_component` resolves to [src/workflows/audit_pr/scenarios/bad_component.json](src/workflows/audit_pr/scenarios/bad_component.json), which points at the fixture CSS file. To audit your own code, either add a new scenario JSON (`{ "filePath": "path/to/file.css" }` or `{ "diff": "...unified diff..." }`) or invoke the workflow programmatically with an `AuditInput` payload.

### 4. View the trace

Every LLM call, token count, latency, and prompt/response pair is captured automatically. Open the Temporal UI to inspect the workflow history:

```bash
open http://localhost:8080
```

---

## Sample output

### Input: `bad_component.css`

```css
.card {
  background-color: #ffffff;
  color: #0F172A;
  padding: 17px;
  margin-bottom: 24px;
  border: 1px solid #cccccc;
  border-radius: 10px;
  font-family: Arial, sans-serif;
  gap: 8px;
}

.card--error {
  background-color: rgba(220, 38, 38, 0.1);
  color: red;
  border-color: var(--color-semantic-error);   /* ← already tokenized, not flagged */
}

.card__title {
  font-size: 18px;
  margin: 0 0 12px 0;
}

.card__footer {
  padding: 32px;
  background: transparent;                     /* ← allowed, not flagged */
}
```

### Sentinel Report (abridged)

```json
{
  "filesAnalyzed": ["src/workflows/audit_pr/__fixtures__/bad_component.css"],
  "summary": "7 errors, 2 warnings across 1 file; main issues: hardcoded hex colors and off-scale spacing.",
  "violations": [
    {
      "file": "src/workflows/audit_pr/__fixtures__/bad_component.css",
      "line": 2,
      "snippet": "#ffffff",
      "category": "color",
      "suggestedToken": "color.neutral.100",
      "severity": "error",
      "reasoning": "Hex white is closest to neutral.100 (#F8FAFC); replace with the token."
    },
    {
      "file": "src/workflows/audit_pr/__fixtures__/bad_component.css",
      "line": 3,
      "snippet": "#0F172A",
      "category": "color",
      "suggestedToken": "color.neutral.900",
      "severity": "error",
      "reasoning": "Exact match for color.neutral.900."
    },
    {
      "file": "src/workflows/audit_pr/__fixtures__/bad_component.css",
      "line": 4,
      "snippet": "17px",
      "category": "spacing",
      "suggestedToken": "spacing.md",
      "severity": "warning",
      "reasoning": "17px is 1px off the 16px scale step (spacing.md); likely a typo."
    },
    {
      "file": "src/workflows/audit_pr/__fixtures__/bad_component.css",
      "line": 5,
      "snippet": "24px",
      "category": "spacing",
      "suggestedToken": "spacing.lg",
      "severity": "error",
      "reasoning": "Exact match for spacing.lg."
    },
    {
      "file": "src/workflows/audit_pr/__fixtures__/bad_component.css",
      "line": 6,
      "snippet": "#cccccc",
      "category": "color",
      "suggestedToken": "color.neutral.300",
      "severity": "warning",
      "reasoning": "No exact match; neutral.300 (#CBD5E1) is closest but >10 per channel off."
    },
    {
      "file": "src/workflows/audit_pr/__fixtures__/bad_component.css",
      "line": 7,
      "snippet": "10px",
      "category": "radius",
      "suggestedToken": "radius.md",
      "severity": "warning",
      "reasoning": "10px is between radius.md (8px) and radius.lg (16px); snap to radius.md."
    },
    {
      "file": "src/workflows/audit_pr/__fixtures__/bad_component.css",
      "line": 8,
      "snippet": "Arial, sans-serif",
      "category": "typography",
      "suggestedToken": null,
      "severity": "error",
      "reasoning": "No typography token matches Arial; likely should use typography.font.body (Inter)."
    },
    {
      "file": "src/workflows/audit_pr/__fixtures__/bad_component.css",
      "line": 13,
      "snippet": "rgba(220, 38, 38, 0.1)",
      "category": "color",
      "suggestedToken": null,
      "severity": "error",
      "reasoning": "Tinted semantic.error; no alpha token exists — add one or use a CSS `color-mix()` over the token."
    },
    {
      "file": "src/workflows/audit_pr/__fixtures__/bad_component.css",
      "line": 14,
      "snippet": "red",
      "category": "color",
      "suggestedToken": "color.semantic.error",
      "severity": "error",
      "reasoning": "Named color `red` should map to semantic.error (#DC2626)."
    }
  ]
}
```

Note the two items Sentinel correctly **did not** flag: `var(--color-semantic-error)` (already tokenized) and `background: transparent` (explicitly allowed by the audit rules). False positives erode trust faster than false negatives — the prompt is tuned to respect that.

---

## The LLM judge

`compliance_test` is a second-order check: given the auditor's report and a list of *expected* violations, an independent LLM judges whether every expected snippet was caught (matching by snippet + category, whitespace-tolerant). It returns `{ passes, confidence, missed, reasoning }`, wrapped in an `EvaluationBooleanResult`.

Use it to:
- Smoke-test prompt edits before shipping them.
- Guard against silent regressions when model versions change.
- Seed CI with a growing corpus of known-bad components.

---

## Import rules (Output.ai / Temporal isolation)

Workflows can compose steps and evaluators. Steps and evaluators are **Temporal activities** and run in isolated contexts, so they cannot import from one another — only from local `utils.ts` / `types.ts` and shared helpers. This repo respects that: the LLM audit call lives in `steps.ts` (it's I/O), and the compliance judge lives in `evaluators.ts` (it's a verdict). Both reach the workflow independently.

---

## Stopping the stack

```bash
# Ctrl+C in the terminal running `npm run output:dev`
```
