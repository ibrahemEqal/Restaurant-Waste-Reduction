# CLAUDE.md — Shared rules for every Claude working on WASTE

This repo is built by **two developers, each pairing with their own Claude**:

| Lane | Owner | Folder | Claude's scope |
|---|---|---|---|
| Frontend (FE) | Yousef | `frontend/`, `iot/` | React web app + PWA; ESP32 scale firmware (bonus) |
| Backend (BE) | Teammate | `backend/` | FastAPI + PostgreSQL + ML + AI |

Hard deadline: **Friday 11 December 2026**. Code freeze: **Thursday 10 December, 23:00**.

Before doing anything, read in this order:
1. `docs/PLAN.md` — which phase we are in and what your lane does now.
2. `docs/API_CONTRACT.md` — the single source of truth between FE and BE.
3. `docs/STATUS.md` — what the other lane finished, changed, or asked for.
4. Your lane's guide: `frontend/CLAUDE.md` or `backend/CLAUDE.md`.

Other references: `docs/PRD.md` (what and why), `docs/DATA_MODEL.md` (tables, formulas, seed stories), `docs/MENU.md` (menu, ingredients, recipes), `docs/ARCHITECTURE.md`, `docs/DESIGN_SYSTEM.md`, `docs/DEMO_SCRIPT.md`.

---

## Rule 1 — Stay in your lane
- Edit only files inside your lane's folders (FE: `frontend/`, `iot/` · BE: `backend/`).
- Never edit, format, rename, or "fix" files in the other lane's folder, even if you see a bug. Write it in `docs/STATUS.md` under **Issues for the other lane** instead.
- Shared files (`docs/*`, `data/*`, root `CLAUDE.md`, `README.md`, `.gitignore`) change only through the contract-change process below, or when updating your own section of `docs/STATUS.md`. Recipe/cost tweaks in `data/seed/build.py` are fine by either lane in a PR the other approves.

## Rule 2 — The contract is law
- `docs/API_CONTRACT.md` defines every endpoint, field name, type, enum, and error shape. Implement and consume it **exactly**: same casing (`snake_case` JSON), same enums, same nullability.
- **Additive changes** (a new optional response field, a new endpoint) may be made by BE without waiting: update the contract, add a line to the contract's **Changelog**, and note it in `docs/STATUS.md`.
- **Breaking changes** (rename/remove a field, change a type or enum value, change a URL, make something required) are forbidden without the other developer's explicit OK. Propose it in `docs/STATUS.md` → **Contract proposals**, and the human tells the other human.
- FE needs something the contract lacks → add it to **Requests for BE** in `docs/STATUS.md`; meanwhile FE mocks it in `frontend/src/mocks/` and keeps working.
- Contract version lives at the top of `API_CONTRACT.md`. Bump the minor version on every change.

## Rule 3 — Nobody waits for anybody
- FE runs fully on **MSW mocks** (`VITE_API_MODE=mock`) built from the contract examples. FE never blocks on BE.
- BE verifies its work with **pytest + Swagger UI** (`/docs`) and seeded data. BE never blocks on FE.
- If you're blocked, you're doing it wrong: mock it, stub it, note it in STATUS, move to the next task.

## Rule 4 — Keep STATUS.md current (this is how the two Claudes talk)
At the end of every task group (and before the human stops for the day), update **your lane's section only** in `docs/STATUS.md`:
- `Done` — what is finished and merged (with endpoint/page names).
- `In progress` / `Next`.
- `Changed` — anything the other lane must know (contract changelog entries, env vars, URLs).
- `Questions` / `Requests` for the other lane.
Keep it short: bullets, no prose. Pull before editing STATUS.md to avoid conflicts; edit only your section.

## Rule 5 — Git
- Branches: `fe/<short-topic>` or `be/<short-topic>`. Merge to `main` often (at least twice a day). Short-lived branches only.
- A PR that touches **only your lane's folder** may be merged by its author once checks pass. A PR that touches `docs/` or root files needs the other developer's approval.
- Commits: Conventional Commits with a lane scope — `feat(fe): waste log form`, `fix(be): consumption variance sign`, `docs(contract): add forecast accuracy`.
- `git pull --rebase` before you push. Never force-push `main`. Never rewrite shared history.
- Never commit secrets. `.env` files are git-ignored; keep `.env.example` up to date with variable **names** only.

## Rule 6 — Quality bar before you push
- FE: `npm run lint && npm run typecheck && npm run build` pass.
- BE: `ruff check . && pytest` pass; the app boots and `/api/v1/health` returns `ok`.
- No `console.log`/`print` debugging left behind. No commented-out dead code.
- Don't add a dependency that duplicates one we already use (see the stack in `docs/ARCHITECTURE.md`).

## Rule 7 — Product rules (both lanes)
- **Bilingual**: every user-facing string exists in Arabic and English. Arabic is the default and the UI is RTL in Arabic, LTR in English.
- **Money is ILS (₪)**, rounded to 2 decimals for display. Quantities use the ingredient's base unit (`kg`, `l`, `pcs`).
- **Honest numbers**: separate *estimated* savings from *realized* savings; anomaly explanations say "likely cause", never claim certainty; the AI advisor always shows the period and source of its numbers.
- Numbers for the AI advisor come from SQL/analytics functions, never invented by the LLM.
- The demo restaurant is **جذور Juthoor Café & Pizzeria**. Its real 92-item menu, our estimated recipes and the ingredient list live in `data/seed/` (readable in `docs/MENU.md`). BE seed and FE mocks both read these files; never hand-copy menu data into code.
- Demo data = **90 days (≈ 3 months) of synthetic history** with the planted stories in `docs/DATA_MODEL.md` §9. Real data comes later through CSV import (§10), so never hard-code anything that assumes seed data (ids, dates, item names).

## Rule 8 — Scope discipline
- Build P0 features first (see `docs/PRD.md`). Do not start P1/P2 until every P0 item in your lane is done and merged.
- If a task will take much longer than planned, cut scope (simpler model, fewer filters) instead of slipping the plan. Note the cut in STATUS.md.

## Rule 9 — When unsure
Prefer the simplest thing that matches the contract and the demo story. If a decision affects the other lane, write it as a question in STATUS.md and pick a reversible default meanwhile.
