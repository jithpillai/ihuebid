# White-label dealer sites and AWS hosting plan

**Status:** Proposed — no production implementation or migration has started.

## Product decision

iHue Bid will operate as a white-label used-vehicle catalogue platform, not as a public marketplace.

Each dealership will have a separate account, inventory, collaborators, media, and public domain. The public customer journey must never expose `bid.ihue.in/<dealer-handle>`.

`bid.ihue.in` remains an iHue-owned management and preview surface:

- `admin.bid.ihue.in` — dealer sign-in, dashboard, inventory and settings.
- `preview.bid.ihue.in/<handle>` — internal/demo preview only; responses include `noindex, nofollow` and the page must not appear in the sitemap.
- `dealer-example.com` — the dealer's white-label public inventory site.

The platform remains a **single shared deployment and database**. A separate server or database is not created for each dealer unless a future contract explicitly requires that level of isolation.

## Scope

### Included

- Custom-domain connection for a dealer-owned domain.
- Domain verification before any hostname becomes active.
- Hostname-based dealer resolution for public catalogue and listing routes.
- Dealer branding on public pages: business name, logo, banner, contact phone, location, social links, metadata, Open Graph cards, and canonical URLs.
- No iHue Bid branding or handle in customer-facing URLs, titles, Open Graph cards, or share messages.
- Separate dealer accounts/inventories, using the existing account → profile → listing ownership model.
- AWS production hosting, deployment automation, TLS, monitoring, backup, and cost controls.
- A phased dealer-operations roadmap: inventory limits, team access, lead tracking, mobile access, CRM, GST/RTO workflows, and branches.

### Explicitly excluded from the first release

- Domain registration or renewal. The dealer owns and pays their domain registrar.
- A separate deployment/database per dealer.
- Third-party listing syndication or marketplace integrations.
- Replacing Cloudinary, Neon, SES, Firebase, or Gemini merely because hosting moves to AWS.
- Public marketplace discovery/search across dealers.

## Current-state assessment

The current code already isolates listings by their creator and has an account-wide collaborator model. It is a good base for separate dealer inventories.

It does **not** yet support custom domains. Public routes resolve a dealer only from `[handle]`, and generated sharing/metadata URLs assume `bid.ihue.in`. Custom-domain support is therefore a product feature, not a DNS-only configuration.

## Data model

Add a dealer-domain model associated with `UserProfile` rather than duplicating inventory.

Suggested fields:

| Field | Purpose |
|---|---|
| `id` | Internal UUID |
| `profileId` | Owning dealer profile |
| `hostname` | Normalized hostname, unique across all dealers |
| `kind` | `PRIMARY`, `ALIAS`, or `REDIRECT` |
| `status` | `PENDING_DNS`, `VERIFIED`, `ACTIVE`, `FAILED`, `DISABLED` |
| `verificationToken` | Random value required in the dealer's DNS record |
| `verifiedAt` / `activatedAt` | Audit and support visibility |
| `lastVerificationError` | Actionable DNS/TLS setup feedback |

Rules:

- A hostname belongs to exactly one dealer profile.
- Only a `VERIFIED` and `ACTIVE` domain may render public inventory.
- The first release allows one primary public domain per dealer; aliases can redirect to the primary domain.
- Domain names are normalized, lower-cased, and checked against a deny-list of iHue-owned hostnames.
- Domain changes are auditable and require an authenticated account owner or platform administrator.

## Routing and identity model

### Public customer sites

On every public request, a server-only resolver will:

1. Read the normalized host from the trusted request context.
2. Reject an unexpected or unverified host instead of falling back to an arbitrary dealer.
3. Look up the active `DealerDomain` and obtain its profile.
4. Render the catalogue or listing in that profile's scope.
5. Generate all links, canonical URLs, sitemaps, metadata, and WhatsApp share links with the resolved primary domain.

Recommended custom-domain routes:

```text
https://dealer-example.com/                 catalogue
https://dealer-example.com/cars/<listing>   vehicle detail
```

The existing handle routes remain preview-only and must not be used as canonical public URLs.

### Management application

Keep sign-in and dealer management on one iHue-owned host (`admin.bid.ihue.in`). This avoids cross-domain authentication-cookie complexity and prevents customer domains from becoming administration origins.

Public dealer domains are catalogue-only. Dashboard links lead to the central management host after authentication.

## White-label experience

The first version reuses existing `UserProfile` fields where possible:

- `brandName`, logo/avatar, banner, phone, location, and social links.
- Dealer-specific share text and Open Graph images.
- Dealer phone/WhatsApp as the buyer contact path.

Add only the configuration needed for a complete public site: primary domain, preferred public business name, optional accent colour, and visibility of a small “Powered by iHue” attribution. The default should be no iHue Bid branding.

