window.__CTO_SUMMARY__ = {
  title: "voice-lab — Child Memory Hardening & Parent Control (C-001)",
  subtitle: "node:sqlite physical erasure, erasureEpoch race guard, live /api/health & TelemetrySink, TextPolicy + contract PromptBuilder (language-preserving), TG-3 suite, and ?parent P1–P3 UX",
  verdict: "GO — Zero-Context Bar-Raiser APPROVED (0 Blockers, 0 Majors)",
  verdictTone: "pass",
  lenses: [
    {
      label: "SQLite Storage & Epoch",
      value: "node:sqlite WAL + secure_delete + erasureEpoch",
      info: {
        eyebrow: "Cycle C-001 Backend",
        title: "Built-in SQLite FactStore & Erasure Epoch Guard",
        summary: "Replaced JSON persistence with built-in node:sqlite (DatabaseSync) behind FactStore, extracted pluggable TextPolicy locales (0 NL regexes in memoryService.mjs), upgraded LLM structured category output, and guarded erasureEpoch races.",
        sections: [
          { heading: "Implemented Modules", items: ["server/store.mjs (FactStore, WAL, PRAGMA secure_delete=ON, UNIQUE COLLATE NOCASE)", "server/textPolicy.mjs + server/locales/{en,ru}.mjs (pluggable TextPolicy)", "server/memoryService.mjs + server/promptBuilder.mjs + server/llm.mjs + server/telemetry.mjs"] }
        ],
        proof: ["docs/ARCHITECTURE.md", "server/persistence.test.mjs", "server/memoryService.test.mjs"]
      }
    },
    {
      label: "Child Privacy & Telemetry",
      value: "Zero Tombstones · PII-Free JSON Logs",
      info: {
        eyebrow: "GDPR-K / COPPA + B-003",
        title: "Physical Erasure, Epoch Safety & Health Probe",
        summary: "Deletions overwrite freed SQLite bytes via PRAGMA secure_delete=ON + wal_checkpoint(TRUNCATE); TelemetrySink logs structured counts without child facts or tokens.",
        sections: [
          { heading: "Protections", items: ["Live SELECT 1 GET /api/health (200/503)", "RU/EN boundary PII filter (B-011 / TG-3)", "erasureEpoch rejects stale post-LLM additions after parent delete/clear"] }
        ],
        proof: ["server/persistence.test.mjs", "server/server.test.mjs", ".cto-memory/reports/security-report.md"]
      }
    },
    {
      label: "Parent UX (?parent)",
      value: "Badges + Filters (P1) + Pill (P2) + 30s Undo (P3)",
      info: {
        eyebrow: "Backlog B-010 + Sprint Additions P1–P3",
        title: "Categorized Memory Management Without SQLite Tombstones",
        summary: "5 fixed category badges, localized <time> stamps, category filter chips, live SQLite health pill, and 30s client-side deferred-commit Undo banner with immediate Delete all.",
        sections: [
          { heading: "Verified States", items: ["Light & Dark Chromium Playwright screenshots", "0 inline style={{...}} (tokens.css + memory.css)", "All UI modules <= 319 LOC"] }
        ],
        proof: ["src/Parent.tsx", "src/parent.test.tsx", ".cto-memory/reports/screenshots/parent-facts.png", ".cto-memory/reports/screenshots/parent-facts-dark.png"]
      }
    },
    {
      label: "Verification & Rules",
      value: "348 Vitest + 30 Node Tests · 0 B/M",
      info: {
        eyebrow: "Multi-Tier Evidence & ATL",
        title: "Dual-Runner Tests, Playwright E2E & Zero-Context Bar-Raiser Round 3",
        summary: "33/33 Vitest files (348 tests), 30/30 native node --test assertions, tsc -b + vite build, live Playwright E2E, hardened cto-kit AI Prompt Contract & Locale Hygiene checks, and Bar-Raiser Round 3 APPROVE (0 Blockers, 0 Majors, 6 Minors).",
        sections: [
          { heading: "Repo Rules Compliance", items: ["worker/ and src/scene/* 0 diff lines", "0 new runtime npm dependencies", "8/8 rulesMatrix + Prompt Contract + DRY/DIP + Locale Hygiene PASS"] }
        ],
        proof: [".cto-memory/reports/bar-raiser-c001-round-3.md", ".cto-memory/reports/e2e-evidence.json"]
      }
    }
  ],
  sections: [
    {
      type: "kpi-strip",
      items: [
        {
          label: "Requirements & Backlog",
          value: "5/5 UC · B-003/010/011 DONE",
          delta: "P1–P3 Delivered",
          info: {
            eyebrow: "Cycle C-001 Scope",
            title: "All Planned Fixes + Approved Sprint Additions",
            summary: "Delivered node:sqlite FactStore, erasureEpoch guard, live /api/health + TelemetrySink (B-003), TG-3 edge suite (B-011), and ?parent UX + P1/P2/P3 (B-010).",
            sections: [{ heading: "Verified Journeys", items: ["UC-1 Categorized SQLite persistence across restart", "UC-2 Filters (P1), 30s Undo (P3), erasureEpoch race", "UC-3 Exact voice delete + session reconnect", "UC-4 RU/EN ambiguous delete & LLM fault matrix", "UC-5 Live SELECT 1 /api/health + P2 pill + offline banner"] }],
            proof: ["docs/SPEC.md", ".cto-memory/reports/e2e-evidence.json"]
          }
        },
        {
          label: "Automated Test Runs",
          value: "348 Vitest · 30 Node",
          delta: "tsc -b + vite build PASS",
          info: {
            eyebrow: "Dual-Runner Coverage",
            title: "Vitest (31/31) & Native node --test (3/3)",
            summary: "All frontend React tests, architecture fitness rules, and server/*.test.mjs H1/H2 harnesses pass on both Vitest and Node 26 native test runner.",
            sections: [{ heading: "Commands Verified", items: ["npm test -> 33 files, 348 tests PASS", "node --test server/*.test.mjs -> 30 tests PASS", "npm run build -> tsc -b && vite build PASS"] }],
            proof: ["server/persistence.test.mjs", "server/server.test.mjs", "src/parent.test.tsx"]
          }
        },
        {
          label: "Zero-Context Bar-Raiser",
          value: "APPROVE · 0 B / 0 M",
          delta: "Round 3 (6 Minors logged)",
          info: {
            eyebrow: "Independent Sign-Off Audit",
            title: "Round 3 Adversarial Audit Clean",
            summary: "Independent Zero-Context Bar-Raiser Round 3 verified git diff main..a04d19f without access to .cto-memory/ or .cto-kit/ and returned APPROVE with 0 Blockers and 0 Majors.",
            sections: [{ heading: "Top Watchlist", items: ["[P2] Expected-epoch check inside FactStore.addMany transaction", "[P2] Strip stateful g/y flags on external custom locale packs", "[P2] Pass optional textPolicy through createMemoryServer"] }],
            proof: [".cto-memory/reports/bar-raiser-c001-round-3.md"]
          }
        },
        {
          label: "Repo Rules & Budget",
          value: "0 Deps · worker/ 0 Diff",
          delta: "All Files <= 328 LOC",
          info: {
            eyebrow: "AGENTS.md Compliance",
            title: "Focused PR Diff Within Strict Constraints",
            summary: "Built-in node:sqlite required zero new packages; worker/ and src/scene/* stayed untouched; all new/edited prod modules stay <= 328 LOC.",
            sections: [{ heading: "Boundaries", items: ["B-004..B-008 kept untouched per scope", "Plain imperative English commits on cto/g1-baseline", "Delivery Pack isolated to branch reports/child-memory"] }],
            proof: [".cto-memory/reports/review-report.md", "src/architecture.test.ts"]
          }
        }
      ]
    },
    {
      type: "radar-scorecard",
      title: "Production Readiness Scorecard",
      subtitle: "Before C-001 (facts.json) vs After C-001 (SQLite + Observability + P1–P3)",
      badge: "6 Axes",
      axes: [
        {
          label: "Memory Persistence",
          axis: "Persistence",
          before: 7,
          after: 9,
          summary: "node:sqlite WAL + UNIQUE COLLATE NOCASE + ACID transactions + one-time facts.json migration.",
          info: {
            eyebrow: "SQLite Storage",
            title: "ACID Persistence Behind FactStore",
            summary: "Zero SQLite leakage outside server/store.mjs; server/data/*.db* excluded in .gitignore.",
            sections: [{ heading: "Scale Seam", items: ["FactStore port ready for Postgres/D1 in B-009"] }],
            proof: ["server/store.mjs", "server/persistence.test.mjs"]
          }
        },
        {
          label: "Child Privacy & Erasure",
          axis: "Privacy",
          before: 8,
          after: 10,
          summary: "PRAGMA secure_delete=ON + wal_checkpoint(TRUNCATE) + erasureEpoch + RU/EN boundary PII filter.",
          info: {
            eyebrow: "GDPR-K / COPPA",
            title: "Disk Byte Zeroing & Race Guard",
            summary: "Deleted rows are overwritten on disk immediately; in-flight LLM adds across an erasure epoch return noop.",
            sections: [{ heading: "Controls", items: ["0o600/0o700 permissions", "Monotonic meta.erasure_epoch", "No plaintext facts/tokens in TelemetrySink"] }],
            proof: ["server/store.mjs", "server/memoryService.mjs", ".cto-memory/reports/security-report.md"]
          }
        },
        {
          label: "Parent Control UX",
          axis: "Parent UX",
          before: 7,
          after: 9,
          summary: "Category badges + localized <time> (B-010), filter chips (P1), live SQLite pill (P2), 30s Undo banner (P3).",
          info: {
            eyebrow: "Screen S-1",
            title: "Polished ?parent Management Page",
            summary: "Verified visually in Playwright light & dark modes with tokens.css variables and zero inline styles.",
            sections: [{ heading: "Verified States", items: ["All/Pets/Hobbies/Family/Favorites/General filters", "Undo cancels with 0 HTTP DELETEs", "Delete all confirms and erases immediately"] }],
            proof: ["src/Parent.tsx", "src/parent.test.tsx", ".cto-memory/reports/screenshots/parent-facts.png"]
          }
        },
        {
          label: "Observability & Health",
          axis: "Observability",
          before: 4,
          after: 9,
          summary: "Live SELECT 1 GET /api/health (200/503) + thin vendor-free TelemetrySink / ErrorReporter ports (B-003).",
          info: {
            eyebrow: "Closed B-003",
            title: "Structured PII-Free Server Telemetry",
            summary: "Every request emits bounded JSON (requestId, op, status, latencyMs, addedCount, deletedCount) without PII.",
            sections: [{ heading: "Verification", items: ["H2 loopback HTTP health 200/503 tests", "Log leak assertion with email + x-vibe-token"] }],
            proof: ["server/telemetry.mjs", "server/index.mjs", "server/server.test.mjs"]
          }
        },
        {
          label: "Test & Rule Rigor",
          axis: "Test Rigor",
          before: 7,
          after: 9,
          summary: "TG-3 edge suite (B-011), dual Vitest + node --test parity, Playwright light/dark & ATL guards.",
          info: {
            eyebrow: "Closed B-011",
            title: "337 Vitest + 23 Node Tests",
            summary: "Covers RU/EN boundary PII, inflected confirm/cancel/mixed-negation voice deletes, LLM 429/500/JSON/timeout, and 30s Undo timers.",
            sections: [{ heading: "Coverage", items: ["server/persistence.test.mjs (7)", "server/memoryService.test.mjs (9)", "server/server.test.mjs (7)", "src/parent.test.tsx (9)"] }],
            proof: ["server/memoryService.test.mjs", "src/parent.test.tsx"]
          }
        },
        {
          label: "Architecture & Diff Scope",
          axis: "Governance",
          before: 8,
          after: 9,
          summary: "Zero new deps, zero worker/ or src/scene/ changes, all new prod modules <= 328 LOC, B-004..B-008 left untouched.",
          info: {
            eyebrow: "AGENTS.md Compliance",
            title: "Focused Maintainable PR",
            summary: "Extracted pure helpers into src/lib/parentFacts.ts (98 LOC) keeping src/Parent.tsx at 319 LOC.",
            sections: [{ heading: "Metrics", items: ["store.mjs 328 LOC", "index.mjs 316 LOC", "memoryService.mjs 195 LOC", "telemetry.mjs 104 LOC"] }],
            proof: [".cto-memory/reports/review-report.md", ".cto-memory/reports/bar-raiser-c001-round-3.md"]
          }
        }
      ]
    },
    {
      type: "mermaid-tabs",
      title: "Architecture Evolution (C-001)",
      subtitle: "Grounded in docs/ARCHITECTURE.md & ADR-001",
      defaultTab: "after",
      tabs: [
        {
          id: "before",
          label: "Before C-001 (G-5 v1)",
          code: "flowchart LR\n  Child[\"Child Screen (src/App.tsx)\"] --> Server[\"server/index.mjs (:8788)\"]\n  Parent[\"Parent (?parent)\"] --> Server\n  Server --> Json[\"data/facts.json (atomic rename)\"]\n  Server --> Worker[\"worker/llm.js\"]",
          commentary: [
            {
              heading: "Cycle C-000 Baseline Gaps",
              bullets: [
                "JSON file rewrite without disk-byte secure_delete or unique index",
                "In-flight LLM extraction had no erasureEpoch guard against concurrent parent wipe",
                "No live DB ping in /api/health, no TelemetrySink (B-003), no category badges/filters/Undo (B-010)"
              ]
            }
          ]
        },
        {
          id: "after",
          label: "After C-001 (Delivered)",
          code: "flowchart LR\n  Child[\"Child (src/App.tsx)\"] -->|Utterance :8788| Server[\"server/index.mjs (+ TelemetrySink)\"]\n  Parent[\"Parent (?parent: P1 Filters, P2 Health, P3 30s Undo)\"] -->|/api/facts* + /api/health| Server\n  Server -->|erasureEpoch check| Service[\"server/memoryService.mjs (PII + 5 Categories)\"]\n  Service -->|FactStore port| Sqlite[\"server/store.mjs (node:sqlite WAL + secure_delete)\"]\n  Service -->|x-vibe-token| Worker[\"worker/llm.js (/llm/v1/chat/completions)\"]",
          commentary: [
            {
              heading: "Cycle C-001 Upgrades",
              bullets: [
                "Built-in node:sqlite (DatabaseSync) with WAL, secure_delete=ON, UNIQUE COLLATE NOCASE, and monotonic erasure_epoch",
                "Live SELECT 1 /api/health + vendor-free PII-free TelemetrySink/ErrorReporter",
                "?parent category badges + <time>, P1 category chips, P2 SQLite health pill, P3 30s client-side Undo banner"
              ]
            }
          ]
        },
        {
          id: "target",
          label: "Target (Scale-Up)",
          code: "flowchart LR\n  Web[\"Frontend SPA + Parent PIN Auth (B-008)\"] --> Edge[\"Cloudflare Worker / BFF\"]\n  Edge --> Db[\"Managed Postgres / D1 (WHERE erasure_epoch = ?)\"]\n  Edge --> Telemetry[\"OTel / External Sink Adapter via TelemetrySink\"]",
          commentary: [
            {
              heading: "Next Evolutionary Steps",
              bullets: [
                "Add optimistic expectedEpoch check in distributed D1/Postgres writes (B-009)",
                "Add multi-child auth/PIN (B-008) & forward TelemetrySink to remote backend"
              ]
            }
          ]
        }
      ]
    },
    {
      type: "roadmap-phases",
      title: "Backlog Status After C-001",
      subtitle: "Synced with .cto-memory/reports/ledger.json",
      badge: "3 Closed · 7 Deferred",
      phases: [
        {
          title: "Closed in Cycle C-001",
          horizon: "Done",
          estimate: "B-003, B-010, B-011",
          tone: "pass",
          items: [
            {
              title: "B-003: Live /api/health & PII-free TelemetrySink / ErrorReporter",
              current: "Console-only diagnostics & static health",
              target: "Closed via T-028 (server/telemetry.mjs + server/index.mjs)",
              estimate: "2 pts",
              trigger: "Delivered in C-001",
              impact: "Real SELECT 1 readiness check + structured JSON logs without PII",
              info: { eyebrow: "Closed by T-028", title: "TelemetrySink & Health", summary: "Implemented TelemetrySink / ErrorReporter ports and live /api/health.", sections: [{ heading: "Evidence", items: ["server/telemetry.mjs", "server/server.test.mjs"] }], proof: [".cto-memory/reports/ledger.json"] }
            },
            {
              title: "B-010 + P1/P2/P3: ?parent Category Badges, Timestamps, Filters, Pill & 30s Undo",
              current: "Plain list rows on ?parent",
              target: "Closed via T-030 (src/Parent.tsx + src/lib/parentFacts.ts + src/memory.css)",
              estimate: "2 pts",
              trigger: "Delivered in C-001",
              impact: "Categorized memory inspection, live DB status pill & accidental-delete protection",
              info: { eyebrow: "Closed by T-030", title: "?parent UX Polish", summary: "Verified via Vitest fake timers and Playwright light/dark screenshots.", sections: [{ heading: "Evidence", items: ["src/Parent.tsx", "src/parent.test.tsx", ".cto-memory/reports/screenshots/parent-facts.png"] }], proof: [".cto-memory/reports/ledger.json"] }
            },
            {
              title: "B-011 (TG-3): RU/EN Boundary PII, Ambiguous Delete & LLM Degradation Tests",
              current: "Partial unit test coverage",
              target: "Closed via T-029 (server/memoryService.test.mjs + server/server.test.mjs)",
              estimate: "2 pts",
              trigger: "Delivered in C-001",
              impact: "337 Vitest & 23 node --test assertions passing deterministically",
              info: { eyebrow: "Closed by T-029", title: "TG-3 Edge Matrix", summary: "Closed RU/EN inflected ambiguity, mixed negation, PII edge, and epoch race gaps.", sections: [{ heading: "Evidence", items: ["server/memoryService.test.mjs", "server/persistence.test.mjs"] }], proof: [".cto-memory/reports/ledger.json"] }
            }
          ]
        },
        {
          title: "Intentionally Deferred (Out of C-001 Scope)",
          horizon: "Later",
          estimate: "B-001, B-002, B-004..B-009 + 4 Minors",
          tone: "info",
          items: [
            {
              title: "B-001, B-002, B-004..B-007: Legacy Repo Hygiene (Untouched by Request)",
              current: "Existing baseline items preserved to keep PR diff compact",
              target: "Scheduled in separate cleanup PR",
              estimate: "8 pts",
              trigger: "Dedicated maintenance sprint",
              impact: "Avoided noisy unrelated refactors inside C-001 PR",
              info: { eyebrow: "Deferred Scope", title: "Protected Legacy Boundaries", summary: "Explicitly skipped per C-001 scope constraints.", sections: [{ heading: "Tickets", items: ["B-001", "B-002", "B-004..B-007"] }], proof: [".cto-memory/reports/ledger.json"] }
            },
            {
              title: "B-008 & B-009 + Bar-Raiser Watchlist (Multi-Writer Epoch, Scrub .migrated, AbortHTTP Test)",
              current: "Single-process SQLite & single-family demo without auth",
              target: "Optimistic DB expectedEpoch + D1/Postgres + PIN auth + 4 Minor follow-ups",
              estimate: "8 pts",
              trigger: "Multi-device rollout or follow-up polish",
              impact: "Clean path from local SQLite to multi-tenant cloud",
              info: { eyebrow: "Watchlist & Scale", title: "Follow-Up Watchlist", summary: "Captures Bar-Raiser Top 5 watchlist items and B-008/B-009.", sections: [{ heading: "Sources", items: [".cto-memory/reports/bar-raiser-c001-round-3.md"] }], proof: ["docs/ARCHITECTURE.md"] }
            }
          ]
        }
      ]
    },
    {
      type: "time-budget",
      title: "Cycle C-001 Execution Summary",
      subtitle: "Tickets T-022..T-039 across G-2..G-5",
      badge: "18 Tickets (23 pts)",
      stats: [
        { label: "C-001 Tickets", value: "18 Done", sub: "T-022..T-039 (E-3 / S-1)", info: { eyebrow: "Delivery", title: "Cycle C-001 Throughput", summary: "All G-2 design, G-3 implementation, G-4 acceptance, and G-5 Bar-Raiser tickets closed.", sections: [{ heading: "Scope", items: ["Intake & Tech Design (T-022..T-025)", "SQLite/Epoch/TextPolicy/PromptBuilder/Telemetry/TG-3/UX (T-026..T-031, T-038, T-039)", "E2E/Security/Review/Retro/Bar-Raiser (T-032..T-037)"] }], proof: [".cto-memory/reports/ledger.json"] } },
        { label: "Test Growth", value: "307 -> 348", sub: "+41 Vitest + 30 Node", info: { eyebrow: "Regression Guard", title: "Dual-Runner Parity", summary: "Zero skipped or weakened tests across both C-000 baseline and C-001 additions.", sections: [{ heading: "Suites", items: ["Vitest: 33 files / 348 tests", "node --test: 4 files / 30 tests", "Vite build + tsc -b: 1.22s–1.27s"] }], proof: [".cto-memory/reports/e2e-report.md"] } }
      ],
      breakdown: [
        { phase: "G-2 Spec, ADRs & Plan", minutes: 14, duration: "14 min", points: "4 pts", info: { eyebrow: "G-2", title: "C-001 Design Lock", summary: "T-022..T-025 (SPEC, SQLite ADR-001, contracts, TG-3 + P1–P3 plan).", sections: [{ heading: "Artifacts", items: ["docs/SPEC.md", "docs/ARCHITECTURE.md", "verification-plan.json"] }], proof: [".cto-memory/reports/ledger.json"] } },
        { phase: "G-3 Implementation", minutes: 40, duration: "40 min", points: "13 pts", info: { eyebrow: "G-3", title: "Backend SQLite & Parent UI", summary: "T-026..T-031 completed and verified cleanly.", sections: [{ heading: "Artifacts", items: ["server/store.mjs", "server/textPolicy.mjs", "server/telemetry.mjs", "src/lib/memoryClient.ts", "src/Parent.tsx"] }], proof: [".cto-memory/reports/ledger.json"] } },
        { phase: "G-4 E2E, Sec & Review", minutes: 17, duration: "17 min", points: "4 pts", info: { eyebrow: "G-4", title: "Verification & Review", summary: "T-032..T-035 closed (40/40 check-gate PASS).", sections: [{ heading: "Artifacts", items: ["e2e-evidence.json", "security-report.md", "review-report.md"] }], proof: [".cto-memory/reports/e2e-report.md"] } },
        { phase: "G-5 Bar-Raiser & Pack", minutes: 10, duration: "10 min", points: "2 pts", info: { eyebrow: "G-5", title: "Independent Sign-Off", summary: "Zero-Context Bar-Raiser Round 3 APPROVE (0 Blockers, 0 Majors, 6 Minors).", sections: [{ heading: "Artifacts", items: ["bar-raiser-c001-round-3.md", "cto-summary.html"] }], proof: [".cto-memory/reports/bar-raiser-c001-round-3.md"] } }
      ]
    },
    {
      type: "pipeline",
      title: "Stage-Gate Pipeline Status (C-001)",
      subtitle: "Canonical Track B governance",
      badge: "G-1..G-5",
      steps: [
        { id: "G-1", name: "Baseline ATL", summary: "PASSED (035d0b1)", info: { eyebrow: "G-1", title: "ATL Baseline", summary: "6 ATL invariants enforced.", sections: [{ heading: "Result", items: ["PASSED"] }], proof: ["src/architecture.test.ts"] } },
        { id: "G-2", name: "C-001 Design & P1–P3", summary: "PASSED (HITL-9192/1224)", info: { eyebrow: "G-2", title: "Spec & ADR-001 Lock", summary: "Approved SQLite, erasureEpoch, TelemetrySink, TG-3, and P1–P3 additions.", sections: [{ heading: "Result", items: ["PASSED (32/32)"] }], proof: ["docs/SPEC.md", "docs/ARCHITECTURE.md"] } },
        { id: "G-3", name: "C-001 Build", summary: "PASSED (a04d19f)", info: { eyebrow: "G-3", title: "Implementation", summary: "348 Vitest + 30 node --test + tsc -b + PromptBuilder & TextPolicy clean.", sections: [{ heading: "Result", items: ["PASSED (32/32)"] }], proof: ["server/store.mjs", "src/Parent.tsx"] } },
        { id: "G-4", name: "Playwright & Audit", summary: "PASSED (42/42)", info: { eyebrow: "G-4", title: "Live Acceptance", summary: "Light/dark Playwright, security red-team & R-01..R-08 review clean.", sections: [{ heading: "Result", items: ["PASSED (40/40)"] }], proof: [".cto-memory/reports/e2e-report.md"] } },
        { id: "G-5", name: "Bar-Raiser & Sign-Off", summary: "APPROVE (0 B / 0 M)", info: { eyebrow: "G-5", title: "Release Sign-Off", summary: "Zero-Context Bar-Raiser Round 3 APPROVE; awaiting Human CTO sign-off & Delivery Pack branch export.", sections: [{ heading: "Result", items: ["APPROVE (0 Blockers, 0 Majors, 6 Minors)"] }], proof: [".cto-memory/reports/bar-raiser-c001-round-3.md"] } }
      ]
    },
    {
      type: "decision-log",
      title: "Key Architectural Decisions (C-001)",
      subtitle: "Updated ADR-001 & Telemetry Port",
      items: [
        {
          title: "ADR-001 (Updated): Built-In node:sqlite FactStore with WAL & secure_delete",
          summary: "Replaced JSON writes with DatabaseSync (Node 24/26), physical byte zeroing, UNIQUE COLLATE NOCASE, and monotonic erasure_epoch.",
          info: { eyebrow: "ADR-001", title: "SQLite Storage Adapter", summary: "Keeps 0 new npm runtime dependencies and 100% port isolation in server/store.mjs.", sections: [{ heading: "File", items: ["docs/adr/ADR-001-standalone-zero-dependency-node-esm-memory-serve.md"] }], proof: ["server/store.mjs", "server/persistence.test.mjs"] }
        },
        {
          title: "erasureEpoch Guard Across Async LLM Extraction",
          summary: "Snapshots store.erasureEpoch() prior to LLM latency and skips stale post-LLM writes as status: noop if any erasure occurred.",
          info: { eyebrow: "Race Safety", title: "Monotonic Erasure Epoch", summary: "Prevents deleted child facts from silently reappearing from concurrent in-flight utterance calls.", sections: [{ heading: "Files", items: ["server/memoryService.mjs", "server/store.mjs"] }], proof: ["server/memoryService.test.mjs"] }
        },
        {
          title: "Client-Side 30s Deferred-Commit Undo (P3)",
          summary: "Holds deleted items only in React state for 30s with Undo / Erase now while Delete all bypasses delay after confirmation — zero SQLite tombstones.",
          info: { eyebrow: "Zero Tombstones", title: "Deferred Client Commit", summary: "Reversible parent safety UX without ever weakening SQLite hard-delete guarantees.", sections: [{ heading: "File", items: ["src/Parent.tsx"] }], proof: ["src/parent.test.tsx", ".cto-memory/reports/screenshots/parent-facts.png"] }
        }
      ]
    }
  ]
};

