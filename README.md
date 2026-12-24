# Zimple Backend

The Zimple ERP API, built with NestJS, TypeScript, Sequelize (`sequelize-typescript`) and PostgreSQL. It is a modular monolith (SRD §6.1). Table, column and module names follow the client's reference schema (`gpos4backend_schema_erd`).

## Quick start

```bash
npm install
cp .env.example .env        # set the DB_* values, JWT_SECRET and ENCRYPTION_KEY
npm run db:migrate
npm run db:seed             # loads currencies, permissions and the subscription plans
npm run start:dev
```

- Create the database with **UTF8** encoding. The currency seed contains ₹, which a WIN1252 database rejects.
- Generate the secrets with `openssl rand -base64 48` (for `JWT_SECRET`) and `openssl rand -base64 32` (for `ENCRYPTION_KEY`).
- API: `http://localhost:3000/api/v1`. Swagger UI: `http://localhost:3000/docs`.
- Emails and SMS messages, including OTPs, are **printed to the server log** while `NOTIFICATION_PROVIDER=log`.

## Naming convention (from the client schema)

| Rule | Example |
| --- | --- |
| A Postgres schema per client module (Django app) | `main`, `mastercreations` (later `accounts`, `salesmgmt`, `purchasemgmt`, `inventorymgmt`, `customermgmt`) |
| Tables that belong to a master are prefixed with it | `owner_session`, `owner_verification_code`, `owner_mfa_recovery_code` |
| Master entities end in `_master` | `owner_master`, `business_master`, `role_master` (later `location_master`, `employee_master`) |
| Platform-wide reference data starts with `central_data_` and lives in `main` | `central_data_currency`, `central_data_plan` |
| The tenant is the business; every business-owned table carries `business_id` | `role_master.business_id` |
| Foreign keys are named `<entity>_id` | `owner_id`, `plan_id`, `role_master_id` |
| Masters get a running `<table>_code` integer | `business_master_code` (DB identity), `role_master_code` (per business) |
| Entity-prefixed columns on central data | `plan_code`, `plan_name`, `currency_code`, `permission_module` |
| Code mirrors the tables | `mastercreations.owner_master` → `src/modules/mastercreations/owner-master/OwnerMasterModel` |

