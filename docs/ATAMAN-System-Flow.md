# ATAMAN — System Flow & Feature Documentation

**ATAMAN: Samar Reforestation & Native Tree Stewardship Web Portal**
*"Tanom. Ataman. Padayon."* (Plant. Care. Continue.)

Coverage area: Catbalogan City, Samar
Document date: November 29, 2026

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Users and Roles](#2-users-and-roles)
3. [System Architecture](#3-system-architecture)
4. [Site Map](#4-site-map)
5. [Authentication Flow](#5-authentication-flow)
6. [Core Business Flow: The Tree Adoption Lifecycle](#6-core-business-flow-the-tree-adoption-lifecycle)
7. [Status Reference](#7-status-reference)
8. [Public Website Features](#8-public-website-features)
9. [Adopter Portal Features](#9-adopter-portal-features)
10. [Caretaker Portal Features](#10-caretaker-portal-features)
11. [Admin Console Features](#11-admin-console-features)
12. [Supporting Flows](#12-supporting-flows)
13. [Data Model](#13-data-model)
14. [Offline and Mobile (PWA)](#14-offline-and-mobile-pwa)
15. [Running the System Locally](#15-running-the-system-locally)
16. [Default Accounts](#16-default-accounts)
17. [Known Issues and Recommendations](#17-known-issues-and-recommendations)

---

## 1. System Overview

ATAMAN is a web-based tree management and monitoring system for a native-tree reforestation program in Samar. It connects three groups of people:

- **Adopters** (citizens, families, companies, foundations) who fund native trees at **₱50 per tree**.
- **Caretakers** (field stewards) who claim, plant, monitor and maintain the adopted trees.
- **The Administrator** who manages the tree inventory, accounts, funds, reports and the public website.

The system's central idea is **accountable stewardship**: an adopter's money is held until a caretaker has shown **30 days of documented care** (monitoring records, measurements and photo evidence). Only then is the caretaker paid through **GCash**.

### Goals of the system

| Goal | How ATAMAN supports it |
|---|---|
| Encourage tree adoption | Public portal, simple sign-up, ₱50/tree pricing, adoption certificate |
| Make sure adopted trees are actually cared for | Caretaker claim → adopter approval → 30-day performance window |
| Transparency for sponsors | Real-time health history, evidence photos, GPS map location, payment receipts |
| Fair pay for caretakers | Escrow-held funds released by GCash after verified care |
| Program monitoring | Analytics, impact dashboard, downloadable reports, audit logs |

---

## 2. Users and Roles

| Role | Description | How the account is created | Home page after login |
|---|---|---|---|
| **Visitor** | Anyone browsing the public website | No account needed | `index.html` |
| **Adopter** | Sponsors/funds native trees | **Self-registration** at `register-adopter.html`, or added by the Admin | `adopter-dashboard.html` |
| **Caretaker** | Field steward who plants and looks after trees | **Admin only**: `register-caretaker.html` (admin-protected) or Admin → Caretakers / Users | `caretaker-dashboard.html` |
| **Administrator** | Runs the entire program | Built-in system account | `dashboard.html` |

### What each role can do

| Capability | Visitor | Adopter | Caretaker | Admin |
|---|:-:|:-:|:-:|:-:|
| View public site, tree gallery, public map | ✅ | ✅ | ✅ | ✅ |
| Register an account | Adopter only | — | — | Any role |
| Adopt (fund) trees | — | ✅ | — | ✅ (on behalf of adopters) |
| Claim floating trees | — | — | ✅ | — |
| Approve a caretaker for own trees | — | ✅ | — | — |
| Assign a caretaker directly | — | — | — | ✅ |
| Record monitoring / log maintenance | — | — | ✅ | ✅ |
| Pay / release caretaker payout | — | ✅ (direct GCash + receipt) | — | ✅ (release with GCash ref) |
| Manage species & sapling inventory | — | — | — | ✅ |
| Manage users, content, reports, logs | — | — | — | ✅ |

---

## 3. System Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         USER'S BROWSER / PHONE                       │
│                                                                     │
│   HTML pages + CSS + JavaScript (one .html/.css/.js set per page)   │
│                                                                     │
│   ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐  │
│   │ ATAMAN-init.js   │  │ firebase-config  │  │ realtime-admin   │  │
│   │ seeds defaults,  │  │ .js — auth, data │  │ .js — live admin │  │
│   │ clean-slate,     │  │ service, page    │  │ updates          │  │
│   │ session reset    │  │ guard, cache     │  │                  │  │
│   └──────────────────┘  └──────────────────┘  └──────────────────┘  │
│                                                                     │
│   localStorage cache (ATAMAN_trees_cache, ATAMAN_current_user, …)   │
│   Service Worker (sw.js) — offline cache, offline.html fallback     │
└───────────────────────────────┬─────────────────────────────────────┘
                                │  HTTPS
                                ▼
┌─────────────────────────────────────────────────────────────────────┐
│                         FIREBASE (Google Cloud)                      │
│   • Firebase Authentication — email/password login                  │
│   • Cloud Firestore — users, adopters, caretakers, trees,           │
│     notifications, system_logs, monitoring_logs                     │
│   • Firebase Storage — photos and receipts                          │
│   • Firebase Hosting (firebase.json) / Netlify (netlify.toml)       │
└─────────────────────────────────────────────────────────────────────┘
```

**Technology stack**

| Layer | Technology |
|---|---|
| Front end | Plain HTML5, CSS3, JavaScript (no framework) |
| Back end | Firebase (Auth, Firestore, Storage), SDK v10.12 compat |
| Maps | Interactive GIS map with latitude/longitude per tree |
| Hosting | Firebase Hosting or Netlify (static site) |
| Mobile | Progressive Web App: installable, works offline |
| Payments | GCash (manual transfer, recorded with reference number / receipt screenshot) |

---

## 4. Site Map

```
splash.html ──► index.html (Public Portal)
                   │
                   ├── login.html ───────────────┬──► dashboard.html            (Admin)
                   │                             ├──► caretaker-dashboard.html  (Caretaker)
                   │                             └──► adopter-dashboard.html    (Adopter)
                   └── register-adopter.html

ADMIN CONSOLE                     CARETAKER PORTAL                 ADOPTER PORTAL
├─ dashboard.html                 ├─ caretaker-dashboard.html      └─ adopter-dashboard.html
├─ admin-trees.html               ├─ my-trees.html                     (adopt, approve, track,
├─ admin-tree-map.html            └─ caretaker-tree-map.html            evaluate & pay)
├─ admin-users.html
├─ admin-adopters.html
├─ admin-caretakers.html
├─ register-caretaker.html
├─ admin-analytics.html
├─ admin-reports.html
├─ admin-impact.html
├─ admin-content.html
├─ admin-notifications.html
├─ admin-system-logs.html
└─ admin-settings.html

SYSTEM PAGES: offline.html (no connection), manifest.json, sw.js
```

---

## 5. Authentication Flow

### 5.1 Login

```
User opens login.html
      │
      ▼
Enter USERNAME or EMAIL + PASSWORD  (options: Remember Me, Forgot Password)
      │
      ▼
Firebase Authentication verifies the credentials
      │
   ┌──┴───────────────┐
 Failed            Success
   │                  │
   ▼                  ▼
Error message     Load user profile → read ROLE
(attempt logged)      │
          ┌───────────┼──────────────┐
        admin     caretaker        adopter
          ▼           ▼               ▼
  dashboard.html  caretaker-     adopter-
                  dashboard.html dashboard.html
```

- If login was reached through `login.html?redirect=<page>`, the user is sent back to that page after login.
- The session is saved in the browser (`ATAMAN_logged_in`, `ATAMAN_user_role`, `ATAMAN_current_user`, …).
- **Logout** clears these values and returns the user to the login/home page.

### 5.2 Page access guard

Every protected page runs a guard (`firebase-config.js`) before loading:

| Situation | Result |
|---|---|
| Public page (`index`, `login`, `splash`, `register-adopter`) | Always allowed |
| Not logged in, protected page | Redirect to `login.html?redirect=<page>` |
| Adopter or Caretaker opens an admin page | Redirect to their own dashboard |
| Non-admin opens `register-caretaker.html` | Redirect to `login.html` |
| Admin opens an admin page | Allowed |

### 5.3 Adopter self-registration

```
index.html ──► "Adopt / Register" ──► register-adopter.html
      │
      ▼
Fill in: Full Name, Username, Password, Confirm Password
      │
      ▼
Validation (required fields, password match, simple challenge)
      │
      ▼
Firebase Auth account created + records saved to `users` and `adopters`
(role = adopter, status = Active)
      │
      ▼
Redirect to adopter dashboard / login
```

### 5.4 Caretaker registration (Admin only)

```
Admin ──► Admin → Caretakers "Add Caretaker"  or  register-caretaker.html
      │
      ▼
Fill in: Complete Name, Email Address, Role, Create Password, Confirm Password
      │
      ▼
Account created in Firebase Auth (secondary auth, so the admin stays logged in)
+ saved to `users` and `caretakers` (role = caretaker)
      │
      ▼
Admin gives the credentials to the caretaker
```

---

## 6. Core Business Flow: The Tree Adoption Lifecycle

This is the main process of the system. A tree batch moves through five stages.

### 6.1 Overview diagram

```
   STAGE 1               STAGE 2                 STAGE 3                 STAGE 4                 STAGE 5
   INVENTORY             ADOPTION                CLAIM                   APPROVAL & CARE         PAYOUT
 ┌───────────┐        ┌────────────┐         ┌─────────────┐         ┌───────────────┐       ┌──────────────┐
 │  ADMIN    │        │  ADOPTER   │         │  CARETAKER  │         │ ADOPTER  then │       │ ADOPTER or   │
 │ adds      │──────► │ adopts N   │───────► │ claims the  │───────► │ CARETAKER     │─────► │ ADMIN pays   │
 │ species & │        │ trees      │         │ floating    │         │ approve, then │       │ caretaker by │
 │ saplings  │        │ ₱50 × N    │         │ trees, sets │         │ 30 days of    │       │ GCash        │
 │           │        │            │         │ plot & GPS  │         │ monitoring    │       │              │
 └───────────┘        └────────────┘         └─────────────┘         └───────────────┘       └──────────────┘
  Available            awaiting_claim         pending_approval        approved / assigned      Released
                       "Floating"                                     30-day window
  Funds: —             Held in Escrow         Held in Escrow          Held in Escrow           Released to
                       (by Admin)             (Pending Approval)      (30-Day Window)          Caretaker
```

### 6.2 Stage 1: Admin builds the tree inventory

**Page:** `admin-trees.html` · **Function:** `saveTree()` (`admin-trees.js`)

1. Admin clicks **Add Tree / Sapling**.
2. Fills in:
   - Name of Sapling, Native Species, Scientific/Botanical Name, Sapling Type
   - Total Number of Saplings, Age of the Sapling, Height, Planting Date
   - Barangay, Municipality, Province, Plot / Book Reference, Project
   - Latitude / Longitude (GIS position), Health Status, Availability/Status
   - Sapling ID is **auto-generated**
3. Saves the record to the `trees` collection.
4. The species now appears in the adopter's **Adopt a Tree** list.

The admin can also register **Existing Trees** (already-growing trees with a unique ID and life stage), edit records, archive a tree (with a reason) and export tree data.

**Native species in the system** include Narra, Molave, Yakal, Kamagong, Tanguile, White Lauan, Red Lauan, Banaba, Supa, Mahogany, Teak, Acacia, Ipil-ipil, Langka and Bamboo.

### 6.3 Stage 2: Adopter adopts trees

**Page:** `adopter-dashboard.html` · **Function:** `openAdoptTreeModal()`

```
Adopter clicks "Adopt a Tree"
      │
      ▼
Choose species (only those added by Admin) ──► choose quantity ──► choose location/barangay
      │
      ▼
Contribution computed: ₱50 × quantity
      │
      ▼
Confirm adoption
      │
      ▼
Tree record updated:
   adopter / adopterId / adopterEmail = this adopter
   takenCount += quantity
   status        = floating-awaiting-caretaker
   approvalStatus = awaiting_claim
   fundState     = "Funded (GCash Escrow Held by Admin)"
   payoutStatus  = "Held in Escrow"
```

The tree is now **"floating"**: funded, but with no caretaker or final planting location yet.

### 6.4 Stage 3: Caretaker claims floating trees

**Page:** `caretaker-dashboard.html` · **Functions:** `openClaimConfirmModal()`, `executeClaimTree()`

```
Caretaker sees list of floating (awaiting_claim) trees
      │
      ▼
Clicks "Claim" ──► "Confirm Tree Stewardship Claim" dialog
      │
      ▼
Chooses: quantity to claim (all or part), barangay, plot
      │  → GPS coordinates resolved for the chosen barangay/plot
      ▼
Confirm claim
      │
      ▼
Claim record created:
   caretaker / caretakerId = this caretaker
   barangay, plot, location = chosen values
   approvalStatus = pending_approval
   state          = pending-adopter-approval
   fundState      = "Funded (Pending Adopter Approval)"
```

**Partial claims:** if a caretaker claims only part of a batch (e.g. 30 of 100), the remaining 70 stay floating for other caretakers. One batch can therefore have several claims from different caretakers.

### 6.5 Stage 4a: Adopter approves the caretaker

**Page:** `adopter-dashboard.html` · **Function:** `openApproveCaretakerModal()`

```
Adopter sees "Approve Caretaker Stewardship" for the pending claim
      │
      ▼
Reviews: caretaker name, number of trees, location, escrow amount (₱50 × trees),
         payout terms ("after 30 days of documented care, ₱X will be disbursed to
         the caretaker's GCash")
      │
      ▼
Approve
      │
      ▼
approvalStatus = approved      state  = active
status         = healthy       approvedAt = now   (30-day clock starts)
fundState      = "Funded (30-Day Performance Window)"
payoutStatus   = "Held in Escrow (30-Day Window Active)"
performanceStatus = in_evaluation
```

**Alternative (Admin assignment):** In `admin-caretakers.html` → **Assign Caretaker to Adopted Tree**, the admin can assign a caretaker directly. This sets `caretakerStatus = assigned` and `fundState = "Held by Admin (Escrowed for Caretaker)"`.

### 6.6 Stage 4b: Caretaker monitors and maintains the trees

**Pages:** `my-trees.html`, `caretaker-dashboard.html`

#### Record Monitoring

```
Caretaker opens a tree ──► "Record Monitoring"
      │
      ▼
Enter: Health condition (Healthy / Needs Care / Critical / Dead),
       new Height, Trunk Diameter, Remarks, Photo
      │
      ▼
Is the tree Needs Care, Critical or Dead?
   ├── YES → PHOTO EVIDENCE IS REQUIRED (cannot save without it)
   │         → tree is flagged "adopter evaluation needed"
   └── NO  → photo optional
      │
      ▼
Save:
   health / status updated, lastCheck = today, nextMonitoring = today + 7 days
   entry added to tree history (date, health, remarks, photo, caretaker)
   adopter sees the update and photo immediately
```

#### Log Maintenance

The caretaker (or admin) records field work: **Intervention/Task Type** (watering, weeding, fertilizing, pruning, replanting, pest control, …), the result, who performed it, date and time, and photo evidence.

#### The 30-day performance window

The adopter dashboard shows a progress bar for each approved claim: **"Day X of 30"**. During this time the caretaker is expected to monitor regularly (weekly schedule) and keep records.

### 6.7 Stage 5: Evaluation and GCash payout

There are **two payout paths** in the system.

#### Path A: Adopter pays the caretaker directly

**Page:** `adopter-dashboard.html` · **Function:** `openEvaluateAndPayoutModal()`

```
Day 30 reached ──► "30-Day Health Evaluation & GCash Payout" button becomes available
      │
      ▼
Adopter reviews the tree's health history and photos
      │
      ▼
Adopter sends ₱50 × trees to the caretaker's GCash number (outside the system)
      │
      ▼
Uploads a screenshot of the GCash receipt   ← REQUIRED
      │
      ▼
payoutStatus = Released   fundState = "Released to Caretaker"
receipt saved → "View GCash Receipt" available to adopter
```

#### Path B: Admin releases the payout

**Page:** `admin-caretakers.html` → **Held Payments & Caretaker Adoption Queue** · **Function:** `submitAdminReleasePayout()`

```
Admin opens "Authorize & Release GCash Caretaker Payout" for a tree
      │
      ▼
Verifies care records (monitoring history, photos)
      │
      ▼
Sends GCash to the caretaker, enters the GCash reference number + notes
      │
      ▼
payoutStatus = Released   fundState = "Released to Caretaker"
payoutRef, payoutAmount, payoutReleasedAt, payoutReleasedBy saved
history entry: "GCash payout of ₱X released by Admin to Caretaker …"
```

The caretaker sees the payment under **Earned Stewardship Incentives**.

### 6.8 Full swim-lane diagram

```
ADMIN               ADOPTER                    CARETAKER                  SYSTEM
─────               ───────                    ─────────                  ──────
Add species/
saplings ─────────────────────────────────────────────────────────────►  trees: Available
                    Register / log in
                    Adopt N trees ───────────────────────────────────►   awaiting_claim
                    (₱50 × N)                                             funds held in escrow
                                               See floating trees
                                               Claim (qty, plot, GPS) ─► pending_approval
                    Review claim
                    Approve caretaker ───────────────────────────────►   approved, 30-day clock
(or assign
 caretaker
 directly) ──────────────────────────────────────────────────────────►   assigned
                                               Record monitoring ─────►  history + photos
                                               (weekly), log
                                               maintenance
                    Watch health, photos,
                    "Day X of 30"
                                                                          Day 30 reached
                    Evaluate + pay GCash
                    + upload receipt ────────────────────────────────►   Released
(or release
 payout with
 GCash ref) ─────────────────────────────────────────────────────────►   Released
                                               See earned incentive
Reports, analytics,
impact, logs
```

---

## 7. Status Reference

### 7.1 Tree approval / caretaker status

| Value | Meaning | Set by |
|---|---|---|
| *(none / Available)* | In the admin inventory, not yet adopted | Admin |
| `awaiting_claim` | Adopted and funded, waiting for a caretaker ("floating") | Adopter adoption |
| `pending_approval` | A caretaker has claimed it; waiting for adopter approval | Caretaker claim |
| `approved` | Adopter approved the caretaker; 30-day window active | Adopter |
| `assigned` | Admin directly assigned a caretaker | Admin |
| `unassigned` | Caretaker removed / not set | Admin |

### 7.2 Tree health status

| Value | Meaning | Photo required on update? |
|---|---|:-:|
| Healthy | Growing normally | No |
| Needs Care | Needs attention (water, pests, damage) | **Yes** |
| Critical | Serious risk of dying | **Yes** |
| Dead | Tree has died | **Yes** |
| Maintained | Maintenance recently performed | No |

### 7.3 Fund / payout status

| fundState / payoutStatus | Stage |
|---|---|
| Funded (GCash Escrow Held by Admin) / Held in Escrow | After adoption |
| Funded (Pending Adopter Approval) | After caretaker claim |
| Held by Admin (Escrowed for Caretaker) | After admin assignment |
| Funded (30-Day Performance Window) / Held in Escrow (30-Day Window Active) | After approval |
| Released to Caretaker / Released | After payout |

### 7.4 Account status

`Active` · `Inactive` · `Suspended` · `Pending`

### 7.5 Adoption term status

`Active` · `Expiring Soon` · `Expired` · `Completed` (renewal is available in Admin → Adopters)

---

## 8. Public Website Features

**Pages:** `splash.html`, `index.html`

| Feature | Description |
|---|---|
| Splash screen | Animated opening screen with the "Tanom. Ataman. Padayon." tagline |
| Hero section | "Protecting Samar's Forests, One Native Tree at a Time" with call-to-action buttons |
| How Tree Adoption Works | 3 steps: **Citizen Sponsorship → Dedicated Caretakers → Verified Land GIS Registry** |
| Indigenous Samar Native Trees | Gallery of native species with common and scientific names |
| Samar Native Tree Map | Interactive map showing caretakers and adoption availability across Catbalogan City & Samar sectors |
| Interactive GIS Positioning | Explains how each tree is pinned to its verified location |
| Activities & Updates | News and program updates posted by the admin |
| Dedicated Portals | Introduces the Tree Adopter Portal, Field Caretaker Portal and Administrative Console |
| Call to action | "Ready to Make an Impact in Samar?" → Register / Sign In |

---

## 9. Adopter Portal Features

**Page:** `adopter-dashboard.html`

| Feature | Description |
|---|---|
| Dashboard overview | Welcome header, key numbers (trees adopted, healthy trees, total contribution) |
| Impact Summary | The adopter's personal environmental contribution |
| Adopt a Tree | Choose a species from the admin's pool, quantity and location; ₱50 per tree |
| Adopter Funded Tree Pool | Shows funded trees and their escrow status |
| My Adopted Trees & Caretaker Stewardship Roster | Every adopted tree/batch with species, quantity, caretaker, location, health and approval status |
| Approve Caretaker Stewardship | Review and approve a caretaker's claim |
| 30-day progress tracker | "Day X of 30" bar per approved claim |
| 30-Day Health Evaluation & GCash Payout | Evaluate care, pay the caretaker, upload the receipt |
| Verified GCash Payment Receipt | View receipts of completed payouts |
| Tree history & evidence photos | Every monitoring entry and photo uploaded by the caretaker |
| Tree Health Distribution | Chart of healthy / needs care / critical / dead |
| Top Tree Species | Chart of species adopted |
| Tree Map Overview | Map of the adopter's trees |
| Recent Activities | Feed of updates on the adopter's trees |
| Adoption certificate | Certificate of adoption (also viewable by admin) |

---

## 10. Caretaker Portal Features

**Pages:** `caretaker-dashboard.html`, `my-trees.html`, `caretaker-tree-map.html`

| Feature | Description |
|---|---|
| Greeting & Today's Schedule | Time-based greeting; trees due for monitoring today |
| Pending Monitoring | Trees whose next monitoring date has arrived |
| Critical Trees | Trees in Critical / Needs Care condition |
| Notifications | Alerts from the admin and system (new floating trees, approvals, payouts) |
| Claim floating trees | List of adopted trees waiting for a caretaker; **Confirm Tree Stewardship Claim** with quantity, barangay and plot |
| "All Adopted Trees Are Currently Stewarded!" | Shown when no floating trees remain |
| My Trees (`my-trees.html`) | Searchable/filterable list of assigned trees with a full Tree Profile |
| Record Monitoring | Health, height, diameter, remarks, photo (required for bad conditions) |
| Log Maintenance | Record field interventions |
| Tree Map (My Assigned Trees) | Map of only this caretaker's trees with GPS pins |
| Live Samar Watershed Zone & Plot Status Matrix | Status of each plot/zone the caretaker works in |
| My Field Reports & Performance | The caretaker's monitoring and maintenance record |
| Earned Stewardship Incentives | Payouts released and pending |
| Caretaker Account & Settings | Profile and password |

---

## 11. Admin Console Features

### 11.1 Dashboard (`dashboard.html`)
- **System Summary**: totals for trees, adopters, caretakers, healthy/critical trees
- **Adoptions Overview** and **Recent Adoptions**
- **Tree Health Distribution** and **Top Tree Species** charts
- **Tree Map Overview**
- **Recent Activities** feed
- **Quick Actions**: shortcuts to common admin tasks

### 11.2 Trees (`admin-trees.html`)
- Add new sapling batches and **Existing Trees**
- Edit, archive (with reason) and view tree records
- Monitoring history and maintenance history per tree
- **Log Maintenance** on behalf of caretakers
- Assign a caretaker
- Export tree data (choose scope, columns and file format)
- Reference information on native hardwood species and tree life stages

### 11.3 Tree Map (`admin-tree-map.html`)
- Map of all trees across barangays
- **Edit Tree Information** from the map
- **Change Assigned Caretaker**
- **Pin to Exact Location** (correct GPS position)
- **Export Map Data** / export report

### 11.4 Users (`admin-users.html`)
- **Add New ATAMAN User Account** (any role) with password
- User profile: Personal & Contact Details, Login & Credential Security
- **Account Lifecycle Actions**: activate, deactivate, suspend
- **Granular Feature Permissions** per user
- Reset password / send password reset email
- **User Activity & Audit Log**
- Caretaker deactivation warning (when the caretaker still has trees)
- **Production Clean Slate Reset**

### 11.5 Adopters (`admin-adopters.html`)
- **Adopter Directory** (individuals and organizations)
- **Add New Adopter** in 3 steps: Adopter Information → Trees & Adoption Details → Review & Confirm (optional login account)
- Adopter profile:
  - Organization Information
  - Adoption Details
  - Adopted Trees and Tree Condition Overview
  - Funding & Sponsorship, Payment History
  - Caretaker Monitoring Schedule
  - Adoption Activity & Timeline
  - Communication History
  - **Adoption Certificate**, Adopted Tree Photo
- **Renew Adoption** (for Expiring Soon / Expired)
- Generate an adopter report

### 11.6 Caretakers (`admin-caretakers.html`)
- **Caretaker Directory** and **Add Caretaker**
- Caretaker profile:
  - Personal / Account Information, Assigned Areas
  - Assignment Summary, Critical Trees Assigned
  - Monitoring Performance and a 3-Month Monitoring Trend
  - Maintenance Activity, Recent Monitoring Activity
  - Upcoming Field Schedule, Field Photos uploaded by the caretaker
  - Message Caretaker, Reset Password
- **Adopted Trees Awaiting Caretaker (Funds Held by Admin)**
- **Assign Caretaker to Adopted Tree**
- **Held Payments & Caretaker Adoption Queue**
- **Authorize & Release GCash Caretaker Payout** with an audit & escrow record per tree

### 11.7 Analytics (`admin-analytics.html`)
| Section | Contents |
|---|---|
| Key Performance Indicators | Headline numbers for the program |
| Tree Health Analytics | Current health distribution, health trend (% healthy over time) |
| Survival Rate Analytics | Monthly survival rate |
| Critical Tree Analytics | Critical by species, critical by location, issues breakdown |
| Species Analytics | Performance per species |
| Geographic Analytics | Trees by barangay/sector |
| Monitoring Analytics | Monthly monitoring volume |
| Maintenance Analytics | Maintenance by type, maintenance performance |
| Caretaker Analytics | Field performance ranking, performance table |
| Adopter Analytics | Adoptions by status, top adoption programs |
| Growth & Registration Analytics | Trees registered over time, new registrations this month |
| Program Performance | Overall program results |
| Alerts & Insights | Automatically generated warnings and suggestions |
| Drill-Down Analytics | Detailed breakdown on click |

### 11.8 Reports (`admin-reports.html`)
- **Report Filter Matrix** (period, scope)
- Report types:
  - Tree Health Distribution, Trees by Species
  - Overall Tree Survival Trend
  - Critical Tree Surveillance, Complete Critical & Needs-Care Tree Registry
  - Caretaker Monitoring Performance, System-Wide Monitoring Activity
  - Maintenance Activities
  - Adopter Impact, Sponsorship Funding
  - Geographic Report (Barangays)
  - Project Performance, Environmental Impact
  - Portal Users & Accounts
  - System Audit & Alerts
- **Official ATAMAN Compiled Report**: preview and download
- **Recent Generated Reports Archive**

### 11.9 Program Impact (`admin-impact.html`)
- Program Impact Summary and **2026 Strategic Impact Goals**
- Planting Progress vs. Annual Target, Cumulative Trees Planted
- Overall Survival Status, Monthly Survival Progression, Tree Survival Impact
- Impact by Tree Species, Geographic Impact by Barangay
- Impact Comparison by Project, Top Sponsoring Partners
- Adopter Contribution Impact, Community Participation Impact
- Maintenance Intervention Effectiveness
- Problem Areas Requiring Action
- Real-World Impact Stories
- **Generate Official Impact Report**

### 11.10 Content Management (`admin-content.html`)
- **Public Portal & Homepage Section Manager**
- Hero Banner & Headline editor
- Pinned Announcement Banner
- Featured Adoption Projects
- **Post / Manage News & Updates**
- **Media & Asset Library**
- **Public Reader Preview** (see changes before publishing)
- **Content Change & Publishing Audit Log**

### 11.11 Notifications & Alerts (`admin-notifications.html`)
- **Active Notification Feed** grouped by category:
  - Tree Health & Monitoring Alerts (e.g. "Critical Tree Requires Attention")
  - Maintenance Alerts
  - Caretakers & Staff Alerts
  - Adopters & Sponsorships
  - System & Security Alerts (e.g. multiple failed logins, password resets)
- **Create Maintenance Task** from an alert
- **Send Dispatch Alert to Field Staff**
- Notification Preferences & Alert Rules, Delivery Channels & Sound
- Notification History & Audit Log
- Mark as read / unread

### 11.12 System Logs (`admin-system-logs.html`)
- **Chronological Activity Timeline** of every important action (logins, account changes, tree changes, payouts)
- Log Details view
- Filter and **Export System Logs**
- **Append-Only Protection Guarantee** (logs are not edited)
- System Log Policies & Retention

### 11.13 Settings (`admin-settings.html`)
- Personal Administrator Information
- **Change Account Password** (strength meter)
- Two-Factor Authentication (2FA)
- Active Signed-In Devices & Security Sessions
- Administrative Role & Permissions
- Notification Delivery Channels, Subscribed Alert Categories
- Display & Dashboard Preferences

---

## 12. Supporting Flows

### 12.1 Critical tree alert flow

```
Caretaker records monitoring = Critical / Dead (with required photo)
      │
      ▼
Tree flagged: adopterEvaluationNeeded = true
      │
      ├──► Admin: notification in "Tree Health & Monitoring Alerts"
      │         → Create Maintenance Task / Send Dispatch Alert to Field Staff
      │
      ├──► Adopter: sees status + evidence photo on dashboard
      │
      └──► Caretaker: tree appears under "Critical Trees"
      │
      ▼
Caretaker logs maintenance (intervention + result) → next monitoring → status improves
```

### 12.2 Adoption renewal flow

```
Adoption term approaching end ──► status "Expiring Soon" ──► Admin → Adopters
      │
      ▼
Admin clicks "Renew Adoption" ──► new term recorded ──► status "Active"
(If not renewed ──► "Expired")
```

### 12.3 Password reset flow

```
User: login.html → "Forgot Password" → reset email (Firebase)
Admin: Users / Caretakers → "Reset Password" or "Send Password Reset Email"
Admin: Settings → "Change Account Password" (own account)
```

### 12.4 Account deactivation flow

```
Admin → Users → select user → Account Lifecycle Actions → Deactivate / Suspend
      │
      ▼
If caretaker still has assigned trees → "Caretaker Deactivation Warning"
      │  (reassign trees first)
      ▼
Status = Inactive / Suspended → user can no longer sign in → action written to audit log
```

### 12.5 Content publishing flow

```
Admin → Content → edit hero / announcement / news / featured projects
      │
      ▼
Public Reader Preview ──► Publish ──► visible on index.html
      │
      ▼
Entry in Content Change & Publishing Audit Log
```

### 12.6 Report generation flow

```
Admin → Reports → set filters (period, scope) → choose report type
      │
      ▼
Preview report ──► Download (chosen format) ──► saved in "Recent Generated Reports Archive"
```

---

## 13. Data Model

### 13.1 Firestore collections

| Collection | Holds |
|---|---|
| `users` | Every login account: uid, email, username, displayName, role, status, empId, createdAt |
| `adopters` | Adopter profiles, organization info, adopted trees, funding |
| `caretakers` | Caretaker profiles, assigned areas, GCash number, performance |
| `trees` | Every tree/sapling batch with its full lifecycle (see below) |
| `monitoring_logs` | Monitoring records |
| `notifications` | Alerts and messages |
| `system_logs` | Audit trail |

### 13.2 Main fields of a tree record

| Group | Fields |
|---|---|
| Identity | `id`, species / `speciesCommon`, `scientificName`, `type` (Native), `stage`, `age` |
| Size | `treeCount`, `takenCount`, `height`, `trunkDiam` / `diameter` |
| Location | `barangay`, `municipality`, `province`, `plot` / `plotBook`, `plantingZone`, `location`, `lat`, `lng`, `locationSource` |
| Adopter | `adopter`, `sponsorName`, `adopterId`, `adopterEmail` |
| Caretaker | `caretaker`, `caretakerId`, `caretakerEmail`, `assignedAt`, `assignedBy` |
| Workflow | `approvalStatus`, `caretakerStatus`, `state`, `claims[]` (one per caretaker claim), `claimedAt`, `approvedAt`, `performanceStatus` |
| Health | `status`, `health`, `healthLabel`, `lastCheck`, `nextMonitoring`, `latestPhotoUrl`, `latestRemarks`, `adopterEvaluationNeeded` |
| Money | `commissionRate` (₱50), `fundingAmount`, `fundState`, `payoutStatus`, `payoutRef`, `payoutAmount`, `payoutReleasedAt`, `payoutReleasedBy`, `payoutReceiptUrl` |
| History | `history[]`: date, health, notes, photoUrl, caretaker |

### 13.3 Relationships

```
users (1) ──── (1) adopters
users (1) ──── (1) caretakers
adopters (1) ──── (many) trees
trees (1) ──── (many) claims ──── (1) caretakers
trees (1) ──── (many) history / monitoring entries
```

---

## 14. Offline and Mobile (PWA)

| Feature | File | Description |
|---|---|---|
| Installable app | `manifest.json`, `pwa-register.js` | "Add to Home Screen" on phones; app icons and splash |
| Offline caching | `sw.js` | Service worker caches pages and assets; serves cached copies when offline |
| Offline page | `offline.html` | Shown when a page is not cached and there is no internet |
| Connectivity handling | `ataman-connectivity.js` | Detects going offline/online and notifies the user |
| Local data cache | `localStorage` | Trees, users and session are cached so dashboards load quickly and work offline |
| Mobile navigation | `ataman-bottom-nav.js/.css` | Bottom navigation bar on small screens |

This matters in the field: caretakers in remote barangays with weak signal can still open their tree list and records.

---

## 15. Running the System Locally

Serve the application from the `src/` directory. The Vite and VS Code launch commands configure that root automatically.

| Method | Command | URL |
|---|---|---|
| Vite | `npm run dev` | http://localhost:5174 |
| VS Code | Run → "Launch ATAMAN (Local Server)" | http://localhost:5175/index.html |
| Python (alternative) | `python scripts/serve.py` | http://localhost:5175 |

**Deployment:** Firebase Hosting (`firebase.json`, `.firebaserc`) or Netlify (`netlify.toml`).

**Production reset:** `npm run reset:prod` wipes all data and keeps only the admin account (`scripts/clean_reset_production.js`).

---

## 16. Default Accounts

| Role | Email | Username |
|---|---|---|
| Admin | admin@ataman.catbalogan.gov.ph | `ataman_admin` |
| Caretaker | marioyang@ataman.local | `marioyang` |
| Caretaker | juancaretaker3@ataman.org | `juancaretaker3` |
| Adopter | marinaduque123@ataman.local | `marinaduque` |

Passwords are not included in this document. Get them from the system administrator.

---

## 17. Known Issues and Recommendations

| # | Issue | Risk | Recommendation |
|---|---|---|---|
| 1 | **Firestore rules allow anyone to read and write every collection** (`allow read, write: if true`) | Anyone with the project ID can read all users or change/delete trees and payouts | Restrict by `request.auth` and the user's role (admin full access; adopters/caretakers only their own records) |
| 2 | **Passwords stored in plain text** in front-end files (`firebase-config.js`, `ATAMAN-init.js`, `saplink-init.js`) and in `users` records | Anyone can view the page source and log in as admin | Remove `password` fields; rely only on Firebase Auth; change the admin password |
| 3 | **Role checks happen only in the browser** (role read from `localStorage`) | A user can edit localStorage to open admin pages | Enforce roles in Firestore rules (custom claims or a role lookup) |
| 4 | **Two payout paths** (adopter direct vs admin release) | Confusing, possible double payment | Choose one official process, or have the admin verify adopter receipts |
| 5 | **Admin payout defaults to ₱500** when `fundingAmount` is missing, while the rule is ₱50/tree | Wrong payout amount | Calculate ₱50 × number of trees in the claim |
| 6 | Payments are **manual GCash transfers** recorded by receipt/reference | Receipts can be faked | Have the admin verify receipts, or integrate a payment gateway (e.g. PayMongo) |
| 7 | Rule file uses `systemLogs`, `inspectionLogs`, `maintenanceLogs`, while the code uses `system_logs` and `monitoring_logs` | Writes to the code's collections fall under no rule (denied once rules are tightened) | Align collection names between code and rules |
| 8 | Some sample/default names are still in the code as fallbacks (e.g. "Mario Yang", "Rose Yu", "Admin Ethel Zeta") | Wrong names may appear in records | Replace fallbacks with the logged-in user's real data |
| 9 | Data is duplicated in `ATAMAN_*` and `saplink_*` localStorage keys (old project name) | Out-of-sync data | Remove the legacy `saplink` keys and `saplink-init.js` |
