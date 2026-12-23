# ADR 0002: Cloudflare Workers, D1 and a React single-page app

Status: accepted, Dec 23 2026

## Context
One day to build, a free public URL that is not on a personal domain, persistent data, and a stack a reviewer can run locally.

## Options
| Option | For | Against |
|---|---|---|
| Next.js on Vercel with a hosted Postgres | Familiar | Needs a second free provider for the database; cold starts on the free tier |
| Render or Railway with SQLite | One process | Free tiers sleep, and disk is ephemeral on Render free |
| **Cloudflare Worker serving the SPA and the API, D1 (SQLite) for data** | One deploy, one free provider, `*.workers.dev` URL, no sleep, SQL with migrations, `wrangler dev` runs the same thing locally | D1 is SQLite (no row-level locks; fine at our volume) |

## Decision
Vite + React + TypeScript front end, built to static assets served by the Worker. API in the same Worker using Hono. D1 with SQL migration files checked into `migrations/`.

## Consequences
- The rule engine is plain TypeScript in `shared/` and is imported by both the browser and the Worker, so client and server checks cannot drift.
- No ORM: queries are small and hand-written SQL is easier to review than generated SQL.
