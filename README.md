# REQORA

A demand-driven e-commerce and smart sourcing platform. Buyers post product requests, independent sellers respond with offers, buyers accept one and an order is created. If no seller can supply a request, the seller escalates it and suppliers submit sourcing offers.

**Stack:** React + Vite + Tailwind CSS, Node.js + Express, MongoDB + Mongoose, JWT auth.

> **Verification status (read this):** the code was written in a sandbox with no network access, so `npm install` could not be run there. The backend files pass `node --check`, and every client file parses and resolves its local imports under esbuild. The full app has **not** been started, built with Vite, or run against MongoDB. Expect to fix a few small issues on first run. See `IMPLEMENTATION_TRACKER.md`.

## What works (by design)

Buyer, seller, supplier and admin dashboards; the request -> offer -> accept -> order -> fulfilment workflow; supplier escalation; product catalog with stock; notifications (in-app, refreshed every 30 seconds); admin management. See the tracker for the exact list.

## Windows setup (PowerShell)

Prerequisites: [Node.js 20 or 22 LTS](https://nodejs.org), and MongoDB (either [MongoDB Community Server](https://www.mongodb.com/try/download/community) running locally, or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster).

```powershell
cd REQORA

# 1. Install everything (root, server, client)
npm run install:all

# 2. Configure environment files
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
notepad server\.env        # set MONGODB_URI and JWT_SECRET

# 3. Load demo data
npm run seed:reset

# 4. Run API (port 5000) and client (port 5173) together
npm run dev
```

Open http://localhost:5173.

Generate a JWT secret in PowerShell:
```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### MongoDB options
- **Local:** `MONGODB_URI=mongodb://127.0.0.1:27017/reqora` (start the "MongoDB" Windows service).
- **Atlas:** create a cluster, add a database user, allow your IP under Network Access, then use the `mongodb+srv://...` string from "Connect > Drivers" and put `/reqora` before the `?`.

## Demo accounts (development only, created by the seed script)

| Role | Email | Password |
|---|---|---|
| Admin | admin@reqora.test | Admin@12345 (from `ADMIN_EMAIL` / `ADMIN_PASSWORD`) |
| Buyers | buyer1@reqora.test, buyer2@reqora.test | Demo@12345 |
| Sellers | seller1@reqora.test, seller2@reqora.test, seller3@reqora.test | Demo@12345 |
| Suppliers | supplier1@reqora.test, supplier2@reqora.test | Demo@12345 |

`npm run seed` only seeds an empty database. `npm run seed:reset` wipes REQORA collections first and refuses to run when `NODE_ENV=production`. Change the admin password before any real deployment.

## Demo script (5 minutes)

1. Log in as `buyer1` and open **My requests** -> "Dell laptop..." to see two offers; compare and accept one (enter an address). An order is created.
2. Log in as `seller1`, open **Orders**, move the order Confirmed -> Processing -> Shipped -> Delivered, and mark payment as paid.
3. As `buyer1`, open the order and press **Confirm I received it**.
4. Log in as `seller2`, open **Supplier sourcing** -> "Commercial espresso machine" and select a supplier offer, then submit your own offer to the buyer.
5. Log in as `supplier1` -> **My offers** to see fulfilment controls once selected.
6. Log in as `admin` to suspend users/products, manage categories and settings.

## Tests

`server/tests/workflow.test.js` runs end-to-end and permission checks against a **running** API and a freshly seeded database:
```powershell
npm run seed:reset
npm run dev:server        # terminal 1
npm test                  # terminal 2
```
If the API is not reachable the tests are skipped. They have **not** been executed yet.

## Structure

```
client/   React app (pages/, components/, context/, lib/)
server/   Express API (routes/, models/, middleware/, utils/, seed.js, tests/)
shared/ scripts/ docs/   reserved for future use / extra docs
```

## Key design decisions and limitations

- **Offer acceptance** uses atomic conditional updates with rollback, not MongoDB multi-document transactions, so it works on a standalone local MongoDB. On an Atlas replica set you could wrap it in a transaction for stronger guarantees.
- **Payments:** no gateway. Sellers record payment as awaiting / paid / refunded manually. The UI says so.
- **Notifications:** stored in the database and polled every 30 seconds. No Socket.IO chat, email or SMS.
- **Seller/supplier verification** is off by default (new accounts are active). Turn it on in Admin -> Settings to make them `pending` until verified.
- **Matching** of requests to sellers is rule-based (sellers with an active product in the same category are notified). No AI/embedding features are included; the code is structured so a matching service can be added later.
- **Uploads** are stored on local disk in `server/uploads` (JPG/PNG/WebP, 3 MB). Use object storage for production.
- Not implemented: forgot-password/OTP, reviews, chat, returns, invoices, refresh tokens, pagination on a few small lists (categories, notifications capped at 50).

## API overview

All under `/api`. `POST /auth/register|login`, `GET /auth/me`; `GET /categories`, `GET /products`, product CRUD for sellers; `/requests` (create, mine, feed, detail, cancel, escalate, offers, sourcing-offers); `/offers/:id/accept|reject|withdraw`; `/sourcing-offers/:id/select|reject|withdraw|fulfillment`; `/orders` (list, detail, status, payment, cancel, complete); `/notifications`; `/dashboard`; `/admin/*`; `/public/*`; `/health`.