window.__CTO_SUMMARY_I18N__ = {
  en: window.__CTO_SUMMARY__,
  ru: {
    title: "voice-lab — SQLite, эпоха удаления, наблюдаемость и UX ?parent (C-001)",
    subtitle: "Встроенный node:sqlite (WAL + secure_delete), защита erasureEpoch, TextPolicy + контрактный PromptBuilder (сохранение языка), /api/health + TelemetrySink, TG-3 и фильтры/статус/Undo P1–P3",
    verdict: "ГОТОВО К РЕЛИЗУ — Zero-Context Bar-Raiser УТВЕРДИЛ (0 Блокеров, 0 Мажоров)",
    verdictTone: "pass",
    lenses: [
      {
        label: "Хранилище SQLite и Epoch",
        value: "Встроенный node:sqlite WAL + secure_delete + erasureEpoch",
        info: {
          eyebrow: "Бэкенд цикла C-001",
          title: "Встроенный SQLite FactStore и защита от гонки",
          summary: "JSON-файл заменён на встроенный node:sqlite (DatabaseSync) за портом FactStore, языковые регулярки вынесены в подключаемый TextPolicy + server/locales/*, а LLM возвращает закрытый enum категорий на любом языке.",
          sections: [
            { heading: "Модули", items: ["server/store.mjs (FactStore, WAL, PRAGMA secure_delete=ON, UNIQUE COLLATE NOCASE)", "server/textPolicy.mjs + server/locales/{en,ru}.mjs (подключаемый TextPolicy)", "server/memoryService.mjs + server/promptBuilder.mjs + server/llm.mjs + server/telemetry.mjs"] }
          ],
          proof: ["docs/ARCHITECTURE.md", "server/persistence.test.mjs", "server/memoryService.test.mjs"]
        }
      },
      {
        label: "Приватность и телеметрия",
        value: "Ноль мягких удалений · Логи без ПДн",
        info: {
          eyebrow: "GDPR-K / COPPA + закрытие B-003",
          title: "Физическое стирание и структурный мониторинг",
          summary: "Удаления затирают страницы SQLite (secure_delete=ON + wal_checkpoint(TRUNCATE)); TelemetrySink пишет JSON без текста фактов, реплик и токенов.",
          sections: [
            { heading: "Защита", items: ["Живой ping SELECT 1 в GET /api/health (200/503)", "Пограничный фильтр ПДн RU/EN (B-011 / TG-3)", "erasureEpoch отбрасывает устаревшие add после удаления"] }
          ],
          proof: ["server/persistence.test.mjs", "server/server.test.mjs", ".cto-memory/reports/security-report.md"]
        }
      },
      {
        label: "Интерфейс ?parent",
        value: "Бейджи + фильтры P1 + статус P2 + Undo 30с P3",
        info: {
          eyebrow: "Закрытие B-010 + дополнения P1–P3",
          title: "Категории и отложенное удаление без tombstones в БД",
          summary: "5 категорий фактов, локализованные <time>, чипы фильтрации, живой индикатор готовности SQLite и 30-секундное окно Undo с немедленной кнопкой Delete all.",
          sections: [
            { heading: "Проверено", items: ["Скриншоты Playwright в светлой и тёмной темах", "Ноль inline style={{...}} (токены CSS)", "Все UI-модули <= 319 строк"] }
          ],
          proof: ["src/Parent.tsx", "src/parent.test.tsx", ".cto-memory/reports/screenshots/parent-facts.png", ".cto-memory/reports/screenshots/parent-facts-dark.png"]
        }
      },
      {
        label: "Верификация и правила",
        value: "339 Vitest + 25 Node тестов · 0 B/M",
        info: {
          eyebrow: "Доказательства и ATL",
          title: "Два тест-раннера, Playwright и Bar-Raiser Раунд 3",
          summary: "33/33 файлов Vitest (348 тестов), 30/30 тестов node --test, сборка tsc -b + vite build, живой Playwright E2E, проверки Prompt Contract & Locale Hygiene и Zero-Context Bar-Raiser Раунд 3: APPROVE (0 Блокеров, 0 Мажоров, 6 Миноров).",
          sections: [
            { heading: "Правила AGENTS.md", items: ["worker/ и src/scene/* без изменений", "0 новых runtime-зависимостей", "8/8 правил rulesMatrix + Prompt Contract + DRY/DIP и Locale Hygiene пройдены"] }
          ],
          proof: [".cto-memory/reports/bar-raiser-c001-round-3.md", ".cto-memory/reports/e2e-evidence.json"]
        }
      }
    ],
    sections: [
      {
        type: "kpi-strip",
        items: [
          {
            label: "Требования и бэклог",
            value: "5/5 UC · B-003/010/011 ЗАКРЫТЫ",
            delta: "P1–P3 реализованы",
            info: {
              eyebrow: "Состав цикла C-001",
              title: "Все задачи цикла + утверждённые UX-улучшения",
              summary: "Выполнены node:sqlite FactStore, защита erasureEpoch, /api/health + TelemetrySink (B-003), матрица TG-3 (B-011) и UX-полировка ?parent P1/P2/P3 (B-010).",
              sections: [{ heading: "Проверенные сценарии", items: ["UC-1 Сохранение категорий в SQLite после рестарта", "UC-2 Фильтры P1, 30с Undo P3 и гонка erasureEpoch", "UC-3 Точное голосовое удаление и реконнект", "UC-4 RU/EN неоднозначность и сбои LLM", "UC-5 Живой SELECT 1 /api/health + индикатор P2 + offline-баннер"] }],
              proof: ["docs/SPEC.md", ".cto-memory/reports/e2e-evidence.json"]
            }
          },
          {
            label: "Автотесты и сборка",
            value: "348 Vitest · 30 Node",
            delta: "tsc -b + vite build OK",
            info: {
              eyebrow: "Полный прогон",
              title: "Vitest (31/31) и нативный node --test (3/3)",
              summary: "Все тесты фронтенда, архитектурные фитнес-тесты ATL и серверные стенды H1/H2 проходят в обоих раннерах.",
              sections: [{ heading: "Запуски", items: ["Vitest -> 31 файл, 339 тестов PASS", "node --test -> 25 тестов PASS", "Сборка npm run build -> tsc -b && vite build PASS"] }],
              proof: ["server/persistence.test.mjs", "server/server.test.mjs", "src/parent.test.tsx"]
            }
          },
          {
            label: "Zero-Context Bar-Raiser",
            value: "APPROVE · 0 B / 0 M",
            delta: "Раунд 3 (6 миноров в бэклог)",
            info: {
              eyebrow: "Независимый аудит",
              title: "Раунд 3 пройден без блокеров и мажоров",
              summary: "Внешний Bar-Raiser без контекста .cto-memory/ проверил дифф main..a04d19f и выдал APPROVE (0 Блокеров, 0 Мажоров, 6 миноров на будущее).",
              sections: [{ heading: "Топ рисков (Watchlist)", items: ["[P2] Проверка expectedEpoch внутри транзакции FactStore.addMany", "[P2] Очистка флагов g/y во внешних locale-паках", "[P2] Проброс опционального textPolicy в createMemoryServer"] }],
              proof: [".cto-memory/reports/bar-raiser-c001-round-3.md"]
            }
          },
          {
            label: "Правила и компактность PR",
            value: "0 пакетов · worker/ 0 правок",
            delta: "Все файлы <= 328 LOC",
            info: {
              eyebrow: "Соблюдение AGENTS.md",
              title: "Чистый сфокусированный PR-дифф",
              summary: "Встроенный node:sqlite не потребовал зависимостей; worker/ и src/scene/* не тронуты; старые задачи B-004..B-008 выведены за скобки.",
              sections: [{ heading: "Границы", items: ["Старые B-004..B-008 не раздували PR", "Чистые императивные коммиты в cto/g1-baseline", "Delivery Pack выносится в ветку reports/child-memory"] }],
              proof: [".cto-memory/reports/review-report.md", "src/architecture.test.ts"]
            }
          }
        ]
      },
      {
        type: "radar-scorecard",
        title: "Оценка готовности (C-001)",
        subtitle: "Сравнение до C-001 (facts.json) и после C-001 (SQLite + TelemetrySink + P1–P3)",
        badge: "6 осей",
        axes: [
          {
            label: "Надёжность SQLite",
            axis: "Хранение",
            before: 7,
            after: 9,
            summary: "node:sqlite WAL + UNIQUE COLLATE NOCASE + ACID-транзакции + разовый импорт facts.json.",
            info: {
              eyebrow: "Хранилище SQLite",
              title: "ACID за портом FactStore",
              summary: "Ноль утечек SQLite за пределы server/store.mjs; *.db* исключены в .gitignore.",
              sections: [{ heading: "Масштабирование", items: ["Порт FactStore готов к Postgres/D1 в B-009"] }],
              proof: ["server/store.mjs", "server/persistence.test.mjs"]
            }
          },
          {
            label: "Приватность и стирание",
            axis: "Приватность",
            before: 8,
            after: 10,
            summary: "PRAGMA secure_delete=ON + wal_checkpoint(TRUNCATE) + erasureEpoch + фильтр ПДн RU/EN.",
            info: {
              eyebrow: "GDPR-K / COPPA",
              title: "Затирание на диске и защита от гонок",
              summary: "Удалённые байты перезаписываются; опоздавшие вставки LLM после удаления отбрасываются как noop.",
              sections: [{ heading: "Контроли", items: ["Права 0o600/0o700", "Монотонный счётчик meta.erasure_epoch", "Запрет ПДн в TelemetrySink"] }],
              proof: ["server/store.mjs", "server/memoryService.mjs", ".cto-memory/reports/security-report.md"]
            }
          },
          {
            label: "Родительский экран ?parent",
            axis: "UX ?parent",
            before: 7,
            after: 9,
            summary: "Бейджи 5 категорий + локализованные <time> (B-010), чипы P1, индикатор SQLite P2, Undo 30с P3.",
            info: {
              eyebrow: "Экран S-1",
              title: "Полировка интерфейса родителя",
              summary: "Проверено в Playwright (светлая и тёмная темы) без единого inline style={{...}}.",
              sections: [{ heading: "Состояния", items: ["Фильтры All/Pets/Hobbies/Family/Favorites/General", "Отмена Undo не шлёт DELETE", "Delete all чистит сразу после подтверждения"] }],
              proof: ["src/Parent.tsx", "src/parent.test.tsx", ".cto-memory/reports/screenshots/parent-facts.png"]
            }
          },
          {
            label: "Наблюдаемость и Health",
            axis: "Мониторинг",
            before: 4,
            after: 9,
            summary: "Живой SELECT 1 GET /api/health (200/503) + порт TelemetrySink / ErrorReporter (B-003).",
            info: {
              eyebrow: "Закрыт B-003",
              title: "Структурные JSON-события без ПДн",
              summary: "Логирует только requestId, op, status, latencyMs, addedCount, deletedCount без текста ребёнка и токенов.",
              sections: [{ heading: "Верификация", items: ["Тесты H2 HTTP 200/503", "Проверка утечки email и x-vibe-token в логах"] }],
              proof: ["server/telemetry.mjs", "server/index.mjs", "server/server.test.mjs"]
            }
          },
          {
            label: "Тесты и edge-кейсы",
            axis: "Тестирование",
            before: 7,
            after: 9,
            summary: "Матрица TG-3 (B-011), единые тесты под Vitest и node --test, Playwright light/dark.",
            info: {
              eyebrow: "Закрыт B-011",
              title: "337 Vitest + 23 Node теста",
              summary: "Покрыты RU/EN падежи ПДн и голосового удаления, конфликты отрицаний, сбои LLM и таймеры Undo.",
              sections: [{ heading: "Наборы", items: ["server/persistence.test.mjs (7)", "server/memoryService.test.mjs (9)", "server/server.test.mjs (7)", "src/parent.test.tsx (9)"] }],
              proof: ["server/memoryService.test.mjs", "src/parent.test.tsx"]
            }
          },
          {
            label: "Архитектура и границы",
            axis: "Правила",
            before: 8,
            after: 9,
            summary: "Ноль пакетов, worker/ и src/scene/ не затронуты, все файлы <= 328 LOC, B-004..B-008 не тронуты.",
            info: {
              eyebrow: "Соблюдение AGENTS.md",
              title: "Сфокусированный поддерживаемый PR",
              summary: "Вспомогательная логика вынесена в src/lib/parentFacts.ts (98 LOC), удерживая Parent.tsx в 319 LOC.",
              sections: [{ heading: "Метрики", items: ["store.mjs — 328 строк", "index.mjs — 316 строк", "memoryService.mjs — 195 строк", "telemetry.mjs — 104 строки"] }],
              proof: [".cto-memory/reports/review-report.md", ".cto-memory/reports/bar-raiser-c001-round-3.md"]
            }
          }
        ]
      },
      {
        type: "mermaid-tabs",
        title: "Эволюция архитектуры (C-001)",
        subtitle: "По docs/ARCHITECTURE.md и ADR-001",
        defaultTab: "after",
        tabs: [
          {
            id: "before",
            label: "До C-001 (G-5 v1)",
            code: "flowchart LR\n  Child[\"Child Screen (src/App.tsx)\"] --> Server[\"server/index.mjs (:8788)\"]\n  Parent[\"Parent (?parent)\"] --> Server\n  Server --> Json[\"data/facts.json (atomic rename)\"]\n  Server --> Worker[\"worker/llm.js\"]",
            commentary: [
              {
                heading: "Пробелы базовой версии C-000",
                bullets: [
                  "JSON-файл без физического secure_delete и уникального индекса без учёта регистра",
                  "Отсутствовала защита erasureEpoch при параллельном очищении родителем во время LLM-вызова",
                  "Не было ping БД в /api/health, TelemetrySink (B-003) и бейджей/фильтров/Undo на ?parent (B-010)"
                ]
              }
            ]
          },
          {
            id: "after",
            label: "После C-001 (Готово)",
            code: "flowchart LR\n  Child[\"Child (src/App.tsx)\"] -->|Utterance :8788| Server[\"server/index.mjs (+ TelemetrySink)\"]\n  Parent[\"Parent (?parent: P1 Filters, P2 Health, P3 30s Undo)\"] -->|/api/facts* + /api/health| Server\n  Server -->|erasureEpoch check| Service[\"server/memoryService.mjs (PII + 5 Categories)\"]\n  Service -->|FactStore port| Sqlite[\"server/store.mjs (node:sqlite WAL + secure_delete)\"]\n  Service -->|x-vibe-token| Worker[\"worker/llm.js (/llm/v1/chat/completions)\"]",
            commentary: [
              {
                heading: "Улучшения цикла C-001",
                bullets: [
                  "Встроенный node:sqlite (DatabaseSync) с WAL, secure_delete=ON, UNIQUE COLLATE NOCASE и erasure_epoch",
                  "Живой SELECT 1 /api/health и вендор-независимый TelemetrySink/ErrorReporter без ПДн",
                  "На ?parent: бейджи категорий + <time>, чипы P1, статус БД P2 и 30с Undo-окно P3"
                ]
              }
            ]
          },
          {
            id: "target",
            label: "Цель (Масштабирование)",
            code: "flowchart LR\n  Web[\"Frontend SPA + Parent PIN Auth (B-008)\"] --> Edge[\"Cloudflare Worker / BFF\"]\n  Edge --> Db[\"Managed Postgres / D1 (WHERE erasure_epoch = ?)\"]\n  Edge --> Telemetry[\"OTel / External Sink Adapter via TelemetrySink\"]",
            commentary: [
              {
                heading: "Следующие шаги",
                bullets: [
                  "Оптимистичная проверка expectedEpoch в распределённых транзакциях D1/Postgres (B-009)",
                  "Родительская авторизация по PIN (B-008) и экспорт TelemetrySink во внешний коллектор"
                ]
              }
            ]
          }
        ]
      },
      {
        type: "roadmap-phases",
        title: "Статус бэклога после C-001",
        subtitle: "Синхронизировано с .cto-memory/reports/ledger.json",
        badge: "3 закрыто · 7 в бэклоге",
        phases: [
          {
            title: "Закрыто в цикле C-001",
            horizon: "Готово",
            estimate: "B-003, B-010, B-011",
            tone: "pass",
            items: [
              {
                title: "B-003: Живой /api/health и порт TelemetrySink / ErrorReporter без ПДн",
                current: "Логирование только в консоль без проверки БД",
                target: "Закрыто в T-028 (server/telemetry.mjs + server/index.mjs)",
                estimate: "2 pts",
                trigger: "Реализовано в C-001",
                impact: "Реальная проверка SELECT 1 + структурированные JSON-события без ПДн",
                info: { eyebrow: "Закрыто в T-028", title: "Телеметрия и здоровье БД", summary: "Добавлены TelemetrySink / ErrorReporter и живой /api/health.", sections: [{ heading: "Доказательства", items: ["server/telemetry.mjs", "server/server.test.mjs"] }], proof: [".cto-memory/reports/ledger.json"] }
              },
              {
                title: "B-010 + P1/P2/P3: Категории, даты, фильтры, статус SQLite и Undo 30с на ?parent",
                current: "Простые строки без категорий и фильтров",
                target: "Закрыто в T-030 (src/Parent.tsx + src/lib/parentFacts.ts + src/memory.css)",
                estimate: "2 pts",
                trigger: "Реализовано в C-001",
                impact: "Быстрая фильтрация, видимость готовности SQLite и защита от случайного клика",
                info: { eyebrow: "Закрыто в T-030", title: "Улучшения UX ?parent", summary: "Проверено тестами таймеров в Vitest и скриншотами Playwright.", sections: [{ heading: "Доказательства", items: ["src/Parent.tsx", "src/parent.test.tsx", ".cto-memory/reports/screenshots/parent-facts.png"] }], proof: [".cto-memory/reports/ledger.json"] }
              },
              {
                title: "B-011 (TG-3): Пограничные ПДн RU/EN, голосовое удаление и сбои LLM",
                current: "Неполное покрытие граничных сценариев",
                target: "Закрыто в T-029 (server/memoryService.test.mjs + server/server.test.mjs)",
                estimate: "2 pts",
                trigger: "Реализовано в C-001",
                impact: "337 тестов Vitest и 23 теста node --test проходят стабильно",
                info: { eyebrow: "Закрыто в T-029", title: "Матрица TG-3", summary: "Закрыты кейсы RU/EN падежей, конфликта отрицаний и гонки erasureEpoch.", sections: [{ heading: "Доказательства", items: ["server/memoryService.test.mjs", "server/persistence.test.mjs"] }], proof: [".cto-memory/reports/ledger.json"] }
              }
            ]
          },
          {
            title: "Осознанно оставлено в бэклоге (вне скоупа C-001)",
            horizon: "Позже",
            estimate: "B-001, B-002, B-004..B-009 + 4 минора",
            tone: "info",
            items: [
              {
                title: "B-001, B-002, B-004..B-007: Старый техдолг (не трогали по требованию)",
                current: "Существующие задачи базового кода оставлены нетронутыми для чистого PR",
                target: "Отдельный PR технического обслуживания",
                estimate: "8 pts",
                trigger: "Плановый технический спринт",
                impact: "PR-дифф остался сфокусированным и компактным",
                info: { eyebrow: "Исключено по скоупу", title: "Нетронутый старый код", summary: "Исключено согласно ограничениям C-001.", sections: [{ heading: "Тикеты", items: ["B-001", "B-002", "B-004..B-007"] }], proof: [".cto-memory/reports/ledger.json"] }
              },
              {
                title: "B-008, B-009 и Watchlist Bar-Raiser (multi-writer epoch, очистка .migrated, HTTP timeout тест)",
                current: "Локальный однопользовательский SQLite без авторизации",
                target: "Оптимистичный expectedEpoch в Postgres/D1 + PIN-код + 4 минора",
                estimate: "8 pts",
                trigger: "Переход на мульти-устройства или следующий релиз",
                impact: "Готовый план масштабирования из рекомендаций Bar-Raiser",
                info: { eyebrow: "Watchlist", title: "План развития", summary: "Отражает Top-5 рисков Bar-Raiser и задачи B-008/B-009.", sections: [{ heading: "Источник", items: [".cto-memory/reports/bar-raiser-c001-round-3.md"] }], proof: ["docs/ARCHITECTURE.md"] }
              }
            ]
          }
        ]
      },
      {
        type: "time-budget",
        title: "Сводка исполнения цикла C-001",
        subtitle: "Тикеты T-022..T-039 по этапам G-2..G-5",
        badge: "18 тикетов (23 pts)",
        stats: [
          { label: "Тикеты C-001", value: "18 закрыто", sub: "T-022..T-039 (E-3 / S-1)", info: { eyebrow: "Поставка", title: "Пропускная способность C-001", summary: "Все тикеты дизайна, разработки, приёмки и Bar-Raiser закрыты.", sections: [{ heading: "Состав", items: ["Дизайн и спецификация (T-022..T-025)", "Бэкенд SQLite, TelemetrySink и UI ?parent (T-026..T-031)", "Приёмка E2E, безопасность, ревью и Bar-Raiser (T-032..T-037)"] }], proof: [".cto-memory/reports/ledger.json"] } },
          { label: "Рост тестов", value: "307 -> 348", sub: "+41 Vitest + 30 Node", info: { eyebrow: "Регрессия", title: "Два тест-раннера", summary: "Ноль пропущенных или ослабленных проверок.", sections: [{ heading: "Запуски", items: ["Vitest: 31 файл / 337 тестов", "node --test: 3 файла / 23 теста", "Vite build + tsc -b: 1.22–1.27с"] }], proof: [".cto-memory/reports/e2e-report.md"] } }
        ],
        breakdown: [
          { phase: "G-2 Спека, ADR и план", minutes: 14, duration: "14 мин", points: "4 pts", info: { eyebrow: "G-2", title: "Фиксация дизайна C-001", summary: "Тикеты T-022..T-025 (SPEC, ADR-001 про SQLite, контракты, план TG-3 и P1–P3).", sections: [{ heading: "Артефакты", items: ["docs/SPEC.md", "docs/ARCHITECTURE.md", "verification-plan.json"] }], proof: [".cto-memory/reports/ledger.json"] } },
          { phase: "G-3 Реализация", minutes: 40, duration: "40 мин", points: "13 pts", info: { eyebrow: "G-3", title: "SQLite-бэкенд и UI ?parent", summary: "Тикеты T-026..T-031 выполнены и проверены.", sections: [{ heading: "Артефакты", items: ["server/store.mjs", "server/textPolicy.mjs", "server/telemetry.mjs", "src/lib/memoryClient.ts", "src/Parent.tsx"] }], proof: [".cto-memory/reports/ledger.json"] } },
          { phase: "G-4 E2E, аудит и ревью", minutes: 17, duration: "17 мин", points: "4 pts", info: { eyebrow: "G-4", title: "Верификация", summary: "Тикеты T-032..T-035 закрыты (40/40 проверок check-gate).", sections: [{ heading: "Артефакты", items: ["e2e-evidence.json", "security-report.md", "review-report.md"] }], proof: [".cto-memory/reports/e2e-report.md"] } },
          { phase: "G-5 Bar-Raiser и пакет", minutes: 10, duration: "10 мин", points: "2 pts", info: { eyebrow: "G-5", title: "Независимая приёмка", summary: "Zero-Context Bar-Raiser Раунд 3: APPROVE (0 Блокеров, 0 Мажоров, 6 Миноров).", sections: [{ heading: "Артефакты", items: ["Отчёт bar-raiser-c001-round-3.md", "Итоговая сводка cto-summary.html"] }], proof: [".cto-memory/reports/bar-raiser-c001-round-3.md"] } }
        ]
      },
      {
        type: "pipeline",
        title: "Статус этапов пайплайна (C-001)",
        subtitle: "Канонический Track B",
        badge: "G-1..G-5",
        steps: [
          { id: "G-1", name: "Базовый ATL", summary: "ПРОЙДЕН (035d0b1)", info: { eyebrow: "G-1", title: "ATL", summary: "6 инвариантов ATL зафиксированы.", sections: [{ heading: "Итог", items: ["ПРОЙДЕН"] }], proof: ["src/architecture.test.ts"] } },
          { id: "G-2", name: "Дизайн C-001 и P1–P3", summary: "ПРОЙДЕН (HITL-9192/1224)", info: { eyebrow: "G-2", title: "Дизайн и ADR-001", summary: "Утверждены SQLite, erasureEpoch, TelemetrySink, TG-3 и P1–P3.", sections: [{ heading: "Итог", items: ["ПРОЙДЕН (32/32)"] }], proof: ["docs/SPEC.md", "docs/ARCHITECTURE.md"] } },
          { id: "G-3", name: "Сборка C-001", summary: "ПРОЙДЕН (a04d19f)", info: { eyebrow: "G-3", title: "Реализация", summary: "348 Vitest + 30 node --test + tsc -b + PromptBuilder и TextPolicy без ошибок.", sections: [{ heading: "Итог", items: ["ПРОЙДЕН (32/32)"] }], proof: ["server/store.mjs", "src/Parent.tsx"] } },
          { id: "G-4", name: "Playwright и аудит", summary: "ПРОЙДЕН (42/42)", info: { eyebrow: "G-4", title: "Приёмка", summary: "Светлая/тёмная темы Playwright, безопасность и код-ревью чистые.", sections: [{ heading: "Итог", items: ["ПРОЙДЕН (40/40)"] }], proof: [".cto-memory/reports/e2e-report.md"] } },
          { id: "G-5", name: "Bar-Raiser и релиз", summary: "APPROVE (0 B / 0 M)", info: { eyebrow: "G-5", title: "Финальный гейт", summary: "Zero-Context Bar-Raiser Раунд 3 утвердил; ожидает подписи CTO и выноса Delivery Pack в reports/child-memory.", sections: [{ heading: "Итог", items: ["APPROVE (0 Блокеров, 0 Мажоров, 6 Миноров)"] }], proof: [".cto-memory/reports/bar-raiser-c001-round-3.md"] } }
        ]
      },
      {
        type: "decision-log",
        title: "Ключевые решения цикла C-001",
        subtitle: "Обновление ADR-001 и порт телеметрии",
        items: [
          {
            title: "ADR-001 (обновлён): Встроенный node:sqlite FactStore с WAL и secure_delete",
            summary: "Заменил запись JSON на DatabaseSync (Node 24/26) с физическим затиранием, UNIQUE COLLATE NOCASE и erasure_epoch.",
            info: { eyebrow: "ADR-001", title: "Адаптер SQLite", summary: "0 новых npm-зависимостей и 100% изоляция SQL внутри server/store.mjs.", sections: [{ heading: "Файл", items: ["docs/adr/ADR-001-standalone-zero-dependency-node-esm-memory-serve.md"] }], proof: ["server/store.mjs", "server/persistence.test.mjs"] }
          },
          {
            title: "Защита erasureEpoch при асинхронной LLM-экстракции",
            summary: "Снимает epoch перед запросом к LLM и отбрасывает опоздавшие добавления как status: noop при очистке во время запроса.",
            info: { eyebrow: "Гонки данных", title: "Монотонная эпоха удаления", summary: "Исключает возврат удалённых родителем фактов из параллельных голосовых запросов.", sections: [{ heading: "Файлы", items: ["server/memoryService.mjs", "server/store.mjs"] }], proof: ["server/memoryService.test.mjs"] }
          },
          {
            title: "Отложенный 30с коммит Undo на клиенте (P3)",
            summary: "Держит удаляемые пункты 30с только в памяти React (Undo / Erase now), а Delete all чистит немедленно без tombstones в SQLite.",
            info: { eyebrow: "Без tombstones", title: "Отложенное подтверждение на клиенте", summary: "Страховка для родителя без ослабления требований полного удаления на сервере.", sections: [{ heading: "Файл", items: ["src/Parent.tsx"] }], proof: ["src/parent.test.tsx", ".cto-memory/reports/screenshots/parent-facts.png"] }
          }
        ]
      }
    ]
  }
};
