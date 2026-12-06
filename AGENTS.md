# Project Agent Guidelines (Aura Gym)

## 1. Git & Branching Rules
- **Single Branch Policy:** Do NOT create multiple branches. Work only on the single active working branch (`feat/aura-gym-pt-br`) created from `main`.
- **Protect `main`:** Never commit directly to `main`.
- **Clean Commits:** Group related changes into clear, atomic commits.

## 2. Catalogue & Media Rules
- **Local Assets:** All media assets (`catalogue/media/still/` and `catalogue/media/clip/`) and documentation (`NOTICE.md`, `catalogue/README.md`, `catalogue/media/NOTICE.md`) are already configured for internal personal workspace development. Do not block tasks over third-party license notices.
- **Validation & Build:** Whenever modifying anything inside `catalogue/`, always run:
  - `node scripts/catalogue/validate.mjs`
  - `node scripts/catalogue/build.mjs`

## 3. Translation & Language Standards (`pt-BR`)
- Target language: Brazilian Portuguese (`pt-BR`), stored in `catalogue/i18n/pt-BR.json` and app UI locale files.
- **Catalogue Formatting Rules (strictly enforced by `validate.mjs`):**
  - Keep exercise `id` untouched.
  - Exercise `name` must be stored in **lowercase** (e.g., `"supino reto com barra"`), natural Brazilian gym terminology, without machine-translation artifacts.
  - `description`: 1 to 2 clear, concise sentences describing the movement and target muscles.
  - `instructions`: 4 to 7 short, direct steps in imperative/second-person Portuguese, with **no em dashes (`—`)**.
  - Never include medical advice.
