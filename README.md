# QueueCTL

A minimal, production-grade CLI background job queue with workers, retries (exponential backoff), DLQ, persistence, and config.

## Tech
- Node.js (ESM)
- SQLite (better-sqlite3)

## Install
```bash
git clone <your-repo> && cd queuectl
npm i
npm run init
