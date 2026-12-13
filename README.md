# Event Ticket Booking System

A full-stack MERN application where users browse events, book tickets, and manage their bookings, and admins create and manage events. Built as a **TDD kata** for the Incubyte assessment: tests first, then code, then refactor, with every step committed.

| | |
|---|---|
| **Backend** | Node.js, Express 5, MongoDB (Mongoose), JWT, bcrypt |
| **Frontend** | React 19, Vite, Tailwind CSS 4, React Router, Axios |
| **Tests** | Backend: Jest + Supertest (real MongoDB test database). Frontend: Vitest + React Testing Library |
| **Live demo** | Not deployed |

---

## Table of contents

1. [Features](#features)
2. [Screenshots](#screenshots)
3. [Project structure](#project-structure)
4. [Getting started](#getting-started)
5. [Creating an admin user](#creating-an-admin-user)
6. [API reference](#api-reference)
7. [Business rules and where they live](#business-rules-and-where-they-live)
8. [Design decisions](#design-decisions)
9. [Testing and test report](#testing-and-test-report)
10. [TDD and git workflow](#tdd-and-git-workflow)
11. [My AI Usage](#my-ai-usage)
12. [Known limitations](#known-limitations)

---

## Features

**For every logged-in user**
- Register, log in (JWT) and reset a forgotten password.
- Home page listing events with a status badge: upcoming, cancelled or completed.
- Search and filter by name, venue, category, date range and price range.
- **Book** button on every event with a ticket picker. It is disabled when the event is sold out, cancelled, completed or already started.
- **My Bookings** page with a **Cancel** button (with confirmation) on bookings that can still be cancelled.
- **History** page with a "My bookings" tab and an "Admin changes" tab.

**For admins**
- Create events (the event code is generated, or the admin may supply one).
- Change an event's price, add seats, cancel an event, delete an event.
- Every admin change is written to an audit log.

---

## Screenshots

> Add your own screenshots to `docs/screenshots/` using these file names.

| Login | Register |
|---|---|
| ![Login](https://github.com/Rahul57-sa/event-ticket-booking/blob/main/frontend/src/assets/login.png) | ![Register](https://github.com/Rahul57-sa/event-ticket-booking/blob/main/frontend/src/assets/register.png) |

| Home: events and search | Booking tickets |
|---|---|
| ![Home](https://github.com/Rahul57-sa/event-ticket-booking/blob/main/frontend/src/assets/home&search_page.jpeg) | ![Book](https://github.com/Rahul57-sa/event-ticket-booking/blob/main/frontend/src/assets/ticketBooking.png) |

| My Bookings | Admin panel |
|---|---|
| ![My bookings](https://github.com/Rahul57-sa/event-ticket-booking/blob/main/frontend/src/assets/myBooking.png) | ![Admin](https://github.com/Rahul57-sa/event-ticket-booking/blob/main/frontend/src/assets/admin_panal.jpeg) |

| History | Mobile view |
|---|---|
| ![History](https://github.com/Rahul57-sa/event-ticket-booking/blob/main/frontend/src/assets/history.jpeg) | ![Mobile](https://github.com/Rahul57-sa/event-ticket-booking/blob/main/frontend/src/assets/mobile_view.jpeg) |

---

## Project structure

```
event-ticket-booking/
├── backend/
│   ├── src/
│   │   ├── app.js                 Express app and route mounting
│   │   ├── server.js              Starts the server, completes past events every minute
│   │   ├── config/db.js           MongoDB connection
│   │   ├── routes/                auth, events, bookings, history
│   │   ├── controllers/           Thin HTTP layer
│   │   ├── services/              Business logic (auth, event, booking, history, status)
│   │   ├── models/                User, Event, Booking, Counter, AdminLog
│   │   ├── middleware/            authenticate, requireAdmin, errorHandler
│   │   ├── utils/                 Validators, booking rules, event code, token, AppError
│   │   └── scripts/initDb.js      Creates collections and indexes
│   └── tests/                     Jest tests (one file per feature)
├── frontend/
│   └── src/
│       ├── pages/                 Login, Register, ForgotPassword, Home, MyBookings, History, Admin
│       ├── components/            NavBar, Footer, SearchBar, EventCard
│       └── api/                   Axios client and session helpers
├── prompts/                       AI chat history (see "My AI Usage")
└── README.md
```

The backend follows a layered design: **routes → controllers → services → models**. Controllers only translate HTTP to function calls. All rules live in services and small pure helpers in `utils/`, which keeps them easy to unit test.

---

## Getting started

### Prerequisites

- Node.js 20.19 or newer (22 LTS recommended) and npm
- A MongoDB database. A free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster works. You need **two databases**: one for the app and one for tests.

### 1. Clone

```bash
git clone <your-repository-url>
cd event-ticket-booking
```

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env`:

```env
PORT=5000
MONGO_URI=mongodb+srv://<user>:<password>@<cluster>/event-ticket-booking
JWT_SECRET=any-long-random-text
MONGO_URI_TEST=mongodb+srv://<user>:<password>@<cluster>/event-ticket-booking-test
```

`MONGO_URI_TEST` must point to a database whose name contains `test`. The test helpers refuse to run otherwise, because tests empty every collection.

Create the collections and indexes, then start the API:

```bash
npm run db:init          # app database
npm run db:init:test     # test database
npm run dev              # development (nodemon)
# or
npm start                # production
```

The API runs at `http://localhost:5000`. Health check: `GET /api/health`.

### 3. Frontend

```bash
cd frontend
npm install
cp .env.example .env
```

`frontend/.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

```bash
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

### Useful scripts

| Where | Command | What it does |
|---|---|---|
| backend | `npm test` | Run all Jest tests |
| backend | `npm run test:coverage` | Tests with a coverage report |
| backend | `npm run db:init` | Create collections and indexes |
| frontend | `npm test` | Run all Vitest tests once |
| frontend | `npm run build` | Production build |
| frontend | `npm run lint` | Lint with oxlint |

---

## Creating an admin user

Public registration always creates a normal user, so nobody can make themselves an admin through the API. To create an admin:

1. Register a user in the app.
2. In MongoDB (Atlas "Collections" tab or `mongosh`), set that user's role:

```js
db.users.updateOne({ email: "admin@example.com" }, { $set: { role: "admin" } })
```

3. Log out and log in again so the new token carries the admin role. The **Admin** page then appears.

---

## API reference

All routes except register, login and reset-password need the header `Authorization: Bearer <token>`.

### Auth

| Method | Path | Access | Description |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Create a user (`name`, `email`, `password`) |
| POST | `/api/auth/login` | Public | Returns `{ token, user }`; token lasts 1 day |
| POST | `/api/auth/reset-password` | Public | Set a new password (`email`, `password`, min 6 characters) |

### Events

| Method | Path | Access | Description |
|---|---|---|---|
| POST | `/api/events` | Admin | Create an event |
| GET | `/api/events` | User | List events, soonest first |
| GET | `/api/events/search` | User | Filter by `name`, `venue`, `category`, `dateFrom`, `dateTo`, `minPrice`, `maxPrice` |
| PUT | `/api/events/:id` | Admin | Update `price`, `seatsAvailable`, `date`, `eventCode`, or set `status` to `cancelled` |
| DELETE | `/api/events/:id` | Admin | Soft delete; optional `eventCode` in the body must match |
| POST | `/api/events/:id/add-seats` | Admin | `{ "seats": 50 }` |
| POST | `/api/events/:id/book` | User | `{ "tickets": 2 }` |

### Bookings and history

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/api/bookings/me` | User | The logged-in user's bookings, newest first, with event summary |
| POST | `/api/bookings/:id/cancel` | Owner | Cancel a booking and return its tickets |
| GET | `/api/bookings` | Admin | All bookings from all users |
| GET | `/api/history` | Admin | Latest 200 admin changes |

### Event fields

`id`, `eventCode`, `name`, `venue`, `category` (`concert`, `conference`, `sports`, `theatre`), `date`, `price`, `seatsAvailable`, `status` (`upcoming`, `completed`, `cancelled`).

### Error format

Errors return a JSON message with a suitable status code. Check order is 401 (not logged in), 403 (not allowed), 400 (bad input), 404 (not found), 409 (conflict with current state).

---

## Business rules and where they live

| Rule from the assessment | How it is enforced |
|---|---|
| Unique event code | Partial unique index on `eventCode` (non-deleted events) plus an explicit check that returns 409 `Event code already exists` on create and update |
| Ticket count is a whole number of at least 1 and not above seats available | `assertWholeNumber` in `utils/validators.js`; the failed booking never touches `seatsAvailable` |
| No booking of past events | Seats are reserved only if `status = upcoming` and `date > now`; otherwise 409 |
| Booking record | `Booking` stores user, event, tickets, `pricePerTicket` at booking time, `totalPrice`, `bookedAt`, `status` (`confirmed` or `cancelled`) |
| Only the owner can cancel | `assertCanCancel` in `utils/bookingRules.js` returns 403 for anyone else |
| Cancel only before the event starts | Same helper returns 409 once the event is completed |
| No double cancel | Status is flipped only while it is still `confirmed`; second attempt returns 409 |
| Cancel returns tickets | Seats are incremented by the booking's ticket count; if that fails, the booking is restored to `confirmed` |

---

## Design decisions

- **Atomic seat reservation.** Booking uses a single `findOneAndUpdate` that matches an upcoming event with enough seats and subtracts them in the same step, so two people can never take the last seat.
- **Atomic add-seats.** Seats are added with `$inc`, so concurrent admin and booking actions never overwrite each other.
- **Event codes.** If the admin does not send a code, one is generated from the name, category and a database counter (for example `ROCCON001`). Custom codes accept letters, digits and `-`, up to 20 characters.
- **Soft delete.** Deleting an event hides it everywhere but keeps the record, so existing bookings still show their event details. The event code becomes reusable after deletion.
- **Automatic completion.** A background job runs every minute and marks past upcoming events as `completed`. The list, search, booking and cancel paths also run it, so results are correct even between runs.
- **Price at time of booking.** `pricePerTicket` is stored on the booking, so later price changes never alter old totals. The server computes totals; the client never sends them.
- **Admin audit log.** Create, price, seats, cancel and delete actions are recorded with the admin's name and shown on the History page.
- **Separate test database.** Tests run against a real MongoDB database with a name guard, never the app database.

---

## Testing and test report

Tests were written before the code (see [TDD and git workflow](#tdd-and-git-workflow)).

### Backend (Jest + Supertest)

```bash
cd backend
npm test
npm run test:coverage
```

Backend tests need `MONGO_URI_TEST` in `backend/.env`. The test files and what they cover:

| File | Area | Test cases |
|---|---|---|
| `auth.register.test.js` | Registration | 4 |
| `auth.login.test.js` | Login and JWT | 5 |
| `auth.resetPassword.test.js` | Password reset | 6 |
| `auth.Middleware.test.js` | `authenticate` and `requireAdmin` | 7 |
| `event.create.test.js` | Create event, event codes | 18 |
| `event.list.test.js` | List events | 12 |
| `event.search.test.js` | Search and filters | 24 |
| `event.update.test.js` | Update event | 26 |
| `event.delete.test.js` | Soft delete | 17 |
| `event.addSeats.test.js` | Add seats | 15 |
| `event.status.rules.test.js` | Status rules | 4 |
| `event.status.completed.test.js` | Auto-completion of past events | 11 |
| `booking.book.test.js` | Book tickets | 23 |
| `booking.myBookings.test.js` | My bookings | 23 |
| `booking.cancelBooking.test.js` | Cancel booking | 11 |
| **Total** | | **206** |

**Backend result (paste your own output here):**

```
<paste the summary printed by `npm test` in backend/, ending with "Tests: N passed, N total">
```

**Backend coverage (paste your own output here):**

```
<paste the coverage table printed by `npm run test:coverage` in backend/>
```

### Frontend (Vitest + React Testing Library)

```bash
cd frontend
npm test
```

Result of the last run, December 13, 2026:

```
 ✓ src/App.test.jsx (2 tests)
 ✓ src/api/client.test.js (2 tests)
 ✓ src/components/EventCard.test.jsx (16 tests)
 ✓ src/components/Footer.test.jsx (1 test)
 ✓ src/components/NavBar.test.jsx (7 tests)
 ✓ src/pages/AdminPage.test.jsx (10 tests)
 ✓ src/pages/ForgotPasswordPage.test.jsx (4 tests)
 ✓ src/pages/HomePage.test.jsx (12 tests)
 ✓ src/pages/LoginPage.test.jsx (6 tests)
 ✓ src/pages/MyBookingsPage.test.jsx (9 tests)
 ✓ src/pages/RegisterPage.test.jsx (4 tests)

 Test Files  11 passed (11)
      Tests  73 passed (73)
```

---

## TDD and git workflow

Backend features were built in **Red → Green → Refactor** order, and each stage is its own commit:

- **Red:** `test: add failing tests for ...`
- **Green:** `feat: implement ...`
- **Refactor:** `refactor: ...`

| Feature | Red | Green | Refactor |
|---|---|---|---|
| Registration | `75768e0` | `a2361f5` | `02e7884` |
| Login | `3b7c77c` | `2bfb6b0` | not needed |
| Auth middleware | `d3a63b2` | `921d3ed` | `5030607` |
| List upcoming events | `7a954b9` | `1f5a501` | `7d0721c` |
| Search events | `22213f0` | `f60a712` | `e380fcc` |
| Update event | `d26d427` | `697770e` | `4c29731` |
| Add seats and delete | `21e22ab`, `2c186b5` | `fb7e4fb`, `9fe04c2` | `7f8ed0f` |
| Cancel booking | `4aed573` | `a80ae9a` | `f2f2a4b` |

Run `git log --oneline` to see the full history. Commits written with AI help carry a `Co-authored-by` trailer:

```
Co-authored-by: Claude <noreply@anthropic.com>
```

---

## My AI Usage

### Tools used

- **Claude** (Anthropic), through the claude.ai chat interface. Three sessions, all linked below.

### How I used it

I stayed in charge of the decisions and used Claude as a pair programmer. Due to don't have proper knowledge about MERN stack Technology I use ai for project structure test , code and refactor (code , test generations done by my provided approach)

- **Project structure.** I asked Claude to propose the folder layout and the layered design (routes, controllers, services, models), then I chose what to keep.
- **Tests first.** For each feature I discussed the behavior and edge cases with Claude, and had it write the failing tests (the Red commit). I reviewed the tests before moving on.
- **Implementation.** I asked Claude for the smallest code that makes those tests pass (the Green commit), and ran the tests myself.
- **Refactoring.** I asked Claude for refactors that remove duplication (shared validators, booking rules, response shaping), and ran the full suite after each one.
- **Design choices.** I used Claude to compare options, for example soft delete versus hard delete, how to delete safely using the event code, and how to avoid overselling seats. The final choices were mine.
- **Frontend.** Claude helped with the React pages, components and their tests.
- **Documentation.** Claude helped draft this README from the code and git history.
- **Commits.** Every commit where Claude helped has the `Co-authored-by` trailer.

### Reflection

Working test-first with an AI assistant made me faster, mainly because I could try a design and see the tests fail or pass within minutes. It was most useful for edge cases I would have missed, such as double cancellation, concurrent bookings of the last seat, and rolling back seats when saving a booking fails. The risk is accepting code without understanding it, so I kept a rule of deciding behavior first, reading every generated change, and running the full suite before committing. I also learned that AI output always needs checking, because generated code can look right and still contain small mistakes. I am prepared to explain any part of this codebase in the interview.

### Chat history

The full, unedited history is in the [`prompts/`](prompts/) folder.

- Session 1: https://claude.ai/share/9069edc0-38ac-4550-b066-2d8c27b85912
- Session 2: https://claude.ai/share/c0008f66-125a-44e3-9ab8-ede565dc912a
- Session 3: https://claude.ai/share/0c4f1b0e-8217-42f7-9646-a83500a778d7

---

## Known limitations

- **Password reset is demo-level.** It needs only the account email and does not send a verification email, so it should be replaced by an emailed reset link before real use.
- **No admin sign-up flow.** Admins are created by changing a user's role in the database (see [Creating an admin user](#creating-an-admin-user)).
- **List shows more than upcoming events.** `GET /api/events` returns upcoming, cancelled and completed events (each with a `status`), and the UI shows a badge, so users can also see what has happened. Booking is allowed only for upcoming events.
- **Not deployed.** The app runs locally only.