Ids stay `uuid` (not the client's BigAutoField), and secrets stay hashed: `password_hash`, not `password`.

## Project structure

```
database/                 sequelize-cli: config.js, migrations/ (createTable per table), seeders/
src/
  main.ts                 bootstrap: prefix, ValidationPipe, CORS, Swagger
  app.module.ts           config, DB, throttler, global JwtAuthGuard + PermissionGuard, error filter
  config/                 app / database / auth config + env validation
  common/
    auth/                 AuthUser (principal owner|employee), @Public, @RequirePermission, @EmployeeAllowed, @RequireBusiness,
                          @IsPassword, BaseSessionService (shared token/session logic)
    models/               BaseModel (global tables), BusinessBaseModel (PK business_id + id)
    utils/                crypto, password, phone, gst (GSTIN/PAN), pagination, business-code (next <table>_code)
    filters/ interceptors/ dto/
  health/                 GET /health
  modules/
    main/                         client module "main": central data
      central-data-plan/          main.central_data_plan; plan selection page
      central-data-permission/    main.central_data_permission; permission catalogue
      central-data-state/         main.central_data_state; GST state codes
      central-data-location-type/ main.central_data_location_type; starter location types
    mastercreations/              client module "mastercreations"
      owner-master/               mastercreations.owner_master; /me profile, passwords, lockout
      business-master/            mastercreations.business_master; registration, picker, switch, setup wizard
      business-subscription/      mastercreations.business_subscription; trial, limits, usage
      role-master/                mastercreations.role_master + role_permission; list/create roles
      owner-authentication/       sign-up, email OTP, login, 2FA login step, forgot/reset password (/auth/*)
      owner-session/              mastercreations.owner_session; refresh, logout, /me/sessions; JwtAuthGuard
      owner-mfa/                  mastercreations.owner_mfa_recovery_code; TOTP setup/enable/disable (/auth/2fa)
      owner-verification-code/    mastercreations.owner_verification_code; issues and verifies OTPs (internal)
      location-type/              mastercreations.location_type; what a location may do
      legal-entity-master/        mastercreations.legal_entity_master; companies with PAN
      gst-registration/           mastercreations.gst_registration; GSTINs (validated) per legal entity
      location-master/            mastercreations.location_master; branches (stores, warehouses, offices)
      employee-master/            mastercreations.employee_master; Employee Creation, lifecycle, exit
      employee-role-scope/        mastercreations.employee_role_scope; role grants + global PermissionGuard
      employee-session/           mastercreations.employee_session; staff sessions (internal)
      employee-authentication/    staff login /auth/employee/*
    accounts/                     client module "accounts"
      financial-year/             accounts.financial_year + financial_period; FY & opening configuration
    notification/                 NotificationProvider interface + log provider (internal)
    lookup/                       sample CRUD module
```

### Module layout

Every module is one flat folder. Each file has one job:

| File | Contains |
| --- | --- |
| `<module>.controller.ts` | HTTP routes only. Each route delegates to the service. |
| `<module>.service.ts` | Business logic and queries |
| `<module>.dto.ts` | Request bodies and queries, validated with `class-validator` |
| `<module>.interface.ts` | Enums, row interfaces (`I<TableName>`), and the result types the service returns |
| `<module>.model.ts` | Sequelize models for the module's tables, using the types from `.interface.ts` |
| `<module>.module.ts` | Nest wiring |

Some modules leave files out:
- A module skips `.dto.ts` when it takes no input (the `central-data-*` modules, `business-subscription`).
- Internal modules (`owner-verification-code`, `employee-session`, `notification`) have no controller.
- Two folders hold a pair of tables that always change together: `role-master` (role_master + role_permission) and `financial-year` (financial_year + financial_period).

Dependencies run one way only, with no cycles:
- Owners: `owner-session` ← `owner-master` ← `business-master` ← `owner-authentication` / `employee-authentication`.
- Setup: `location-type`, `legal-entity-master` ← `gst-registration` ← `location-master` ← `employee-role-scope` ← `employee-master` ← `business-master` (for the setup checklist).

`owner-master` reads the active business with raw SQL rather than importing `business-master`.

### Migrations

There is **one migration file per schema or table**, named `<timestamp>-create-<schema>-<table>.js`. Schema files use `queryInterface.createSchema`. Table files use `queryInterface.createTable({ schema, tableName }, { column: { type, allowNull, defaultValue, references } })`, with one entry per column. Anything a column definition can't express is added in the same transaction:
- `addConstraint`: CHECK lists, composite UNIQUE keys, composite foreign keys.
- `addIndex`: indexes, including partial unique ones (`where`).

Database-side defaults use `Sequelize.literal('gen_random_uuid()')` and `Sequelize.fn('now')`.

| Range | Area |
| --- | --- |
| `…0001xx` | Schemas: `main`, `mastercreations`, `accounts` |
| `…0002xx` | `main.central_data_*` |
| `…0003xx` | `mastercreations.*`: owner, business, subscription, roles, owner session / verification code / MFA, location type |
| `…0004xx` | `mastercreations.*`: legal entity, GST registration, location, employee, employee role scope, employee session |
| `…0005xx` | `accounts.*`: financial year, financial period |

Seeders also have one file per table (`seed-main-central-data-*`).

## Phase 1 user flows

All responses are wrapped as `{ success, data }` or `{ success: false, statusCode, message, details }`. Errors that the frontend needs to branch on carry `details.code`.

| Screen | Endpoint(s) |
| --- | --- |
| Subscription Plan Selection | `GET /central-data/plans` · `GET /central-data/plans/:planCode` (public) |
| Sign Up / Owner Registration | `POST /auth/signup` (`first_name`, `last_name`, `email`, `mobile`, `password`) → the OTP is emailed |
| OTP / Email Verification | `POST /auth/verify-email` (activates the owner and returns tokens) · `POST /auth/resend-otp` |
| Login | `POST /auth/login` → returns `tokens` + `businesses`, or `{ mfa_required, mfa_token }` |
| Two-Factor Authentication | login step: `POST /auth/login/2fa` · setup: `GET /auth/2fa`, `POST /auth/2fa/setup`, `/enable`, `/disable`, `/recovery-codes` |
| Forgot / Reset Password | `POST /auth/forgot-password` (email → code by email, mobile → code by SMS) · `POST /auth/reset-password` |
| Business Registration (minimal) | `POST /business-masters` (creates the business, starts the plan trial, returns tokens bound to the business) |
| Business picker | `GET /business-masters/mine` · `POST /business-masters/switch` |
| User Profile & Account Security | `GET/PATCH /me` (name, WhatsApp, address) · `POST /me/change-password` · `GET /me/sessions` · `DELETE /me/sessions/:id` · `POST /auth/logout`, `/auth/logout-all` |
| Plan & usage | `GET /business-subscription` (requires a business) |
| Roles | `GET /role-masters` · `POST /role-masters` (requires a business) |
| Permission catalogue | `GET /central-data/permissions` |

**Typical sequence:**
1. Select a plan.
2. `signup`, then `verify-email`. This returns tokens with no business yet.
3. `POST /business-masters` with the `plan_code`. This returns tokens bound to the new business.

On later logins, an owner with exactly one business has their tokens bound to it automatically.

**Who logs in:** as in the client model, owners log in through `owner_master` (above) and staff through `employee_master` (Phase 2, below).

## Phase 2 user flows

| Screen | Endpoint(s) | Permission (employees) |
| --- | --- | --- |
| Initial Company Setup Wizard | `GET /business-masters/current/setup-status` (checklist) · `PATCH /business-masters/current` (profile, address, state, policies) · `POST /business-masters/current/complete-setup` (owner only; onboarding → active) | `settings.business.view` / `.edit` |
| Legal Entity / GST Registration | `GET/POST /legal-entity-masters` · `PATCH /legal-entity-masters/:id` · `GET/POST /legal-entity-masters/:id/gst-registrations` · `PATCH /gst-registrations/:id` | `accounts.legal_entity.view` / `.manage` |
| Branch Creation / Setup | `GET/POST /location-types` · `PATCH /location-types/:id` · `GET/POST /location-masters` · `GET/PATCH /location-masters/:id` | `mastercreations.location.view` / `.manage`, `mastercreations.location_type.manage` |
| Financial Year & Opening Configuration | `GET/POST /financial-years` · `GET /financial-years/:id` (with 12 periods) · `PATCH /financial-years/:id/periods/:periodNo` (open / soft_closed / locked) | `accounts.financial_year.view` / `.manage` |
| Employee Creation | `GET/POST /employee-masters` · `GET/PATCH /employee-masters/:id` · `POST /employee-masters/:id/reset-password` · `POST /employee-masters/:id/exit` · `GET/POST /employee-masters/:id/roles` · `DELETE /employee-masters/:id/roles/:scopeId` | `mastercreations.employee.view` / `.manage`, `mastercreations.role.manage` |
| Staff login | `POST /auth/employee/login` (`business_master_code`, `username`, `password`) · `GET /auth/employee/me` · `POST /auth/employee/change-password` · shared `POST /auth/refresh`, `/auth/logout` | own account |
| Reference data | `GET /central-data/states` (public) · `GET /central-data/location-types` | — |

**Wizard order:**
1. Profile (needs a contact, address, city, PIN and state).
2. Legal entity.
3. GSTIN (optional).
4. First location.
5. Financial year.
6. Employees (optional).

`complete-setup` refuses with `SETUP_INCOMPLETE` and lists the missing steps until every required step is done.

**Business rules worth knowing:**
- **GSTIN:** checked for format and check digit. The state comes from its first two digits, and its PAN must match the legal entity's PAN. If the entity has no PAN yet, it takes the GSTIN's.
- **Locations:** a location billing under a GSTIN must be in that GSTIN's state and legal entity. Without a GSTIN, `state_code` is required.
- **Financial years:** 12 months, Indian Apr–Mar by default, with 12 periods generated. Years of the same legal entity can't overlap. `books_begin_date` (opening configuration) must fall inside the year. Only the owner can reopen a locked period.
- **Employees:**
  - Usernames are unique per business.
  - The bank account number is encrypted, and only its last 4 digits are shown.
  - Personal and bank fields are hidden unless the caller is the owner or has `mastercreations.employee.sensitive.view`.
  - A location type's `employee_limit` is enforced.
  - Employees can't change their own roles, reset their own password through the admin route, or exit themselves.
- **Exit / deactivate:** setting `inactive` signs the employee out. `exit` also ends every role grant. Their tokens stop working on the next request.
- **Plan limits:** `users` counts employees who haven't exited, `locations` counts active locations, and `legal_entities` counts active legal entities. Creating past the limit returns 403 `PLAN_LIMIT_REACHED`.

### Access model
- **Owner-only by default:** every route is owner-only unless marked otherwise. An employee token gets 403 `OWNER_ONLY` elsewhere.
- **Opening a route to employees:** `@RequirePermission('code', …)` opens it to employees who hold all the listed codes through a current role grant. Owners always pass. A missing code returns 403 `PERMISSION_DENIED` with `details.missing`.
- **Own-account routes:** `@EmployeeAllowed()` opens a route to any employee, for their own account (for example `/auth/employee/me`).
- **Grant scope and timing:** a grant can be limited to one location and can end on a date (temporary elevation). Location-limited grants currently count business-wide; per-location checks come with POS.

### Security behaviour
- **Tokens:** Access tokens are JWTs (`sub` = owner or employee id, `prn` = principal, `bid` = business) with a 15-minute lifetime, tied to an `owner_session` or `employee_session` row. Logging out, a password reset or an employee exit takes effect on the next request.
- **Refresh tokens:** Refresh tokens are opaque and rotate on every use. Employee refresh tokens start with `e.`. Presenting an already-used refresh token revokes the whole session (theft detection).
- **Passwords:** Passwords are hashed with bcrypt (cost 12). The policy is 8–72 characters with upper and lower case letters, a digit and a symbol.
- **Lockout:** After 5 failed password or 2FA attempts, the account is locked for 15 minutes. Auth routes are also rate-limited per IP.
- **OTPs:** OTPs are 6 digits, valid for 10 minutes, allow 5 attempts each, and can be resent after a 60-second cooldown. Only an HMAC of each code is stored, bound to its purpose and target.
- **2FA secrets:** TOTP secrets are stored encrypted with AES-256-GCM. Recovery codes are single-use and stored as HMACs.
- **Account enumeration:** Forgot-password and resend-OTP never reveal whether an account exists.
- **Security alerts:** A security-alert email is sent when the password changes or is reset, and when 2FA is turned on or off.

## Sales, Purchase & Inventory

Every stock change goes through one posting engine (`inventorymgmt/stock-register/stock-posting.service.ts`):
- **Lots:** a lot (`item_child_barcode`) is one item at one purchase rate / MRP / sale rate / batch / expiry (plus a consignment flag), with a generated child barcode.
- **Writes:** each movement locks the lot's `stock_register` row, applies the negative-stock policy (location, else business; offline bills may be allowed and flagged), and appends a `stock_ledger` row with the running balance.
- **Cancellations** never edit history; they append `reversal` rows.
- **Lot picking:** issues without a scanned lot pick lots by earliest expiry, then oldest (`allocate`).
- **Serial numbers:** serial-tracked items need one serial per unit (`item_serial`).

### Sales & POS (3.x)

| Screen | Endpoint(s) |
| --- | --- |
| 3.01 POS billing (+ split payment, credit, credit-note redemption, discount override, invoice preview, held/pending bills, product & customer search, quick customer add, offline sync) | `POST /sales-registers` · `POST /sales-registers/sync` · `GET /pos/product-search` · `GET /pos/sync-status` · `PUT/GET/DELETE /sales-bill-pendings/:ref` · `GET /customer-masters?search=` · `POST /customer-masters/quick` |
| 3.02 / 3.03 Sales register & invoice details, reprint, payment collection, delivery status, void | `GET /sales-registers` · `GET /sales-registers/:id` · `GET /sales-registers/:id/print?reprint=true` · `POST /sales-registers/:id/payments` · `PATCH /sales-registers/:id/status-control` · `POST /sales-registers/:id/cancel` |
| 3.04 – 3.06 Sales return (return reason, refund method), return register, refund register | `POST /sales-returns` · `GET /sales-returns` · `GET /sales-refunds` · `POST /sales-returns/:id/cancel` |
| 3.04 Sales Return & Credit Note screen | `GET /sales-returns/context` (next return / credit note no, reasons, refund modes, validity) · `GET /sales-returns/invoice-lookup?bill_num=` (Fetch Invoice: returnable qty, HSN / batch, place of supply, GST time limit) · `POST /sales-returns/preview` · `GET /sales-returns/items/scan\|search` · `GET /sales-returns/:id/print`; `refund_method: khata` adjusts the customer's open bills |
| GST e-invoice (IRN) for B2B bills (INV) and credit notes / returns (CRN) | `GET /einvoice/{sales-registers\|sales-returns}/:id/payload` (NIC JSON + validation) · `POST …/:id/generate` · `POST …/:id/cancel` (24 h) · `GET /einvoice/pending` · `GET /einvoice/logs` · `PUT /einvoice/gst-registrations/:id/credentials` · `POST /einvoice/gst-registrations/:id/test`. `EINVOICE_PROVIDER=nic` with NIC client id / secret / public key, else dry run; `EINVOICE_AUTO_GENERATE=true` retries pending every 10 min |
| 3.07 – 3.14 Quotation, sales order, proforma, delivery challan (+ registers, convert) | `/sales-quotations` · `/sales-orders` · `/sales-proformas` · `/sales-delivery-challans` — `POST`, `PUT /:id`, `POST /:id/post`, `POST /:id/convert`, `POST /:id/cancel`; bill any of them with `source_doc_type/source_doc_id` |
| 3.07 / 3.08 Quotation register screen | `GET /sales-quotations?status=open\|expiring_soon\|expired\|converted\|renewed` · `GET /sales-quotations/summary` · `GET /sales-quotations/export` (CSV) · `GET /sales-quotations/register-print` · `GET /sales-quotations/:id/print` · `POST /sales-quotations/:id/renew` |
| 3.07 Quotation entry screen | `GET /sales-quotations/context` (next number, default validity / terms) · `POST /sales-quotations/preview` (live summary, saves nothing) · `GET /sales-quotations/items/search\|scan\|quick-picks` · `POST /sales-quotations/:id/send-whatsapp`; additional discount (`other_discounts`) is spread over the lines before GST, as on the bill |
| 3.15 / 3.16 Sales agents & commission register | `/sales-agent-masters` · `GET /sales-agent-commissions(/summary)` · `POST /sales-agent-commissions/pay` |
| 3.17 Tender reconciliation · 3.20 Counters · 3.21 Shifts / till · Cash drawer | `/counter-masters` · `POST /cashier-shifts` · `POST /cashier-shifts/:id/cash-movements` · `PUT /cashier-shifts/:id/tenders` · `POST /cashier-shifts/:id/close` |
| 3.18 / 3.19 Day-end closing & report | `POST /day-end-closings` · `POST /day-end-closings/:id/reopen` · `GET /day-end-closings/report` |
| 3.22 Credit note / sales adjustment | `/credit-notes` (list, issue, cancel unredeemed) |
| Masters & settings | `/mode-of-payments` · `/sales-types` · `/sales-return-types` · `/sales-settings` (GST-inclusive pricing, discount limits, rounding, credit, shift rule, numbering) |

Rules:
- **Pricing and discounts:** sale rates include GST by default and can't exceed MRP unless allowed. Line or bill discounts above the limit need `salesmgmt.discount.override`.
- **Shifts and day end:** bills need an open shift on the counter. A closed business day blocks bills, returns and shifts.
- **Payments:** only cash can be overpaid (as change). A short payment needs a credit customer within their limit.
- **Returns:** capped by the quantity sold. They clear the bill's credit first, then refund by cash, the original payment mode, bank or a credit note. Damaged returns go to quarantine.
- **Pre-billing documents:** posting a sales order reserves stock. Posting a delivery challan moves stock out, and billing the challan doesn't move it again.

### Purchase (4.x)

| Screen | Endpoint(s) |
| --- | --- |
| 4.01 – 4.09 Invoice, return, PO, GRN (+ registers / details) | `/purchase-invoices` · `/purchase-returns` · `/purchase-orders` · `/purchase-challans` |
| 4.10 Receipt note return | `/purchase-challan-returns` |
| 4.11 Purchase formula | `/purchase-formulas` · `POST /purchase-formulas/preview` (receipts without a sale rate are priced automatically) |
| 4.12 Reorder suggestions | `PUT /item-reorder-levels` · `GET /reorder-suggestions` · `POST /reorder-suggestions/purchase-orders` |
| 4.13 Purchase requisition | `/purchase-requisitions` — submit, approve, reject, convert (draft POs per supplier) |
| 4.14 Supplier quotation comparison | `/supplier-quotations` · `GET /supplier-quotations/compare` · `POST /supplier-quotations/:id/select` |
| 4.15 Approval queue | `/purchase-approval-rules` · `GET/POST /purchase-approvals` · `POST /purchase-approvals/:id/approve|reject` (PO / invoice posting is blocked with `APPROVAL_REQUIRED` until approved) |
| 4.16 Price history | `GET /purchase-price-history(/summary)` |
| 4.17 Supplier statement reconciliation | `/supplier-payments` (allocations, outstanding) · `GET /supplier-statements/:supplierId` · `POST /supplier-statements/:supplierId/reconciliations` · `/supplier-reconciliations` |
| Community bill sharing | `POST /community-bills` (seller: code / QR) · `GET /community-bills/:code/preview` (buyer: supplier + product matching, unmatched lines, discrepancies, duplicate warning) · `POST /community-bills/:code/import` · `DELETE /community-bills/:code` |

### Inventory & products (5.x)

| Screen | Endpoint(s) |
| --- | --- |
| 5.01 – 5.08 Item list, simple / hybrid mother–child, master–slave clubs, details | `/item-masters` · `POST /item-masters/:id/variants` · `GET /item-masters/:id/structure` · `PUT /item-clubs/:masterId/members` · `GET /item-clubs` |
| 5.09 – 5.11 Bulk import / edit, common product pool | `POST /item-bulk/import` (dry_run) · `PATCH /item-bulk` · `GET /product-pool` · `POST /product-pool/import` · `POST /product-pool/contribute` |
| 5.12 – 5.14 Barcodes, label designer, printing | `POST /item-masters/:id/barcodes` · `/barcode-label-templates` · `POST /barcode-label-templates/:id/render` · `/price-tags-printings` |
| 5.15 – 5.18, 5.22 / 5.23 Opening stock, stock register, item ledger, adjustment, stock count & variance | `/opening-stocks` · `GET /stock-registers(/items)` · `GET /stock-ledgers` · `/stock-manipulations` · `/physical-stock-takings` |
| 5.19 – 5.21 Stock transfer, register, receipt | `/stock-transfers` — dispatch, receive (shortages), cancel |
| 5.24 Production voucher (BOM) | `/item-boms` · `/production-vouchers` |
| 5.25 – 5.28 Consumption, wastage, theft/shortage, material issue/receipt | `/stock-vouchers` (`voucher_type`) |
| 5.29 Stock valuation | `GET /stock-valuation?method=lot|weighted_average|fifo&as_of=` |
| 5.30 / 5.31 Batch-expiry and serial tracking | `GET /stock-registers?expiring_before=` · `GET /item-serials` · `GET /item-serials/:serialNo` |
| 5.32 Warehouse / bins | `/bin-locations` · `/item-bin-assignments` |
| 5.33 Damaged / quarantine stock | `/stock-quarantines` — release, write-off |
| 5.34 Reservation & availability | `/stock-reservations` · `GET /stock-availability` |
| 5.35 Consignment stock | purchase lines `is_consignment: true` · `GET /consignment-stock` |

New businesses get payment modes, sales types, return reasons and sales settings at registration. Older businesses are filled in by the idempotent seeder `20261203000500-backfill-business-defaults`.

## Data model

| Table | Holds |
| --- | --- |
| `main.central_data_currency` | ISO currencies (seeded) |
| `main.central_data_permission` | Catalogue of actions a role can be allowed (seeded) |
| `main.central_data_plan` | Subscription plans and limits (seeded; **prices and limits are placeholders**) |
| `mastercreations.owner_master` | A business owner and their login |
| `mastercreations.business_master` | A business (the tenant), with `owner_id` and `business_master_code` |
| `mastercreations.business_subscription` | A business's plan; one live row per business |
| `mastercreations.role_master` / `role_permission` | Staff roles per business with POS limits / their permissions |
| `mastercreations.owner_session` | One signed-in device of an owner |
| `mastercreations.owner_verification_code` | One-time codes for verification and password reset |
| `mastercreations.owner_mfa_recovery_code` | Single-use 2FA backup codes |
| `main.central_data_state` | GST state / UT codes (seeded) |
| `main.central_data_location_type` | Starter location types copied into each new business (seeded) |
| `mastercreations.location_type` | What a location may do (sell, buy, stock, produce) and its staff limit |
| `mastercreations.legal_entity_master` | A company with its own books and PAN |
| `mastercreations.gst_registration` | One GSTIN per state per legal entity |
| `mastercreations.location_master` | A store, warehouse or office (branch) |
| `mastercreations.employee_master` | A staff member and their login |
| `mastercreations.employee_role_scope` | Role granted to an employee, optionally at one location / until a date |
| `mastercreations.employee_session` | One signed-in device of an employee |
| `accounts.financial_year` / `financial_period` | Financial year per legal entity / its 12 lockable months |

### Business isolation
Business-owned tables extend `BusinessBaseModel`, whose primary key is `(business_id, id)`. Use `findOne({ where: { business_id, id } })` and never `findByPk`. Read the business only from the token (`@RequireBusiness()` + `BusinessAuthUser`), never from the request body. Child tables reference parents through `(business_id, fk)` composite foreign keys, so the database itself rejects cross-business links.

### Running codes
`business_master_code` is a database identity. Per-business codes (such as `role_master_code`) come from `nextBusinessCode(sequelize, transaction, '<schema>.<table>', '<table>_code', businessId)`. It locks the business row, so concurrent creates get consecutive numbers. Each table also has a `UNIQUE (business_id, <table>_code)` constraint.

### Plan limits
Call `BusinessSubscriptionService.assertWithinLimit(businessId, 'users' | 'locations' | 'legal_entities', 1, transaction)` before creating a limited resource. Feature modules register their usage counter with `registerUsageCounter()` in `onModuleInit`: `employee_master` registers `users`, `location_master` registers `locations`, and `legal_entity_master` registers `legal_entities`.

## Adding a feature module

1. Pick the client module the table belongs to (for example `mastercreations` for `location_master`). Create `src/modules/<client-module>/<table-name>/` with `<table-name>.*.ts` files.
2. Put the row interface in `<table-name>.interface.ts`. Make the model extend `BusinessBaseModel` (for business data) or `BaseModel` (for global data).
3. Add one migration per new table with `npm run migration:create -- create-<schema>-<table>`. Write it with `queryInterface.createTable`, listing every column (copy an existing table migration as the template).
4. Register the module in the client module's aggregator (for example `mastercreations.module.ts`).

Routes require an owner token by default. Mark public routes with `@Public()`. Open business data to staff with `@RequirePermission('<code>')`, and add any new code to the permission seeder.

## Scripts

| Script | Purpose |
| --- | --- |
| `start:dev` | Runs the app in watch mode |
| `build` / `start:prod` | Compiles to `dist/` and runs the compiled app |
| `db:migrate` / `db:migrate:undo` / `db:migrate:undo:all` | Applies migrations / rolls back the last one / rolls back all |
| `db:seed` / `db:seed:undo` | Runs all seeders / undoes them |
| `migration:create -- <name>` / `seed:create -- <name>` | Creates a new migration / seeder file |
