# ResumeRAG Hackathon App

A minimal Node.js + Express + SQLite implementation of Resume upload/search/ask/job match APIs with required hackathon features: pagination, idempotency, rate limits, auth, and open CORS.

## Quickstart

```bash
npm install
npm run seed
npm run start
# open http://localhost:3000
```

Test Credentials:
- Email: admin@mail.com
- Password: admin123

## API Summary

- POST /api/register {email,password,role?}
- POST /api/login {email,password} -> {token}
- POST /api/resumes (multipart form: file) [Idempotency-Key supported, ZIP supported]
- GET /api/resumes?limit=&offset=&q=
- GET /api/resumes/:id
- POST /api/ask {query,k}
- POST /api/jobs {title,description}
- GET /api/jobs/:id
- POST /api/jobs/:id/match {top_n}
- GET /api/health
- GET /api/_meta
- GET /.well-known/hackathon.json

All list endpoints support pagination with `?limit=&offset=` returning `{ items, next_offset }`.

## Idempotency

All POST endpoints accept `Idempotency-Key` header. If repeated, previous response is replayed with `X-Idempotent-Replay: true`.

## Rate Limits

60 req/min/user (by user id or IP). On exceed, 429 `{ "error": { "code": "RATE_LIMIT" } }`.

## Error Format

Uniform error shape:

```json
{ "error": { "code": "FIELD_REQUIRED", "field": "email", "message": "Email is required" } }
```

## PII Redaction & Roles

- Users have roles: `candidate` or `recruiter`.
- PII redaction applied on resume text for non-recruiters. Recruiters see full text.

## Deterministic Ranking

A simple deterministic term-frequency embedding + scoring is used to rank results in `/api/resumes?q=`, `/api/ask`, and `/api/jobs/:id/match`.

## ZIP Bulk Upload

`POST /api/resumes` accepts `.zip` archives and creates multiple resume records from contained files.

## Basic UI

Static pages served from `src/public/`:
- `/` login helper
- `/upload` upload resumes
- `/search` list/search and ask
- `/jobs` create, get, and match

## Notes on Architecture

Express app with middlewares for CORS, rate limiting, idempotency, and uniform errors. SQLite is used with a lightweight helper and simple migrations. Resume parsing uses plaintext; embeddings are JSON term-frequency maps to keep it deterministic and judge-friendly. PII redaction masks emails/phones/addresses for non-recruiters. Matching and ask endpoints reuse the same scoring for consistency. Static HTML pages exercise the APIs without extra frameworks.

## Deploying to Vercel

- The Express app is exported from `src/server.js` (no `app.listen` in production).
- Serverless handler at `src/api/index.js` invokes the Express app and ensures DB init.
- SQLite file resolves to `/tmp/data.sqlite` on serverless; persistence across deployments is not guaranteed. For persistence, point `SQLITE_FILE` env to a mounted volume or use an external DB.
- Static pages under `src/public/` are served by Express in the same function.

Local dev remains unchanged with `npm run dev`.


