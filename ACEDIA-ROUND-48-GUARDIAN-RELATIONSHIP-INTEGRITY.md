# Acedia Round 48 — Guardian relationship integrity

## Scope
Validated parent-facing relationships across dashboard counts, class/material visibility, discovery, meeting access and guardian administration.

## Changes
- Parent dashboard and class counts now count only verified links to accounts that still exist as students in the same school.
- Parent-facing class and learning-material access paths verify the linked child's school and student role.
- Parent discovery directory queries validate the linked student account rather than trusting a guardian-link row alone.
- Guardian administration lists require both the parent and student accounts to belong to the same school and retain their expected roles.
- Extended static regression checks for the updated contracts.

## Verification
- General source audit: 197 checks passed.
- Role-workflow source audit: 66 checks passed.
- Server and audit-script syntax checks passed.
- These are static source checks; authenticated browser and live database workflows remain untested.
- No database schema migration, production-data change, deployment or payment-provider activation was performed.
