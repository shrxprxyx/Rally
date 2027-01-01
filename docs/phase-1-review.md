# Phase 1 review

Phase 1 (booking), reviewed on 1 Jan 2027 against SRS section 3 and the "Done when" list in [part 11](phase-1/11-hardening-deploy.md). Each requirement is checked against the code and tests in the repository. "Hosted" means the release APK against the Render API and hosted Supabase from the first deploy ([deploy.md](deploy.md)).

## The gate

| Gate | Result |
| --- | --- |
| The double-booking test passes | Yes. `double-booking.e2e-spec.ts` and `no-double-booking.spec.ts`, plus `booking-rush.js` with 500 users on one slot: one booking each time, three runs out of three |
| An owner lists a court that a player books, on a release APK | Yes, locally on 27 Dec 2026 and again on the hosted deploy on 1 Jan 2027 |
| A deploy has been done once and written down | Yes, [deploy.md](deploy.md), with what broke |
| CI is green | Not checked from this machine. Look at the Actions page for the tagged commit before pushing the tag |

## Requirements in scope

| ID | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| ACC-1 | Register and log in | Done | `auth.e2e-spec.ts`, login and register screens. Hosted: registered and signed in |
| ACC-2 | Choose a role at sign-up | Done | Role switch on the register screen, role checks in `owner-routes.e2e-spec.ts` and `ownership.e2e-spec.ts`. Hosted: both roles registered |
| ACC-3 | Name, photo, home location, sports, skill level 1 to 5 | Done | `profiles.e2e-spec.ts`, player profile screen. The home location stays on the phone by design. The profile photo upload was not re-run on the hosted project |
| DIS-1 | Verified courts by distance | Done | `courts-list.e2e-spec.ts`, `distance.spec.ts`. Hosted: the verified court listed with a distance |
| DIS-2 | Filter by sport, price, availability and rating | Partly | Sport, price and day are built. Rating is cut until reviews exist in Phase 3. The list type has a `rating` field that is always empty |
| DIS-3 | Court details, images, price and live slots | Done | `court-detail.e2e-spec.ts`, `slots.e2e-spec.ts`. Hosted: details, prices, hours and slots. Images were not checked on the hosted project |
| DIS-4 | Get Directions opens Google Maps | Done | `DirectionsButton`, proven in Phase 0. Not re-run on the release APK in this review |
| BKG-1 | Book a free slot, confirmed instantly by default | Done | `bookings.e2e-spec.ts`. Hosted: booked 5 to 6 pm and the slot showed as taken |
| BKG-2 | Never two active bookings for one court and time | Done | Exclusion constraint in `0002_no_double_booking.sql`, the tests above |
| BKG-3 | Upcoming and past bookings | Done | `bookings.e2e-spec.ts`, my bookings and booking details screens. Hosted: not opened in this review |
| BKG-4 | Cancel with a refund by policy | Done | `refund-policy.spec.ts`, `refunds.e2e-spec.ts`, refund shown before cancelling. Hosted: not run |
| BKG-5 | Wallet labelled "simulated payment" | Done | `wallet.e2e-spec.ts`, `payments.e2e-spec.ts`. Hosted: top-up and payment both worked, and both screens carry the label |
| OWN-1 | Register a facility and submit it for verification | Done | `facilities.e2e-spec.ts`. Hosted: stayed "In review" until set to `verified` in the Supabase table |
| OWN-2 | Location from the phone or by coordinates | Done | Both are on the facility form. Hosted: coordinates typed. The "use my current location" button was not run |
| OWN-3 | Courts, sports, images and descriptions | Partly | Courts, sports and images done (`images.e2e-spec.ts`). A description can be set on a facility. The courts table has a `description` column, but no court screen has a field for it. The photo upload was not re-run on the hosted project |
| OWN-4 | Operating hours and slot length | Done | `slots.e2e-spec.ts`. Hosted: hours saved, and the dashboard showed 112 open hours for a week |
| OWN-5 | Prices by sport and time | Done | `prices.e2e-spec.ts`. Hosted: a price saved and shown on the slots |
| OWN-6 | Block slots for maintenance | Done | `blocks.e2e-spec.ts`, acceptance run on 27 Dec. Hosted: not run |
| OWN-7 | View bookings, cancel with a refund | Done | `owner-bookings.e2e-spec.ts`. Hosted: not run |
| OWN-8 | Approval mode, approve or reject, expiry | Done | `approval.e2e-spec.ts`, `tick.e2e-spec.ts`, `booking-expiry.service.spec.ts`. Hosted: the one-minute tick returned 200 |
| OWN-9 | Basic revenue and occupancy | Done | `analytics.e2e-spec.ts`, `analytics.spec.ts`. Hosted: the dashboard loaded |

## Cut or left for later

- **DIS-2 rating filter.** Waits for reviews in Phase 3.
- **Court description field.** The database has the column. Add the field to the court screens, or drop the column, before Phase 3.
- **Admin screens.** Facility approval is a SQL update in the Supabase dashboard, by design ([deploy.md](deploy.md)): `update facilities set verification_status = 'verified' where verification_status = 'pending';`.

## Not checked on the hosted project

The court photo upload and the profile photo upload, which use the `service_role` key with Storage. Owner cancel with refund, and maintenance blocks, which are covered by tests and by the local acceptance run. If a photo upload fails on the hosted project, look first at the `court-images` bucket settings and the key format (see "What broke" in [deploy.md](deploy.md)).

## Open decisions from SRS section 15

None of these blocked Phase 1. The ones that touch booking are defaults in `shared/src/constants/rules.ts` and are easy to change.

- [ ] App name
- [ ] Final deadline
- [ ] Refund windows: 6 hours and 2 hours (default in `rules.ts`: full refund 6 hours before, 50 percent 2 hours before)
- [ ] Approval expiry: 30 minutes (default in `rules.ts`)
- [ ] Rescue numbers: 3 hours, 2 hours, 5 km, 3 invites, 10 minutes (needed in Phase 2)
- [ ] Check-in window and the 200 metre limit (needed in Phase 2)
- [ ] Whether the host funds a leaving player's refund when no replacement joins (needed in Phase 2)
