# REQORA Implementation Tracker

Statuses: **Written** = code exists and passes syntax/import checks only. **Tested** = actually executed. Nothing is marked Tested because the sandbox had no network (no npm install, no MongoDB). Frontend parse + local import resolution was verified with esbuild; backend with `node --check`.

| # | Requirement | Frontend | Backend | Status | Notes |
|---|---|---|---|---|---|
| 1 | Public site: home, products, product detail, search/filter/sort/pagination, how it works, community requests | Written | Written | Written | Home ladder graphic is illustrative sample content |
| 2 | Auth: register (buyer/seller/supplier), login, JWT, bcrypt, rate limiting, profile, change password | Written | Written | Written | Admin cannot be self-registered. No forgot-password/OTP |
| 3 | Role-based routes + backend authorization + ownership checks | Written | Written | Written | |
| 4 | Buyer: create request (+image), list, detail, cancel, compare offers, accept/decline | Written | Written | Written | Edit-request API exists, no UI |
| 5 | Offer acceptance -> order creation (atomic claims, stock reserve, rollback) | Written | Written | Written | Not using Mongo transactions |
| 6 | Seller: products CRUD, stock, low-stock flag, request feed, offers (create/edit/withdraw), orders | Written | Written | Written | |
| 7 | Order status workflow, buyer cancel/complete, manual payment status | Written | Written | Written | |
| 8 | Escalation to suppliers, supplier offers, seller selects supplier, supplier fulfilment updates | Written | Written | Written | After selection the seller submits their own buyer offer |
| 9 | Admin: stats, users (verify/suspend), products (suspend), categories CRUD, requests, offers, orders, settings, audit log | Written | Written | Written | Audit log has API only, no page |
| 10 | Notifications (in-app, polled) | Written | Written | Written | |
| 11 | Seed data + Windows setup docs | - | Written | Written | |
| 12 | Automated tests | - | Written | **Not run** | Integration tests need running API + DB |
| 13 | Socket.IO chat | - | - | Deferred | Out of current scope |
| 14 | Reviews, returns, invoices, forgot-password, OTP | - | - | Deferred | |
| 15 | AI / FastAPI / embeddings / vector search | - | - | Deferred (by request) | |

Verified progress: 0 items runtime-tested; 11 of 15 items written. Treat this as a first-run candidate that needs a smoke test.
