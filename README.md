# StagePass — Event Ticket Booking System

A full-stack **Event Ticket Booking System** built using **Test-Driven Development (TDD)**, clean layered architecture (SOLID principles), persistent **SQLite** storage (`node:sqlite`), **Express + TypeScript** REST API, and a **React + TypeScript + Tailwind CSS v4** single-page application.

---

## Features

### Authentication & Role-Based Access Control
- User registration (`POST /api/auth/register`) and login (`POST /api/auth/login`) with `bcryptjs` password hashing and JWT bearer authentication.
- Role-based authorization (`user` vs `admin`), blocking unauthorized admin privilege escalation during public signup.

### Event Management (Admin & Member)
- **Upcoming Events Listing (`GET /api/events`)**: Chronologically sorted upcoming events (`dateTime > now`).
- **Multi-Criteria Search (`GET /api/events/search`)**: Filter events by `name`, `venue`, `category`, date range (`startDate` / `endDate`), and price range (`minPrice` / `maxPrice`).
- **Admin CRUD (`POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`)**: Create, update, and delete events with strict **unique event code** enforcement.
- **Seat Inventory Management (`POST /api/events/:id/add-seats`)**: Admins can expand available seats atomically.

### Ticket Booking & Cancellation
- **Transactional Booking (`POST /api/events/:id/book`)**:
  - Validates whole-number ticket count (`>= 1`) and seat availability.
  - Blocks bookings for past/started events.
  - Captures ticket price at the time of booking (`totalPrice = ticketPrice * tickets`).
  - Atomically decrements `seatsAvailable` and records the booking (`confirmed`) in a SQLite `BEGIN IMMEDIATE` transaction.
- **My Bookings (`GET /api/bookings/me`)**: Lists the logged-in user's bookings with event metadata and booking timestamps.
- **Owner-Only Cancellation (`POST /api/bookings/:id/cancel`)**:
  - Only the user who created the booking can cancel it, and only before the event starts.
  - Prevents double cancellation and atomically restores tickets to `seatsAvailable`.

### Modern SPA Frontend (`StagePass`)
- Built with React 19, React Router, Vite, Tailwind CSS v4, and `lucide-react`.
- Accessible native `<dialog>` modals for booking tickets, adding seats, creating/editing events, and confirming cancellations/deletions, along with semantic `<search>` filters and password-manager-friendly forms (`autocomplete`, password unmask toggle).
- Book button automatically disables when an event is **Sold Out** or has **Already Started**.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Node.js, TypeScript, Express 4, JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `cors` |
| **Database** | File-backed SQLite via built-in `node:sqlite` (`DatabaseSync`, WAL mode, foreign keys) |
| **Backend Testing** | Vitest, Supertest, V8 coverage (`@vitest/coverage-v8`) |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router 7 |
| **Frontend Testing** | Vitest, React Testing Library, `@testing-library/user-event`, JSDOM |

---

## Project Structure

```text
event-ticket-booking-system/
├── backend/
│   ├── src/
│   │   ├── controllers/      # HTTP request/response handlers
│   │   ├── db/               # SQLite schema, transactions, startup seeders
│   │   ├── middleware/       # JWT authentication, admin RBAC, error handler
│   │   ├── repositories/     # Repository interfaces + SQLite implementations
│   │   ├── routes/           # Express routers (/api/auth, /api/events, /api/bookings)
│   │   ├── services/         # Pure business rules & atomic transactions
│   │   ├── types/            # TypeScript domain models & declarations
│   │   ├── utils/            # Typed AppError hierarchy & input validators
│   │   ├── app.ts            # Express app factory (testable DI composition root)
│   │   └── server.ts         # Production/dev server entrypoint
│   └── tests/                # TDD test suites (auth, events, bookings)
├── frontend/
│   ├── src/
│   │   ├── api/              # Typed REST client
│   │   ├── components/       # Navbar, BookingDialog, ConfirmDialog
│   │   ├── context/          # AuthContext (session persistence)
│   │   └── pages/            # AuthPage, EventsDashboard, MyBookingsPage, AdminPage
│   └── tests/                # Vitest + React Testing Library UI tests
├── docs/screenshots/         # Verified screenshots of the live application
├── prompts/                  # Raw exported AI chat session transcripts
└── README.md
```

---

## Setup & Running Locally

