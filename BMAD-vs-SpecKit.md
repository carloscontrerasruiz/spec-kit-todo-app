# BMAD vs. Spec-kit — Comparison for this project

A short, opinionated comparison of two spec-driven, AI-assisted development
methodologies evaluated in the context of this repository (a small full-stack
Todo MVP built with Spec-kit). The goal is not to pick a winner but to make the
trade-offs explicit so the right tool is reached for next time.

> **TL;DR** — The right choice depends heavily on **project size and ceremony
> tolerance**. BMAD is more complete and more powerful: it scales up to
> multi-team, multi-feature products and treats software like an agile team
> would. Spec-kit is more immediate: it gets you from idea to running code with
> far less overhead.

## At a glance

| Dimension                 | BMAD                                                                 | Spec-kit                                                               |
|---------------------------|----------------------------------------------------------------------|------------------------------------------------------------------------|
| Mental model              | A simulated agile team (multi-agent)                                 | A linear spec → plan → tasks → implement pipeline                      |
| Core artifacts            | `PRD`, `Architecture`, `Epics`, `Stories`, `QA` reports              | `spec.md`, `plan.md`, `tasks.md`, `contracts/`, `quickstart.md`        |
| Agents / roles            | Analyst, PM, Architect, SM, Dev, QA (explicit handoffs)              | A single orchestrator working through slash-commands / skills          |
| Ceremony level            | High — structured hand-offs between roles                            | Low — one conversation thread, one feature branch                      |
| Ramp-up cost              | Several hours: learn roles, templates, elicitation flows             | Minutes: `specify` → `plan` → `tasks` → `implement`                    |
| Scope sweet spot          | Medium-to-large products, multi-feature roadmaps, teams              | Small-to-medium features, solo devs, MVPs, greenfield slices           |
| Change management         | First-class (brownfield flows, document sharding, story revisions)   | Lightweight (new feature branch + spec folder per feature)             |
| Quality gates             | Explicit QA agent + risk / test design / trace matrices              | Constitution gate + optional `/speckit.analyze` + `checklists/`        |

## What each is, in one paragraph

- **BMAD** (*Breakthrough Method for Agile AI-Driven Development*) — a
  framework that models a whole product team. You don't just ask an AI to
  "build a thing"; you walk through Analyst → PM → Architect → Scrum Master →
  Dev → QA, with each role producing a formal artifact the next role consumes.
  It shines when requirements are fuzzy, when multiple features need to be
  coordinated, or when domain/risk analysis matters as much as code.

- **Spec-kit** (GitHub's spec-driven toolkit, used here) — a much lighter
  pipeline built around a few canonical documents per feature (`spec`, `plan`,
  `tasks`) and a constitution. One agent drives the flow end-to-end through
  slash-commands (`/speckit.specify`, `/speckit.plan`, `/speckit.tasks`,
  `/speckit.implement`). It optimises for *time-to-running-code* while still
  forcing the discipline of writing the spec first.

## Strengths & weaknesses

### BMAD

**Strengths**
- **Role separation forces rigor.** Splitting PM / Architect / Dev prevents the
  classic "the AI just started coding" failure mode.
- **Scales to real products.** Epics + stories + sharded docs make it viable
  for multi-month, multi-feature work where Spec-kit would drown in markdown.
- **Strong brownfield story.** Explicit flows for adding features to existing
  codebases, refactors, and legacy integrations.
- **Quality is not optional.** Risk profiles, test design, traceability, and
  gate decisions are core artifacts — not a nice-to-have.
- **Domain adaptability.** The expansion-pack model (game dev, infra, creative
  writing) makes the same engine reusable outside pure SaaS.

**Weaknesses**
- **Ceremony tax.** For a two-day feature, running Analyst → PM → Architect →
  SM → Dev feels like theatre. The overhead eats the benefit.
- **Steep learning curve.** You're learning a methodology, a CLI, *and* a set
  of agent contracts before you ship a line of code.
- **Context fragmentation.** Multiple agents/files mean you must keep the
  shared model in your head; a missed hand-off produces silently wrong output.
- **Opinionated templates.** Deviating from the template structure is
  possible but friction-heavy.

### Spec-kit

**Strengths**
- **Immediacy.** From "I want a todo app" to a green test suite in a single
  focused session. This repo is the proof.
- **Flat learning curve.** Four commands, a handful of templates, one
  constitution file. A new contributor can be productive the same day.
- **Git-native by design.** One feature = one branch = one `specs/NNN-*/`
  folder. Review, diffing, and rollback are trivial.
- **Contract-first works.** `contracts/openapi.yaml` in this repo drove both
  backend routes and frontend API client — exactly what spec-driven is supposed
  to deliver.
- **Minimal cognitive load mid-session.** One agent, one plan, one task list
  to reason about.

**Weaknesses**
- **Thin at scale.** There is no native notion of epics, cross-feature
  dependencies, or long-lived roadmaps; you'd end up hand-rolling them.
- **Quality process is lighter.** The constitution + `/speckit.analyze` +
  checklists are good, but not a replacement for a dedicated QA role on
  high-risk domains (payments, medical, safety-critical).
- **Weaker brownfield support.** Spec-kit assumes you're adding a *new*
  feature behind a clean spec; heavy refactors and legacy archaeology are
  awkward to model.
- **Single-agent bottleneck.** When the feature requires genuinely different
  skill sets (product research + deep arch + security review), one agent
  context tends to shallow-out on each.

## Recommended use cases

Use **Spec-kit** when…
- You're building an **MVP, spike, or single feature** in days, not months.
- The **problem space is well-understood** (CRUD apps, internal tools, glue
  code, demo projects). *This Todo app is the textbook case.*
- You are a **solo dev or small pair** and value iteration speed over
  role ceremony.
- You want **contract-first** work (REST, GraphQL) without adopting a whole
  framework.
- You need to **teach** spec-driven development to someone new — the shorter
  ramp makes it a better first exposure.

Use **BMAD** when…
- You're starting a **net-new product** that will live for months and grow
  across multiple feature areas.
- **Requirements are fuzzy** and need a PM/Analyst pass before any code is
  written.
- **Architecture decisions are load-bearing** (choice of DB, event bus, auth
  model) and deserve a dedicated Architect artifact.
- You're in a **team context** where hand-offs, reviewable artifacts, and
  traceability matter more than raw speed.
- The project is **brownfield** — adding a significant feature to a legacy
  codebase, or running a serious refactor.
- The domain has **real risk** (regulated industries, safety, money) and you
  want the QA agent's risk + trace matrices as first-class outputs.

## Rule of thumb

> **Reach for Spec-kit first.** If you find yourself creating a second or
> third `specs/NNN-*/` folder for genuinely *related* work, hand-rolling epic
> tracking, or wishing you had a formal PM / Architect / QA artifact,
> that's the signal to graduate to BMAD.

In short: **Spec-kit is a sharp scalpel; BMAD is a full operating theatre.**
Use the scalpel until the case actually needs the theatre.
