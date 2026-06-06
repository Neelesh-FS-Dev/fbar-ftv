# 🍸 F Bar by FTV — Pune

Full-stack web application for **F Bar by FTV**, a premium FTV-branded bar in Koregaon Park, Pune.

Two entry points power the experience:

1. **Scan a table QR** → in-venue ordering, waiter calls, live order status
2. **Visit the website** → discover events, book tickets, reserve tables, earn FTV Coins

---

## 🧱 Tech Stack

| Layer        | Tech                                                            |
| ------------ | -------------------------------------------------------------- |
| Frontend     | React 19 · TypeScript · Vite · Tailwind v4 · Framer Motion     |
| Backend      | Node.js · Express · TypeScript                                  |
| Database     | PostgreSQL · Prisma ORM                                         |
| Cache / OTP  | Redis (in-memory fallback in dev)                              |
| Auth         | JWT (access + refresh) · OTP via Twilio SMS/WhatsApp           |
| Payments     | Razorpay (mock gateway in dev)                                 |
| Realtime     | Socket.io                                                       |
| Files        | Cloudinary                                                      |
| Tickets / QR | qrcode · signed-JWT QR codes · PDF tickets (pdfkit)           |
| Notifications| Nodemailer (email) · Twilio WhatsApp                           |
| Charts       | Recharts                                                        |
| PWA          | Web manifest + service worker                                  |

---

## 📁 Structure

```
fbar-ftv/
├── client/            # React + Vite frontend
│   └── src/
│       ├── pages/     # Home, Events, EventDetail, BookingFlow, Reserve, Menu, Loyalty, Staff, Admin, TableEntry
│       ├── components/ # Layout, EventCard, LoginModal, FtvLogo, ui primitives
│       ├── store/     # zustand stores (auth, cart, table)
│       └── lib/       # api client, socket, razorpay, formatters, types
├── server/            # Express API
│   ├── prisma/        # schema.prisma + seed.ts
│   └── src/
│       ├── routes/    # auth, events, menu, bookings, reservations, payments, orders, requests, tickets, table, loyalty, admin
│       ├── services/  # otp, payment, ticket, notification, loyalty, templates
│       ├── middleware/ # auth (roles), validate (zod), error
│       ├── sockets/   # Socket.io hub + typed emitters
│       └── config/    # env, prisma, redis, cloudinary
├── docker-compose.yml # Postgres + Redis
└── package.json       # root dev scripts (concurrently)
```

---

## 🚀 Quick Start

### 1. Prerequisites
- Node.js 20+
- Docker (for Postgres + Redis) **or** a local Postgres instance

### 2. Install dependencies
```bash
npm run install:all      # installs root, server, and client deps
```

### 3. Start Postgres + Redis
```bash
npm run db:up            # docker compose up -d  (Postgres :5432, Redis :6379)
```

### 4. Configure environment
```bash
cp server/.env.example server/.env
```
The defaults work out of the box with the Docker DB. **In dev, no external API keys are required:**
- **OTP** → printed to the console; the dev OTP is `000000`
- **Payments** → a mock Razorpay gateway auto-confirms
- **Cloudinary / SMTP / Twilio** → safely no-op (logged to console)

Add real keys when you're ready to go live.

### 5. Create the schema + seed demo data
```bash
npm run db:setup         # prisma db push + seed
```

### 6. Run everything
```bash
npm run dev              # API on :4000, web on :5173
```
Open **http://localhost:5173**

---

## 🔑 Demo Logins (after seeding)

Login uses phone + OTP. In dev the OTP is always **`000000`**.

| Role       | Phone           |
| ---------- | --------------- |
| Admin      | `+919000000001` |
| Manager    | `+919000000002` |
| Waiter     | `+919000000003` |
| Bartender  | `+919000000004` |
| Bouncer    | `+919000000005` |
| Customer (Gold) | `+919000000006` |

- **Admin panel:** `/admin` · **Staff panel:** `/staff`
- **Table QR entry:** `/t/T1` (simulates scanning table T1)

---

## ✨ Feature Map

**Events & Ticketing** — discovery with filters, full event detail, 4-step booking (tickets → details → payment → confirmation with confetti), per-ticket signed-QR codes, PDF download, WhatsApp/email delivery, live seat counts via Socket.io, promo codes, loyalty redemption, VIP tables.

**Bouncer check-in** — camera QR scanning (BarcodeDetector) or manual token, offline-capable JWT validation, single-use enforcement, live check-in feed to admin.

**Reservations** — 30-day date picker, time slots, party size, occasion, add-ons, availability by table type, weekend deposit via Razorpay, WhatsApp/email confirmation.

**In-venue** — QR table entry, dark-luxury menu with search/filters, happy-hour pricing, cart + split bill + ordering, live order status (Received → Preparing → Ready → Served), table requests (waiter/bill/refills/song request).

**Loyalty** — FTV Coins earn/redeem, Bronze→Platinum tiers with bonuses, referral codes, progress tracking, transaction history.

**Staff** — waiter request feed, bartender order queue with 86-ing, bouncer scanner.

**Admin** — live dashboard, event CRUD with sales/check-in tracking + CSV export + reminders, menu management, reservations approval, analytics (revenue/top-items/peak-hours/loyalty via Recharts), CRM with segments + WhatsApp/email broadcast + coin adjustments.

---

## 📡 API Overview

All routes are under `/api`. Highlights:

```
Auth        POST /auth/send-otp · /auth/verify-otp · /auth/refresh · GET /auth/me
Events      GET  /events · /events/featured · /events/:id · /events/:id/availability
Menu        GET  /menu · /menu/specials   (admin CRUD under /menu/*)
Bookings    POST /bookings/event · /bookings/event/validate-promo · /bookings/event/:id/cancel
Reservations POST /reservations · GET /reservations/availability · /reservations/my
Payments    POST /payments/create · /payments/verify · /payments/refund · /payments/webhook
In-venue    POST /orders · /requests/{waiter,bill,custom} · /tickets/scan
Tickets     GET  /tickets/:id/qr · /tickets/:id/pdf
Loyalty     GET  /loyalty/profile · /loyalty/history · POST /loyalty/redeem
Admin       /admin/dashboard · /admin/events · /admin/analytics/* · /admin/crm/* · …
```

### Socket.io events
`event:tickets_update` · `order:placed` · `order:status_update` · `request:new` · `ticket:scanned` · `table:status_change`

---

## 🛠️ Useful Scripts

| Command | Description |
| ------- | ----------- |
| `npm run dev` | Run API + web together |
| `npm run dev:api` / `dev:web` | Run one side |
| `npm run db:up` / `db:down` | Start/stop Postgres + Redis |
| `npm run db:setup` | Push schema + seed |
| `npm run seed` | Re-seed demo data |
| `npm run build` | Build both packages |
| `npm run prisma:studio --prefix server` | Open Prisma Studio |

---

## 🎨 Design

Dark-luxury theme — black `#0A0A0A`, deep red `#8B0000`, gold `#C8A96E`. Playfair Display headings + Inter body. Mobile-first with a bottom nav, Framer Motion page transitions, and confetti on successful bookings. Installable as a PWA.

---

## 📌 Notes & Next Steps

- Dev runs fully offline with mock OTP/payments — wire real Twilio, Razorpay, Cloudinary and SMTP keys in `server/.env` for production.
- The frontend bundle is currently single-chunk; add route-level `React.lazy` code-splitting before production for a smaller initial load.
- The Razorpay webhook (`/api/payments/webhook`) is implemented for server-side capture confirmation; point your Razorpay dashboard at it in production.