### Prerequisites
- **Node.js** v22.5+ (tested on Node v26.3.0; required for built-in `node:sqlite`)
- **npm** v10+

### 1. Backend Setup
```bash
cd backend
npm install
cp .env.example .env   # Optional: customize PORT, JWT_SECRET, DB_PATH, or ADMIN_* credentials
npm run dev
```
The backend API starts on **`http://localhost:5001`** (port `5001` avoids macOS AirPlay Receiver conflicts on `5000`), initializes a persistent SQLite database at `backend/data/events.db`, seeds the default admin account, and seeds 5 sample upcoming events on first boot.

**Default Seeded Admin Credentials:**
- **Email:** `admin@eventbook.com`
- **Password:** `Admin@1234`

### 2. Frontend Setup
Open a second terminal:
```bash
cd frontend
npm install
npm run dev
```
The Vite dev server starts on **`http://localhost:5173`** and proxies `/api/*` requests to `http://localhost:5001`.

### 3. Single-Service Production Build & Deploy (Render)
From the repository root, the backend serves the built React SPA (`frontend/dist`) automatically:
```bash
npm run build   # Installs & builds both backend (tsc) and frontend (vite build)
npm start       # Starts Express API + serves frontend SPA on $PORT (default 5001)
```

To deploy live on **Render** using the included [`render.yaml`](./render.yaml):
1. Push this repository to GitHub.
2. In the [Render Dashboard](https://dashboard.render.com), click **New + -> Blueprint** (or **Web Service**), connect `akverma1210/event-ticket-booking-system`, and confirm:
   - **Build Command:** `npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - **Node Version:** `24.0.0` (configured via `.node-version` & `render.yaml`)
3. Render provisions a live `https://<service-name>.onrender.com` URL serving both the API and the React frontend together.

---

## API Endpoints Reference

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a new user account and receive JWT |
| `POST` | `/api/auth/login` | Public | Authenticate user and receive JWT |
| `GET` | `/api/events` | Protected | List all upcoming events (`dateTime > now`) |
| `GET` | `/api/events/search` | Protected | Search by `name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice` |
| `POST` | `/api/events` | Admin | Create a new event (enforces unique `eventCode`) |
| `PUT` | `/api/events/:id` | Admin | Update event details (enforces unique `eventCode`) |
| `DELETE` | `/api/events/:id` | Admin | Delete an event |
| `POST` | `/api/events/:id/add-seats` | Admin | Add seats to an event (`{ "seats": 50 }`) |
| `POST` | `/api/events/:id/book` | Protected | Book tickets (`{ "tickets": 2 }`) atomically |
| `GET` | `/api/bookings/me` | Protected | View logged-in user's bookings |
| `POST` | `/api/bookings/:id/cancel` | Protected | Cancel own booking before event starts |

---

## Screenshots

### 1. Sign In (with Demo Admin Access)
![Login Page](./docs/screenshots/01-login-page.png)

### 2. Upcoming Events Dashboard & Multi-Filter Search
![Upcoming Events Dashboard](./docs/screenshots/02-events-dashboard.png)

### 3. Ticket Booking Modal (`<dialog>`)
![Booking Dialog](./docs/screenshots/03-booking-dialog.png)

### 4. Booking Confirmed & Live Seat Inventory Update
![Booking Confirmed](./docs/screenshots/04-booking-confirmed.png)

### 5. My Bookings & Cancellation Controls
![My Bookings](./docs/screenshots/05-my-bookings.png)

### 6. Admin Console (Create, Add Seats, Edit, Delete)
![Admin Console](./docs/screenshots/06-admin-console.png)

---

## Test Report

### Backend Test Suite (`cd backend && npm run test:coverage`)
- **Test Runner:** Vitest v2.1.9 + Supertest (each test suite uses an isolated file-backed SQLite database in `os.tmpdir()`, never `:memory:`)
- **Result:** **4 test files passed, 30 / 30 tests passed (0 failed)**

| Suite | Tests | Scope Covered |
| :--- | :---: | :--- |
| `tests/auth.test.ts` | 10 | Registration, case-insensitive duplicate email 409, validation 400, admin escalation block 403, admin secret registration, login, seeded admin login, JWT middleware 401 |
| `tests/events.test.ts` | 10 | Admin event creation, RBAC 403, duplicate `eventCode` 409, invalid inputs 400, chronological upcoming listing excluding past events, search by name/venue/category/price/date range, update + collision 409, delete, add-seats |
| `tests/bookings.test.ts` | 8 | Transactional booking + seat decrement, booking-time price lock, invalid ticket rejection without seat mutation, over-capacity rejection, past event block, `/api/bookings/me` isolation, owner-only cancel + seat restoration + double-cancel prevention, started-event cancel block |
| `tests/spa.test.ts` | 2 | JSON 404 for unknown `/api/*` endpoints and static SPA fallback serving `index.html` on `/` and client-side routes |

**V8 Code Coverage Summary:**
- **All files:** `86.53%` Statements | `81.42%` Branches | `97.64%` Functions | `86.53%` Lines
- `src/routes/`: `100%` Statements | `100%` Branches | `100%` Functions
- `src/repositories/`: `94.97%` Statements | `95.23%` Functions
- `src/services/`: `90.64%` Statements | `100%` Functions
- `src/controllers/`: `90.24%` Statements | `100%` Functions
- `src/utils/`: `95.50%` Statements | `100%` Functions

### Frontend Test Suite (`cd frontend && npm test && npm run build`)
- **Test Runner:** Vitest v2.1.9 + React Testing Library + JSDOM
- **Result:** **1 test file passed, 4 / 4 tests passed (0 failed)**
  1. Sign-in flow and upcoming events rendering with disabled states for sold-out and already-started events.
  2. Native `<dialog>` ticket booking flow updating remaining seat count.
  3. `My Bookings` rendering and cancellation confirmation flow.
  4. `Admin Console` seat inventory update (`Add Seats`).
- **Production Build (`tsc -b && vite build`):** Passed cleanly (`1600 modules transformed`, `dist/` generated).

### End-to-End Live Browser Verification
Verified against live running servers (`http://localhost:5001` & `http://localhost:5173`) across sign-in, dashboard rendering, ticket booking (`140 -> 139` seats), `My Bookings`, and `Admin Console` with **0 console errors** and **0 failed HTTP requests (31/31 successful)**.

---

## My AI Usage

### AI Tools Used
1. **Antigravity (Gemini 4 Hydrogen — High):** Primary AI pair-programming assistant used for architecture planning, Red-Green-Refactor TDD cycles, backend TypeScript/Express/SQLite implementation, React + Tailwind frontend implementation, and test debugging.
2. **Antigravity Modern Web Guidance Tool (`modern-web-guidance`):** Consulted prior to writing frontend markup/CSS for modern `<dialog>` accessibility, `<search>` landmarks, and form autofill/validation best practices.
3. **Antigravity Browser Verification Subagent (Flash):** Executed automated live browser verification against the running full-stack app and captured the screenshots in `docs/screenshots/`.

### How I Used AI in the Workflow
- **Strict Red-Green-Refactor Discipline:** Rather than generating the whole app in one shot, AI was directed feature-by-feature (`auth` -> `events` -> `bookings` -> `frontend`) to write failing Vitest/Supertest specifications **first** (`RED`), verify the failures, implement minimal clean SOLID layers (`GREEN`), and then extract shared helpers (`REFACTOR`), committing each stage with `Co-authored-by` trailers.
- **Debugging Environment & Edge Cases:**
  - When `better-sqlite3` failed native C++ compilation against Node v26.3.0 V8 headers, we switched cleanly to Node's built-in file-backed `node:sqlite` (`DatabaseSync`) loaded via `process.getBuiltinModule('node:sqlite')` to avoid Vite SSR path-rewriting issues.
  - When macOS AirPlay Receiver occupied port `5000`, we reconfigured the default API port and Vite proxy to `5001`.
  - During frontend TDD, testing revealed that clamping numeric ticket input inside `onChange` prevented clearing the input box; we refactored `BookingDialog` to keep string state while typing and validate on submission.
- **Raw Prompt History:** Complete, unedited session logs (`.jsonl`) are included in the [`prompts/`](./prompts) directory.

### Reflection on AI Impact
Using AI inside a strict TDD loop dramatically accelerated boilerplate, repository/service separation, and edge-case test coverage while keeping human/architectural control over business invariants (like atomic transactions, price snapshots at booking time, and owner-only cancellation). The test-first constraint ensured every AI-generated line was immediately verified against explicit behavioral requirements before moving forward.
