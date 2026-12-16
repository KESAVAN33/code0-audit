# Next.js Frontend Memory

This file summarizes the current `nextjs/` app for backend work inside `golang-backend/`.

## Overview

- Frontend stack: Next.js 16.2.7, React 19, TypeScript, App Router.
- Styling: Tailwind CSS, custom global styles, heavy use of client components.
- Public site and admin dashboard live in the same Next.js app.
- The admin area is not native App Router UI; it mounts a client-only React Router SPA under `/admin`.

## Frontend Structure

### Public routes

- `/` uses `Hero`, `FeaturedDestination`, `VillaSwiper`, and `Newsletter`.
- `/about` is implemented.
- `/contact` posts to `nextjs/app/api/contact/route.ts`.
- `/villas` is a client page that loads villa data from `/api/proxy/villas`.
- `/villas/[id]` is a server route that first checks static villa data in `nextjs/data/villas.ts`, then falls back to backend lookup by ID.
- `/booking-review`, `/my-bookings`, and `/login` are implemented and depend on auth plus backend APIs.

### Admin routes

- Catch-all route is `nextjs/app/admin/[[...slug]]/page.tsx`.
- It dynamically loads `nextjs/app/admin/AdminSPA.jsx` with `ssr: false`.
- `AdminSPA.jsx` uses `BrowserRouter basename="/admin"` and renders pages like bookings, villas, offers, amenities, users, newsletter, blocked dates, and cancel requests.
- Several admin components still use `.jsx` and `react-router-dom` inside the Next.js project.

## Data Model Reality

- `nextjs/data/villas.ts` contains a hardcoded villa catalog with slug IDs like `amrith-palace` and `ram-water-villa`.
- `nextjs/app/villas/[id]/page.tsx` maps older slugs like `villa-1` to the current slug set.
- If the route param is not found in static data, the page calls the backend `GET /api/villas/:id`, then tries to map the backend villa name back to a known static slug.
- This means the detail page still depends on static frontend content even when backend data exists.

## Auth Flow

- `nextjs/context/AuthContext.tsx` is the main auth state holder.
- OTP login uses proxy routes:
  - `POST /api/proxy/auth/send-otp`
  - `POST /api/proxy/auth/verify-otp`
- Auth state is stored in cookies named `luxor_auth_token` and `userData`.
- The backend also sets an HTTP-only `luxor_auth_token` cookie during OTP verification.
- `logout()` calls `${API_BASE_URL}/api/auth/logout`, but `nextjs/config/api.js` currently exports `API_BASE_URL = ""`, so logout resolves to `/api/auth/logout`.
- I did not find a matching Next.js route for `/api/auth/logout`; this likely breaks logout from the frontend unless another layer handles it.
- `AuthContext.login()` is still a mock shortcut that treats `r@gmail.com` as admin and creates fake tokens without backend verification.

## Proxy/API Layer

The frontend uses Next.js route handlers as a proxy layer for many user-facing calls.

### Implemented proxy routes

- `/api/proxy/villas`
- `/api/proxy/auth/send-otp`
- `/api/proxy/auth/verify-otp`
- `/api/proxy/bookings`
- `/api/proxy/bookings/my`
- `/api/proxy/booking-locks`
- `/api/proxy/booking-locks/[id]`
- `/api/proxy/booking-locks/check`
- `/api/proxy/cancel-requests`
- `/api/proxy/cancel-requests/my`
- `/api/proxy/newsletter/subscribe`
- `/api/proxy/payments/create-order`
- `/api/proxy/payments/verify`
- `/api/contact`
- `/api/revalidate`

### Important coupling

- Most proxy routes forward to `BACKEND_API_URL`, defaulting to `http://localhost:9000`.
- Admin pages often call backend APIs directly with `${API_BASE_URL}/api/...` instead of going through proxy routes.
- Since `API_BASE_URL` is `""`, many admin requests become same-origin requests like `/api/admin/bookings`.
- I did not find corresponding Next.js route handlers for those admin endpoints, so admin behavior may rely on a deployment proxy or may currently be broken locally.

## Backend Route Expectations

The frontend expects these backend route groups from Fiber:

- Public:
  - `/api/villas`
  - `/api/villas/:id`
  - `/api/blocked-dates`
  - `/api/blocked-dates/villa/:villaId`
  - `/api/bookings/blocked-dates/:villaId`
  - `/api/contact`
  - `/api/newsletter/subscribe`
  - `/api/offers/...`
  - `/api/amenities/...`
- Auth:
  - `/api/auth/send-otp`
  - `/api/auth/verify-otp`
  - `/api/auth/logout`
- Authenticated user:
  - `/api/bookings`
  - `/api/bookings/my`
  - `/api/bookings/:id/cancel`
  - `/api/booking-locks`
  - `/api/booking-locks/check`
  - `/api/booking-locks/:id`
  - `/api/cancel-requests`
  - `/api/cancel-requests/my`
  - `/api/payments/create-order`
  - `/api/payments/verify`
- Admin:
  - `/api/admin/villas`
  - `/api/admin/bookings`
  - `/api/admin/users`
  - `/api/admin/offers`
  - `/api/admin/newsletter`
  - `/api/admin/blocked-dates`
  - `/api/admin/amenities`
  - `/api/admin/cancel-requests`
  - `/api/admin/manual-booking`

These mostly align with `golang-backend/routes/api_routes.go`.

## Notable Risks / Mismatches

- README is outdated. The app is much larger than documented and includes booking, login, admin, payments, blocked dates, and proxy APIs.
- `nextjs/AGENTS.md` explicitly warns that this Next.js version has breaking changes and says to consult `node_modules/next/dist/docs/` before editing framework-specific code.
- `AuthContext.login()` is mock logic, but OTP auth is real. Two auth paths coexist.
- `logout()` appears miswired because it does not use a proxy route and `API_BASE_URL` is empty.
- Admin pages mix Next.js with `react-router-dom`, which is unusual and fragile.
- Some frontend code fetches third-party geography data directly from `countriesnow.space`.
- `nextjs/utils/sessionManager.ts` attaches a `sessionExpired` listener at hook execution time, which can duplicate listeners across renders/usages.
- Static villa data still drives part of the villa detail experience, even though a backend exists.

## Useful Backend Notes

- Backend entrypoint: `golang-backend/main.go`
- API route registration: `golang-backend/routes/api_routes.go`
- Auth route registration also exists separately in `golang-backend/routes/auth_routes.go`
- OTP auth controller: `golang-backend/controllers/auth_controller.go`
- The backend sets `luxor_auth_token` as an HTTP-only cookie with `SameSite=Strict`.
- CORS in development only allows `http://localhost:3000` and `http://127.0.0.1:3000`.

## Suggested Next Backend Checks

- Verify that `/api/auth/logout` is registered and that the frontend can actually reach it.
- Decide whether admin calls should use Next.js proxy routes or direct backend URLs.
- Decide whether villa detail pages should move fully to backend data instead of the static catalog.
- Confirm the response shapes for villas, offers, amenities, bookings, and payments match what the frontend reads today.