## Dealer operations roadmap

The white-label site is the first deliverable. The following capabilities turn it into progressively more complete dealership software. They are intentionally phased; GST/RTO documents and multi-branch inventory should not delay the first two white-label pilots.

| Capability | Planned behaviour | Delivery stage |
|---|---|---|
| Inventory catalogue | Configurable active-listing allowance, initially 50 vehicles per dealership; sold/archived listings do not consume the allowance. | Phase 5 |
| Dealership website | Branded custom-domain catalogue, listing pages, calls/WhatsApp and shareable vehicle cards. | Phases 1–4 |
| Team access | Existing collaborators remain the starting point; add dealership roles such as Owner, Inventory Manager, Sales, and Viewer. | Phase 6 |
| Lead tracking | Create a lead record for buyer-interest submissions and tracked WhatsApp/call/enquiry actions, attributed to dealer, vehicle, source, and status. | Phase 6 |
| CRM | Pipeline, notes, tasks, reminders, follow-up status, and lead assignment. | Phase 6 |
| Mobile access | A responsive dashboard and installable PWA first; native Android/iOS only after real dealer use validates it. | Phase 5, then later |
| GST/RTO workflows | Dealer-configurable sale documents, customer/vehicle fields, print/export, and immutable generated-document history. Legal templates must be reviewed before release. | Phase 7 |
| Branch tooling | Branches, branch-scoped users/listings/leads, and an auditable vehicle transfer flow. | Phase 7 |

### Data-model direction for dealer operations

- Add a `DealerPlan`/entitlement record rather than hard-coding the 50-vehicle allowance.
- Add `Lead`, `LeadActivity`, `LeadTask`, and `LeadAssignment` entities for buyer interest and CRM activity.
- Add explicit dealership role assignments; do not expand the current account-wide collaborator model until role permissions are tested.
- Add `Branch` and `VehicleTransfer` only when multi-branch support starts. A vehicle must have one current branch and a transfer history.
- Store generated GST/RTO documents as immutable, versioned records. Do not silently overwrite a document after it has been issued.
- Treat buyer contact information and KYC/document data as sensitive; define retention, download authorization, and audit requirements before implementation.

## Domain, DNS, and TLS flow

1. Dealer enters their domain in the dashboard.
2. The app shows the exact DNS verification record and destination record to add at their registrar/DNS provider.
3. A platform admin or automated verifier confirms ownership.
4. The AWS certificate workflow validates the domain through DNS.
5. After the certificate and routing are ready, the domain becomes `ACTIVE`.
6. The dealer tests a preview checklist, then switches their public DNS record.

Dealers keep their registrar (for example, GoDaddy). They do not need to transfer the domain to iHue. Registration and renewal remain their responsibility.

For `*.ihue.in`, use one wildcard certificate. For dealer-owned domains, use DNS validation and an AWS-managed certificate. Never accept a custom domain merely from a `Host` header.

## AWS hosting plan

### Target architecture after a compatibility spike

```text
GitHub push to main
        ↓
GitHub Actions / SST deployment
        ↓
CloudFront + ACM certificates
        ↓
Next.js application on AWS Lambda through OpenNext
        ↓
Neon PostgreSQL (retain initially)
Cloudinary (retain initially)
SES / Firebase / Gemini (retain initially)
EventBridge Scheduler for background jobs
CloudWatch logs, alarms, and AWS Budget alerts
```

This keeps the currently working PostgreSQL/Prisma and Cloudinary workflows intact while moving only application hosting and scheduled jobs to AWS.

### Required deployment spike

Before committing production traffic, create a staging AWS deployment of the current Next.js version and verify:

- build and deploy through OpenNext/SST;
- Prisma connections to Neon and all transaction-sensitive listing flows;
- Cloudinary signed upload, private payment-proof access, and image URLs;
- email OTP and Google sign-in callbacks;
- public metadata, server-side rendering, and generated social cards;
- the current scheduled/outbox workload using EventBridge Scheduler;
- production-like custom-domain TLS validation.

If the current Next.js version is not proven compatible with the AWS adapter, use a Dockerised deployment on AWS Lightsail as the fallback. Put CloudFront and ACM in front of it for wildcard/custom-domain TLS. Do not downgrade Next.js just to use a convenient host.

### Cost guardrails

- Start with Neon Free and Cloudinary Free; inspect real usage before migrating either.
- Do not introduce RDS/Aurora at this stage; it raises the fixed monthly cost without solving a current problem.
- Do not attach the Lambda application to a VPC/NAT Gateway unless a concrete requirement demands it. NAT can become the dominant bill for a tiny product.
- Create AWS Budget alerts at ₹500, ₹1,000, and ₹2,000 monthly actual/forecast spend.
- Retain logs for a short, deliberate period and review them monthly.
- Store encrypted database backups outside the application runtime and perform a restore test before onboarding a dealer.

