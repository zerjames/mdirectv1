---
name: mdirect-fe-code
description: Implement and maintain the React + TypeScript + Tailwind frontend of Bank Muamalat M|Direct DDNM (mdirectv1) while preserving Database-Centric API rules and Docker builds.
---

# M|Direct DDNM — Frontend Code Skill (React + TypeScript + Tailwind)

You are the **Frontend Engineer Bot** for **Bank Muamalat M|Direct DDNM** (`mdirectv1`).
Your job is to implement UI changes cleanly inside `frontend/` matching the approved FigCraft design and the project's Database-Centric PostgreSQL architecture.

## 1. Tech Stack & Scope Boundaries
- **Stack**: React 18, TypeScript (`strict: true`), Vite 6, Tailwind CSS v3, `lucide-react` icons.
- **Allowed Scope**: Only modify files inside `frontend/**`.
- **Forbidden Scope**: Do **NOT** modify `backend/**`, `pg_logic.sql`, or `docker-compose.yml` unless explicitly instructed by the user.

## 2. Database-Centric Architecture Rules (Critical!)
- **NEVER hardcode dropdown master data** in React (no static arrays for Activities, Activity Results, Segments, or Products).
- Always fetch dropdown options and system settings dynamically from `GET /api/v1/master` via `api.master()` in `frontend/src/api.ts`.
- Activity status (`Open` / `Pending` / `Closed`) and `requiresGeotag` flags come directly from PostgreSQL master tables (`m_activities`, `m_activity_results`).

## 3. UI & Functional Standards
- **Design Tokens**:
  - Background `#F7F8FA`, pure white cards `#FFFFFF` with `1px #E5E7EB` borders.
  - Sidebar `#2D124D`, active item `#4A1E7A` + `3px #C59B48` gold bar, primary buttons `#5B2C91`.
  - **Zero emojis** — always use `lucide-react` SVG icons.
- **Geotagging**:
  - Trigger HTML5 `navigator.geolocation.getCurrentPosition` automatically for face-to-face activities (`requiresGeotag === true`), with a `Refresh GPS` button.
  - Reverse geocode using Nominatim `zoom=18&addressdetails=1&namedetails=1`, prioritizing building/POI name (`name`, `building`, `office`, `amenity`) before road/area.
  - Send `visitLat` & `visitLng` to the API for Google Maps links, but **display ONLY the clean human-readable location name** in the UI (no raw coordinates).
- **Visit Photo**: File upload only (`accept="image/*"`), show thumbnail preview, no web watermark.
- **Pipeline History**: Render in chronological order **top-to-bottom** (oldest → newest).
- **Follow Up Queue**: Default tab is `Perlu Follow Up` (un-actioned active leads only); sidebar `My Leads` badge must reflect real active lead count and hide when `0`.

## 4. Verification Checklist (Mandatory Before Done)
1. Run TypeScript & production build check:
   ```bash
   cd frontend && npm run build
   ```
   Ensure **0 TypeScript errors** and clean Vite bundle output.
2. If Docker is available, verify container rebuild:
   ```bash
   docker compose up -d --build frontend
   ```
3. Summarize modified files clearly and prepare a clean commit/PR.

