# Stow Auth Gap Fix Verification

**Date:** 2026-04-10

## Summary

The previously reported auth gap is closed in the local MVP build:

- Direct unauthenticated access to `/setup` now redirects to `/sign-in?next=%2Fsetup`
- Direct unauthenticated access to `/runs` now redirects to `/sign-in?next=%2Fruns`
- Direct unauthenticated access to `/runs/new` now redirects to `/sign-in?next=%2Fruns%2Fnew`
- A fresh magic-link verify URL now lands on `/auth/callback?next=%2Fsetup` and completes into `/setup`

## Screenshots

### Unauthenticated `/setup` access redirects to sign-in

![Unauthenticated setup redirect](./screenshots/2026-04-10-auth-gap-fix/01-setup-redirects-to-sign-in.png)

### Unauthenticated `/runs` access redirects to sign-in

![Unauthenticated runs redirect](./screenshots/2026-04-10-auth-gap-fix/02-runs-redirects-to-sign-in.png)

### Unauthenticated `/runs/new` access redirects to sign-in

![Unauthenticated new-run redirect](./screenshots/2026-04-10-auth-gap-fix/03-new-run-redirects-to-sign-in.png)

### Fresh magic link completes back into authenticated setup

Observed result: the fresh verify URL for `auth-gap-success-1775802323253@example.com` completed with final URL `http://127.0.0.1:3100/setup`.

![Authenticated setup after callback](./screenshots/2026-04-10-auth-gap-fix/04-authenticated-setup-after-callback.png)