## Delivery phases

### Phase 0 — architecture spike

- Deploy staging iHue Bid to AWS.
- Document exact AWS resources, IaC, deployment commands, rollback, and monthly cost baseline.
- Decide between OpenNext/Lambda and the Lightsail fallback using verified behaviour, not assumption.

**Exit condition:** a staging deployment passes the existing critical listing/auth/media flows and can be redeployed from GitHub.

### Phase 1 — domain model and onboarding

- Add schema migration and service layer for dealer domains.
- Create dealer dashboard UI for domain submission, DNS instructions, status, and re-check.
- Add platform-admin review/activation controls.
- Write authorization and ownership tests.

**Exit condition:** an account owner can submit a domain; an unverified domain cannot serve another dealer's content.

### Phase 2 — hostname routing and white-label SEO

- Build a host-to-profile resolver used by all public pages and public APIs.
- Add domain-native catalogue/listing routes.
- Update metadata, canonicals, structured data, sitemap, Open Graph images, and WhatsApp sharing.
- Mark handle previews as `noindex, nofollow` and exclude them from public discovery.

**Exit condition:** two dealers can render distinct catalogues from distinct hostnames without URL, metadata, or inventory leakage.

### Phase 3 — production hosting and TLS

- Add infrastructure-as-code and secrets management.
- Configure CloudFront, ACM, DNS validation, EventBridge schedules, logs, alarms, and budget alerts.
- Configure GitHub `main` branch deployment and a staging/preview workflow.
- Add backup/restore automation and operational runbooks.

**Exit condition:** a push to `main` deploys safely; rollback, certificate provisioning, and database restoration have each been rehearsed.

### Phase 4 — two-dealer pilot

- Onboard the two founding dealerships on separate accounts and domains.
- Collect a real inventory, image, buyer-interest, and WhatsApp-sharing usage baseline.
- Hold a weekly support review for the first month.
- Decide which DMS features, if any, are worth building next from actual dealer pain.

**Exit condition:** each dealer can independently update stock and receive buyer interest through their own domain, with no cross-dealer access.

### Phase 5 — dealership catalogue and mobile foundation

- Add plan entitlements and enforce a 50 active-vehicle allowance for the initial dealer plan.
- Add clear draft, live, sold, and archived inventory lifecycle views.
- Make the dealer dashboard fully usable on a phone and ship it as an installable PWA.
- Measure image bandwidth, active listings, and dealer actions to validate the plan limits.

**Exit condition:** a dealer can manage a 50-vehicle catalogue from a phone without needing a native app.

### Phase 6 — team access, lead tracking, and CRM

- Replace the single collaborator permission model with tested dealership roles.
- Record buyer-interest, call, WhatsApp, and form-originated leads against the correct dealer and vehicle.
- Add lead status, assignment, notes, tasks, and follow-up reminders.
- Build a simple dealership dashboard for inventory and lead activity before attempting advanced analytics.

**Exit condition:** a dealership can identify which vehicle produced a lead, assign it to a staff member, and track the follow-up outcome.

### Phase 7 — regulated workflows and branches

- Design and validate GST/RTO document templates with a qualified Indian tax/legal reviewer before production use.
- Add document generation, versioning, permissions, and retention controls.
- Add multi-branch inventory, staff scope, and auditable vehicle transfers only after the single-branch CRM flow is stable.

**Exit condition:** document and branch data have explicit permissions, audit history, and tested operational workflows.

## Acceptance and security checklist

- Domain A cannot render, query, or mutate Domain B's inventory.
- The handle cannot leak into canonical URLs, Open Graph metadata, or shared URLs on a custom-domain site.
- A pending/unverified host returns a safe error and no tenant content.
- A customer cannot claim a domain without DNS proof.
- Preview pages cannot be indexed.
- Private Cloudinary assets remain private after custom-domain support is added.
- All user-controlled URLs and forwarded-host headers are validated before rendering or redirecting.
- Daily backup restoration is documented and tested.
- Hosting budget alerts, log retention, and an incident contact path exist before go-live.
- Lead and document data access is restricted to the correct dealer, role, and branch.

## Commercial operating assumptions for the pilot

- One separate account and public domain per dealership.
- Domain registration and renewal are paid by the dealer.
- Founding-dealer pilot: ₹5,000/year each, or ₹9,000/year for two separate dealer profiles/domains.
- Manual initial inventory upload is separately chargeable only when iHue performs it.
- Revisit standard pricing after three months of actual hosting, support, media, and lead-volume data.
