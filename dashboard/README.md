# HTH Insights (web dashboard)

An Angular + TypeScript dashboard for HTH accounts: saved product checks, verdicts, review trust, price
history and answers from real reviews. **Work in progress:** the full README comes in Phase 8.

## Run it

Needs **Node 24 LTS** (or 22.22.3+). From this `dashboard/` folder:

```powershell
npm install
npm run start:live
```

Open http://localhost:4200. `start:live` uses the live backend; `npm start` uses a local backend at
`http://127.0.0.1:8000`.

## Checks

```powershell
npm run lint
npm run typecheck
npm test
npm run build
```

Docs: [discovery](docs/DISCOVERY.md) · [design decisions](docs/DESIGN.md) · [learning notes](docs/LEARNING_NOTES.md)
