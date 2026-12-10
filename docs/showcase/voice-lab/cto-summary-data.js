window.__CTO_SUMMARY__ = {
  title: "voice-lab — Persistent Child Memory, Voice Deletion & Parent Control (main -> a04d19f)",
  subtitle: "Full PR delta across C-000 & C-001: node:sqlite storage, erasureEpoch guard, PromptBuilder & TextPolicy, TelemetrySink, and ?parent P1–P3 UX",
  verdict: "GO — Zero-Context Bar-Raiser Round 3 APPROVED (0 Blockers, 0 Majors)",
  verdictTone: "pass",
  lenses: [
    {
      label: "Storage & Physical Erasure",
      value: "node:sqlite WAL + secure_delete + erasureEpoch",
      info: {
        eyebrow: "Data Durability & Privacy",
        title: "Zero-Dep SQLite FactStore & Erasure Epoch Guard",
        summary: "Built from zero persistence on main to built-in node:sqlite (DatabaseSync) behind FactStore with WAL, PRAGMA secure_delete=ON byte zeroing, UNIQUE COLLATE NOCASE, one-time facts.json migration, and monotonic erasureEpoch race protection.",
        sections: [
          { heading: "Implemented Modules", items: ["server/store.mjs (325 LOC — FactStore port, WAL, secure_delete)", "server/memoryService.mjs (169 LOC — erasureEpoch guard & DI)", "server/telemetry.mjs (107 LOC — TelemetrySink / ErrorReporter ports)"] }
        ],
        proof: ["docs/ARCHITECTURE.md", "server/persistence.test.mjs", "server/memoryService.test.mjs"]
      }
    },
    {
      label: "AI Contracts & Pluggable Text",
      value: "PromptBuilder + json_schema + TextPolicy DI",
      info: {
        eyebrow: "Contract-Driven AI Pipeline",
        title: "Sanitized Prompts, Native Language & Pluggable Locales",
        summary: "Replaced static prompt on main with pure contract-driven PromptBuilder (PROMPT_VERSION, NFKC/zero-width normalizeUntrustedText, strict json_schema, <untrusted_input>/<child_memory_facts>, utterance-language preservation) and declarative server/locales/{en,ru}.mjs packs.",
        sections: [
          { heading: "Protections", items: ["server/promptBuilder.mjs (PROMPT_VERSION, json_schema)", "src/lib/persona.ts (<child_memory_facts> delimiter isolation)", "server/textPolicy.mjs + server/locales/{en,ru}.mjs (0 hardcoded NL regexes in service)"] }
        ],
        proof: ["server/promptBuilder.test.mjs", "src/lib/persona.test.ts", ".cto-memory/reports/security-report.md"]
      }
    },
    {
      label: "Parent & Child UX (?parent)",
      value: "Single/Batch/All + Filters (P1) + Pill (P2) + 30s Undo (P3)",
      info: {
        eyebrow: "Screen S-1 & Live Session Sync",
        title: "Fail-Open Voice Chat & Zero-Tombstone Parent Control",
        summary: "Added full ?parent page with 5 category badges, localized <time> stamps (B-010), category filters (P1), live SQLite health pill (P2), 30s Undo banner (P3), and automatic VoiceSession reconnect on voice deletion.",
        sections: [
          { heading: "Verified States", items: ["Light & Dark Chromium Playwright screenshots", "0 inline style={{...}} (tokens.css + memory.css)", "Fail-open Memory server offline banner keeps child voice active"] }
        ],
        proof: ["src/Parent.tsx", "src/parent.test.tsx", ".cto-memory/reports/screenshots/parent-facts.png", ".cto-memory/reports/screenshots/parent-facts-dark.png"]
      }
    },
    {
      label: "Verification & Governance",
      value: "348 Vitest + 30 Node Tests · 0 B/M",
      info: {
        eyebrow: "Full PR Evidence (main -> a04d19f)",
        title: "Dual-Runner Tests, Playwright E2E & Bar-Raiser Round 3",
        summary: "Grew test suite from 294 to 348 Vitest tests (33/33 files) + 30 native node --test assertions, clean tsc -b && vite build (1.08s), live Playwright E2E, hardened cto-kit checks, and Bar-Raiser Round 3 APPROVE (0 Blockers, 0 Majors, 6 Minors).",
        sections: [
          { heading: "Repo Rules Compliance", items: ["worker/ and src/scene/* 0 diff lines vs main", "0 new runtime npm dependencies", "8/8 rulesMatrix + Prompt Contract + DRY/DIP + Locale Hygiene PASS"] }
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
          value: "7/7 FR · 5/5 UC · B-003/010/011 DONE",
          delta: "Full PR + P1–P3 Delivered",
          info: {
            eyebrow: "End-to-End Traceability",
            title: "100% Spec & Sprint Coverage Across C-000 + C-001",
            summary: "Delivered all functional requirements, parent/voice workflows, SQLite hardening, PromptBuilder & TextPolicy contracts, TelemetrySink (B-003), TG-3 matrix (B-011), and ?parent P1–P3 polish (B-010).",
            sections: [{ heading: "Verified Journeys", items: ["UC-1 Categorized native-language persistence in SQLite", "UC-2 Parent ?parent filters (P1), 30s Undo (P3) & Delete all", "UC-3 Exact voice delete + live VoiceSession reconnect", "UC-4 RU/EN ambiguous delete & LLM fault matrix", "UC-5 Live SELECT 1 /api/health + P2 pill + offline banner"] }],
            proof: ["docs/SPEC.md", ".cto-memory/reports/e2e-evidence.json"]
          }
        },
        {
          label: "Automated Tests vs main",
          value: "294 -> 348 Vitest · +30 Node",
          delta: "tsc -b + vite build 1.08s",
          info: {
            eyebrow: "Dual-Runner Coverage",
            title: "Vitest (33/33 Files) & Native node --test (4/4 Suites)",
            summary: "Added 54 Vitest tests and 30 direct Node assertions on top of baseline main with zero skipped or weakened checks.",
            sections: [{ heading: "Commands Verified", items: ["npm test -> 33 files, 348 tests PASS", "node --test server/*.test.mjs -> 30 tests PASS", "npm run build -> tsc -b && vite build (1.08s) PASS"] }],
            proof: ["server/persistence.test.mjs", "server/promptBuilder.test.mjs", "src/parent.test.tsx"]
          }
        },
        {
          label: "Zero-Context Bar-Raiser",
          value: "APPROVE · 0 B / 0 M",
          delta: "Round 3 (6 Minors logged)",
          info: {
            eyebrow: "Independent Sign-Off Audit",
            title: "Round 3 Adversarial Audit Clean on a04d19f",
            summary: "Independent Zero-Context Bar-Raiser audited git diff main..a04d19f without reading .cto-memory/ or .cto-kit/ and returned APPROVE with 0 Blockers and 0 Majors.",
            sections: [{ heading: "Top Watchlist", items: ["[P0] Live exploratory RU+EN check with active Worker token", "[P1] Extract App.tsx reconnect queue out of LEGACY_LOC_ALLOWLIST", "[P1] Maintain <=350 LOC headroom in store.mjs / Parent.tsx / index.mjs"] }],
            proof: [".cto-memory/reports/bar-raiser-c001-round-3.md"]
          }
        },
        {
          label: "Repo Rules & Constraints",
          value: "0 Deps · worker/ 0 Diff",
          delta: "All New Prod Files <= 325 LOC",
          info: {
            eyebrow: "AGENTS.md Compliance",
            title: "Strict Boundary & Supply-Chain Discipline",
            summary: "Zero new runtime npm dependencies (Node built-in node:sqlite + node:http only), zero diffs in worker/ or src/scene/, zero rAF renders, and untouched legacy debt B-004..B-008.",
            sections: [{ heading: "Boundaries", items: ["Legacy B-001/002/004..009 preserved in backlog", "Plain imperative English commits on cto/g1-baseline", "Delivery Pack published cleanly outside target repo in cto-kit"] }],
            proof: [".cto-memory/reports/review-report.md", "src/architecture.test.ts"]
          }
        }
      ]
    },
    {
      type: "radar-scorecard",
      title: "Production Readiness Scorecard (main -> a04d19f)",
      subtitle: "Before PR (main baseline) vs After PR (SQLite + PromptBuilder + TextPolicy + Observability + ?parent)",
      badge: "6 Axes",
      axes: [
        {
          label: "Memory Persistence",
          axis: "Persistence",
          before: 10,
          after: 90,
          summary: "From zero server storage on main to node:sqlite WAL + UNIQUE COLLATE NOCASE + ACID transactions + one-time facts.json migration.",
          info: {
            eyebrow: "SQLite Storage (+80%)",
            title: "ACID Persistence Behind FactStore",
            summary: "Zero SQLite leakage outside server/store.mjs; server/data/*.db* excluded in .gitignore.",
            sections: [{ heading: "Scale Seam", items: ["FactStore port with storageKind ready for Postgres/D1 in B-009"] }],
            proof: ["server/store.mjs", "server/persistence.test.mjs"]
          }
        },
        {
          label: "Child Privacy, Prompts & Erasure",
          axis: "Privacy",
          before: 40,
          after: 95,
          summary: "From static prompt on main to PRAGMA secure_delete=ON + wal_checkpoint(TRUNCATE) + erasureEpoch + PromptBuilder sanitization + TextPolicy PII.",
          info: {
            eyebrow: "GDPR-K / COPPA (+55%)",
            title: "Physical Erasure, Race Guard & Prompt Isolation",
            summary: "Deleted bytes are overwritten on disk immediately; in-flight LLM writes across an erasure epoch return noop; untrusted inputs are normalized and XML-delimited.",
            sections: [{ heading: "Controls", items: ["0o600/0o700 permissions & meta.erasure_epoch", "NFKC + zero-width normalizeUntrustedText + <untrusted_input>/<child_memory_facts>", "VoiceSession stop->start reconnect on voice deletion"] }],
            proof: ["server/store.mjs", "server/promptBuilder.mjs", "src/lib/persona.ts", ".cto-memory/reports/security-report.md"]
          }
        },
        {
          label: "Parent Control UX",
          axis: "Parent UX",
          before: 10,
          after: 90,
          summary: "From no parent UI on main to full ?parent page: category badges + localized <time> (B-010), filter chips (P1), live health pill (P2), 30s Undo banner (P3).",
          info: {
            eyebrow: "Screen S-1 (+80%)",
            title: "Complete ?parent Management Page",
            summary: "Verified visually in Playwright light & dark modes with tokens.css variables and zero inline styles.",
            sections: [{ heading: "Verified States", items: ["Single, multi-select, and confirmed Delete all actions", "All/Pets/Hobbies/Family/Favorites/General filter chips", "30s client-side Undo/Erase now with zero SQLite tombstones"] }],
            proof: ["src/Parent.tsx", "src/parent.test.tsx", ".cto-memory/reports/screenshots/parent-facts.png"]
          }
        },
        {
          label: "Observability & Health",
          axis: "Observability",
          before: 20,
          after: 90,
          summary: "From no backend telemetry on main to live SELECT 1 GET /api/health (200/503) + thin vendor-free TelemetrySink / ErrorReporter ports (B-003).",
          info: {
            eyebrow: "Closed B-003 (+70%)",
            title: "Structured PII-Free Server Telemetry",
            summary: "Every HTTP call emits bounded JSON (requestId, op, status, latencyMs, addedCount, deletedCount) without child text or tokens.",
            sections: [{ heading: "Verification", items: ["H2 loopback HTTP health 200/503 tests", "Log leak assertions with email + x-vibe-token"] }],
            proof: ["server/telemetry.mjs", "server/index.mjs", "server/server.test.mjs"]
          }
        },
        {
          label: "Test & Rule Rigor",
          axis: "Test Rigor",
          before: 50,
          after: 92,
          summary: "From 294 baseline tests to 348 Vitest + 30 Node tests, TG-3 RU/EN matrix (B-011), PromptBuilder/persona tests, Playwright E2E & ATL guards.",
          info: {
            eyebrow: "Closed B-011 (+42%)",
            title: "348 Vitest + 30 Node Tests",
            summary: "Covers H1 SQLite persistence, H2 HTTP/LLM json_schema & abort timeout, RU/EN boundary PII, inflected voice delete, PromptBuilder sanitization, and P1–P3 React UI.",
            sections: [{ heading: "Coverage", items: ["server/persistence.test.mjs (7) + server/memoryService.test.mjs (10)", "server/promptBuilder.test.mjs (5) + server/server.test.mjs (8)", "src/parent.test.tsx (9) + src/lib/persona.test.ts (4)"] }],
            proof: ["server/memoryService.test.mjs", "server/promptBuilder.test.mjs", "src/parent.test.tsx"]
          }
        },
        {
          label: "Architecture & Diff Scope",
          axis: "Governance",
          before: 50,
          after: 92,
          summary: "From zero ATL checks on main to automated architecture tests, hexagonal ports (FactStore, TextPolicy, PromptBuilder, TelemetrySink), 0 deps & worker/ untouched.",
          info: {
            eyebrow: "AGENTS.md Compliance (+42%)",
            title: "Modular Hexagonal Architecture",
            summary: "Every new/modified production module respects <= 350 LOC, DRY single-source constants, and strict tsc -b with zero type escapes.",
            sections: [{ heading: "Metrics", items: ["store.mjs 325, index.mjs 315, Parent.tsx 319", "memoryService.mjs 169, llm.mjs 130, promptBuilder.mjs 113", "textPolicy.mjs 112, telemetry.mjs 107, persona.ts 48 LOC"] }],
            proof: [".cto-memory/reports/review-report.md", ".cto-memory/reports/bar-raiser-c001-round-3.md"]
          }
        }
      ]
    },
    {
      type: "mermaid-tabs",
      title: "Architecture Evolution (main -> a04d19f)",
      subtitle: "Grounded in docs/ARCHITECTURE.md & ADRs",
      defaultTab: "after",
      tabs: [
        {
          id: "before",
          label: "Before (main)",
          code: "flowchart LR\n  Child[\"Child Browser (src/App.tsx, Static SYSTEM_PROMPT)\"] --> Pipe[\"VoiceSession (ElevenLabs / Deepgram)\"]\n  Pipe --> Worker[\"worker/index.js (Token + /llm/v1/*)\"]\n  Child --> Scene[\"src/scene/* (rAF, refs only)\"]",
          commentary: [
            {
              heading: "Baseline Limitations on main",
              bullets: [
                "No persistent backend, SQLite database, or server/ health/telemetry existed for child facts",
                "SYSTEM_PROMPT was static (src/lib/persona.ts) with no parent ?parent deletion screen or voice deletion"
              ]
            }
          ]
        },
        {
          id: "after",
          label: "After (Delivered PR)",
          code: "flowchart LR\n  Child[\"Child (src/App.tsx + persona.ts)\"] -->|Utterance :8788| Server[\"server/index.mjs (+ TelemetrySink)\"]\n  Parent[\"Parent (?parent: P1 Filters, P2 Health, P3 30s Undo)\"] -->|/api/facts* + /api/health| Server\n  Server -->|erasureEpoch check| Service[\"server/memoryService.mjs (DI)\"]\n  Service -->|FactStore port| Sqlite[\"server/store.mjs (node:sqlite WAL + secure_delete)\"]\n  Service -->|TextPolicy DI| Locales[\"server/textPolicy.mjs + server/locales/{en,ru}\"]\n  Service -->|PromptBuilder + json_schema| Llm[\"server/llm.mjs -> worker/llm.js\"]",
          commentary: [
            {
              heading: "Full PR Capabilities Delivered",
              bullets: [
                "Standalone :8788 memory server with node:sqlite (WAL, secure_delete=ON), monotonic erasureEpoch, live /api/health & PII-free TelemetrySink",
                "Contract-driven PromptBuilder (PROMPT_VERSION, normalizeUntrustedText, strict json_schema, same-language preservation) & pluggable TextPolicy locales",
                "?parent category badges, localized <time>, P1 filter chips, P2 health pill, and P3 30s Undo + VoiceSession live reconnect on deletion"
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
              heading: "Next Evolutionary Steps (Backlog B-008/B-009)",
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
      title: "Backlog Status After Full PR",
      subtitle: "Synced with .cto-memory/reports/ledger.json",
      badge: "3 Closed · 7 Deferred",
      phases: [
        {
          title: "Closed Across PR (B-003, B-010, B-011)",
          horizon: "Done",
          estimate: "B-003, B-010, B-011",
          tone: "pass",
          items: [
            {
              title: "B-003: Live /api/health & PII-free TelemetrySink / ErrorReporter",
              current: "No backend health probe or structured telemetry on main",
              target: "Closed via T-028 (server/telemetry.mjs + server/index.mjs)",
              estimate: "2 pts",
              trigger: "Delivered in PR",
              impact: "Real SELECT 1 readiness check + structured JSON logs without PII or tokens",
              info: { eyebrow: "Closed by T-028", title: "TelemetrySink & Health", summary: "Implemented TelemetrySink / ErrorReporter ports and live /api/health.", sections: [{ heading: "Evidence", items: ["server/telemetry.mjs", "server/server.test.mjs"] }], proof: [".cto-memory/reports/ledger.json"] }
            },
            {
              title: "B-010 + P1/P2/P3: ?parent Category Badges, Timestamps, Filters, Pill & 30s Undo",
              current: "No ?parent management screen on main",
              target: "Closed via T-030 (src/Parent.tsx + src/lib/parentFacts.ts + src/memory.css)",
              estimate: "2 pts",
              trigger: "Delivered in PR",
              impact: "Categorized memory inspection, live DB status pill & accidental-delete protection",
              info: { eyebrow: "Closed by T-030", title: "?parent UX & Polish", summary: "Verified via Vitest fake timers and Playwright light/dark screenshots.", sections: [{ heading: "Evidence", items: ["src/Parent.tsx", "src/parent.test.tsx", ".cto-memory/reports/screenshots/parent-facts.png"] }], proof: [".cto-memory/reports/ledger.json"] }
            },
            {
              title: "B-011 (TG-3): RU/EN Boundary PII, Ambiguous Delete & LLM Degradation Tests",
              current: "Zero memory pipeline tests on main",
              target: "Closed via T-029 + T-038 + T-039 (348 Vitest + 30 Node tests)",
              estimate: "2 pts",
              trigger: "Delivered in PR",
              impact: "348 Vitest & 30 node --test assertions passing deterministically",
              info: { eyebrow: "Closed by T-029", title: "TG-3 & Prompt Contracts", summary: "Covers RU/EN PII, ambiguous delete confirmation, epoch races, TextPolicy locales, and PromptBuilder.", sections: [{ heading: "Evidence", items: ["server/memoryService.test.mjs", "server/promptBuilder.test.mjs", "src/lib/persona.test.ts"] }], proof: [".cto-memory/reports/ledger.json"] }
            }
          ]
        },
        {
          title: "Intentionally Deferred (Unchanged Legacy & Future Scope)",
          horizon: "Later",
          estimate: "B-001, B-002, B-004..B-009 + 6 Minors",
          tone: "info",
          items: [
            {
              title: "B-001, B-002, B-004..B-007: Legacy Repo Hygiene (Untouched by Request)",
              current: "Existing main baseline items preserved to keep PR diff focused",
              target: "Scheduled in separate cleanup PR",
              estimate: "8 pts",
              trigger: "Dedicated maintenance sprint",
              impact: "Avoided unrelated refactors in legacy worker/ & App.tsx",
              info: { eyebrow: "Deferred Scope", title: "Protected Legacy Boundaries", summary: "Intentionally out of scope to preserve minimal PR diff.", sections: [{ heading: "Tickets", items: ["B-001", "B-002", "B-004..B-007"] }], proof: [".cto-memory/reports/ledger.json"] }
            },
            {
              title: "B-008 & B-009 + Bar-Raiser Round 3 Minors (D1/Postgres, PIN Auth, Defense-in-Depth PII)",
              current: "Single-process SQLite & unauthenticated demo mode",
              target: "Managed Postgres/D1 expectedEpoch + PIN auth + 6 Minor polish items",
              estimate: "8 pts",
              trigger: "Multi-device rollout or follow-up polish",
              impact: "Clear roadmap from local SQLite MVP to multi-tenant cloud",
              info: { eyebrow: "Watchlist & Scale", title: "Follow-Up Watchlist", summary: "Captures Bar-Raiser Round 3 watchlist items and B-008/B-009.", sections: [{ heading: "Sources", items: [".cto-memory/reports/bar-raiser-c001-round-3.md"] }], proof: ["docs/ARCHITECTURE.md"] }
            }
          ]
        }
      ]
    },
    {
      type: "time-budget",
      title: "Full PR Execution Summary (main -> a04d19f)",
      subtitle: "Derived from ledger.json across T-001..T-039 (C-000 MVP + C-001 Hardening)",
      badge: "39 Tickets (49 pts)",
      stats: [
        { label: "Total Logged Work", value: "190 min", sub: "39 Tickets (T-001..T-039)", info: { eyebrow: "Throughput", title: "Full Branch Delivery", summary: "Covers G-1 ATL baseline, C-000 MVP build + Bar-Raiser, and C-001 SQLite/Telemetry/TextPolicy/PromptBuilder hardening.", sections: [{ heading: "Metrics", items: ["39 completed tickets (49 story pts)", "~3.9 min/pt average"] }], proof: [".cto-memory/reports/ledger.json"] } },
        { label: "Test Growth vs main", value: "294 -> 348", sub: "+54 Vitest + 30 Node", info: { eyebrow: "Regression Guard", title: "Dual-Runner Parity", summary: "Every new module & behavior change ships tests; zero skipped or weakened checks.", sections: [{ heading: "Suites", items: ["Vitest: 33 files / 348 tests", "node --test: 4 files / 30 tests", "tsc -b && vite build: 1.08s"] }], proof: [".cto-memory/reports/e2e-report.md"] } }
      ],
      breakdown: [
        { phase: "G-1 ATL & Baseline Audit", minutes: 10, duration: "10 min", points: "3 pts", info: { eyebrow: "G-1", title: "Baseline Governance", summary: "T-001..T-003 committed native Vitest ATL suite on 035d0b1.", sections: [{ heading: "Artifacts", items: ["src/architecture.test.ts", "project-context.md"] }], proof: [".cto-memory/reports/ledger.json"] } },
        { phase: "C-000 MVP Delivery (G-2..G-5 v1)", minutes: 85, duration: "85 min", points: "22 pts", info: { eyebrow: "C-000", title: "Initial Child Memory MVP", summary: "T-004..T-021 built standalone server/, ?parent UI, VoiceSession reconnect, Playwright E2E, and 3 Bar-Raiser rounds.", sections: [{ heading: "Artifacts", items: ["server/*", "src/Parent.tsx", "src/lib/memoryClient.ts"] }], proof: [".cto-memory/reports/ledger.json"] } },
        { phase: "C-001 G-2 Design & Plan", minutes: 20, duration: "20 min", points: "4 pts", info: { eyebrow: "G-2", title: "Hardening & P1–P3 Lock", summary: "T-022..T-025 (SQLite ADR-001, erasureEpoch, TelemetrySink, TG-3, P1–P3, AMD-001 PromptBuilder).", sections: [{ heading: "Artifacts", items: ["docs/SPEC.md", "docs/ARCHITECTURE.md", "verification-plan.json"] }], proof: [".cto-memory/reports/ledger.json"] } },
        { phase: "C-001 + AMD-001 G-3 Build", minutes: 46, duration: "46 min", points: "14 pts", info: { eyebrow: "G-3", title: "SQLite, TextPolicy, PromptBuilder & UI", summary: "T-026..T-031, T-038 (TextPolicy locales) and T-039 (PromptBuilder, PROMPT_VERSION, language preservation) verified.", sections: [{ heading: "Artifacts", items: ["server/store.mjs", "server/promptBuilder.mjs", "server/textPolicy.mjs", "src/Parent.tsx"] }], proof: [".cto-memory/reports/ledger.json"] } },
        { phase: "C-001 G-4 Acceptance & G-5 Sign-Off", minutes: 29, duration: "29 min", points: "6 pts", info: { eyebrow: "G-4 + G-5", title: "Verification & Bar-Raiser Round 3", summary: "T-032..T-037: Playwright light/dark, Security, Review, and Zero-Context Bar-Raiser Round 3 APPROVE (0 B / 0 M).", sections: [{ heading: "Artifacts", items: ["e2e-evidence.json", "bar-raiser-c001-round-3.md", "cto-summary.html"] }], proof: [".cto-memory/reports/bar-raiser-c001-round-3.md"] } }
      ]
    },
    {
      type: "pipeline",
      title: "Stage-Gate Pipeline Status (Full PR)",
      subtitle: "Canonical Track B across C-000 & C-001",
      badge: "G-1..G-5",
      steps: [
        { id: "G-1", name: "Baseline ATL", summary: "PASSED (035d0b1)", info: { eyebrow: "G-1", title: "ATL Baseline", summary: "6 ATL invariants committed before feature code.", sections: [{ heading: "Result", items: ["PASSED"] }], proof: ["src/architecture.test.ts"] } },
        { id: "G-2", name: "Spec & Architecture", summary: "PASSED (HITL-9192/1224)", info: { eyebrow: "G-2", title: "Design & Contracts Lock", summary: "Approved SPEC, ?parent mockup, ADRs, SQLite, TelemetrySink, P1–P3, and PromptBuilder contracts.", sections: [{ heading: "Result", items: ["PASSED"] }], proof: ["docs/SPEC.md", "docs/ARCHITECTURE.md"] } },
        { id: "G-3", name: "Full PR Build", summary: "PASSED (a04d19f)", info: { eyebrow: "G-3", title: "Implementation & AMD-001", summary: "348 Vitest + 30 node --test + tsc -b + 9/9 frozen contract symbols clean.", sections: [{ heading: "Result", items: ["PASSED (35/35)"] }], proof: ["server/store.mjs", "server/promptBuilder.mjs", "src/Parent.tsx"] } },
        { id: "G-4", name: "Playwright & Audit", summary: "PASSED (42/42)", info: { eyebrow: "G-4", title: "Live Acceptance", summary: "Light/dark Playwright, security red-team, AI Prompt Contract & Locale Hygiene, R-01..R-08 review clean.", sections: [{ heading: "Result", items: ["PASSED (42/42)"] }], proof: [".cto-memory/reports/e2e-report.md"] } },
        { id: "G-5", name: "Bar-Raiser & Sign-Off", summary: "PASSED (37/37)", info: { eyebrow: "G-5", title: "Release Sign-Off", summary: "Zero-Context Bar-Raiser Round 3 APPROVE (0 Blockers, 0 Majors, 6 Minors) & Human CTO approved.", sections: [{ heading: "Result", items: ["PASSED (37/37)"] }], proof: [".cto-memory/reports/bar-raiser-c001-round-3.md"] } }
      ]
    },
    {
      type: "decision-log",
      title: "Key Architectural Decisions (main -> a04d19f)",
      subtitle: "ADRs & Contract Hardening",
      items: [
        {
          title: "ADR-001: Built-In node:sqlite FactStore with WAL & secure_delete",
          summary: "Standalone :8788 server using Node 24/26 DatabaseSync (0 npm deps), byte zeroing, UNIQUE COLLATE NOCASE, and monotonic erasure_epoch.",
          info: { eyebrow: "ADR-001", title: "SQLite Storage Adapter", summary: "100% SQL isolation inside server/store.mjs behind FactStore port.", sections: [{ heading: "File", items: ["docs/adr/ADR-001-standalone-zero-dependency-node-esm-memory-serve.md"] }], proof: ["server/store.mjs", "server/persistence.test.mjs"] }
        },
        {
          title: "ADR-002 + PromptBuilder: Worker LLM Proxy with Structured Output & Language Preservation",
          summary: "Reuses Worker /llm/v1/chat/completions untouched while enforcing PROMPT_VERSION, normalizeUntrustedText, <untrusted_input>, strict json_schema, and native-language fact extraction.",
          info: { eyebrow: "ADR-002 & T-039", title: "Contract Prompt Assembly", summary: "Zero English translation bias and resilient prompt-injection boundary.", sections: [{ heading: "Files", items: ["server/promptBuilder.mjs", "server/llm.mjs", "src/lib/persona.ts"] }], proof: ["server/promptBuilder.test.mjs", "src/lib/persona.test.ts"] }
        },
        {
          title: "ADR-003 + P3: Physical Hard-Delete, VoiceSession Reconnect & 30s Client Undo",
          summary: "Erased facts leave zero disk tombstones (reconnecting live VoiceSession on voice delete), while ?parent stages row/batch Undo in React state only.",
          info: { eyebrow: "ADR-003 & P3", title: "Legal Erasure & Safe UX", summary: "Protects against accidental parent clicks without weakening SQLite hard deletion.", sections: [{ heading: "Files", items: ["src/Parent.tsx", "src/App.tsx", "server/memoryService.mjs"] }], proof: ["src/parent.test.tsx", ".cto-memory/reports/screenshots/parent-facts.png"] }
        }
      ]
    }
  ]
};

window.__CTO_SUMMARY_I18N__ = {
  en: window.__CTO_SUMMARY__,
  ru: {
    title: "voice-lab — Память о ребёнке, голосовое удаление и ?parent (весь PR: main -> a04d19f)",
    subtitle: "Полный прогресс от main: node:sqlite, erasureEpoch, контрактный PromptBuilder и TextPolicy, TelemetrySink и UX-полировка ?parent P1–P3",
    verdict: "ГОТОВО К РЕЛИЗУ — Zero-Context Bar-Raiser Раунд 3 УТВЕРДИЛ (0 Блокеров, 0 Мажоров)",
    verdictTone: "pass",
    lenses: [
      {
        label: "Хранилище SQLite и Epoch",
        value: "Встроенный node:sqlite WAL + secure_delete + erasureEpoch",
        info: {
          eyebrow: "Надёжность данных и приватность",
          title: "Zero-dep SQLite FactStore и защита от гонок",
          summary: "Путь с нуля на main до встроенного node:sqlite (DatabaseSync) за портом FactStore с WAL, физическим затиранием PRAGMA secure_delete=ON, UNIQUE COLLATE NOCASE, разовым импортом facts.json и счётчиком erasureEpoch.",
          sections: [
            { heading: "Модули", items: ["server/store.mjs (325 строк — порт FactStore, WAL, secure_delete)", "server/memoryService.mjs (169 строк — защита erasureEpoch и DI)", "server/telemetry.mjs (107 строк — порты TelemetrySink / ErrorReporter)"] }
          ],
          proof: ["docs/ARCHITECTURE.md", "server/persistence.test.mjs", "server/memoryService.test.mjs"]
        }
      },
      {
        label: "AI-контракты и локали",
        value: "Контракты PromptBuilder + json_schema + TextPolicy",
        info: {
          eyebrow: "Контрактный AI-контур",
          title: "Санитайзер промптов, родной язык и подключаемые локали",
          summary: "Вместо статичного промпта на main внедрён чистый PromptBuilder (PROMPT_VERSION, NFKC/zero-width normalizeUntrustedText, строгий json_schema, теги <untrusted_input>/<child_memory_facts>, сохранение языка реплики) и декларативные пакеты server/locales/{en,ru}.mjs.",
          sections: [
            { heading: "Защита", items: ["server/promptBuilder.mjs (PROMPT_VERSION, json_schema)", "src/lib/persona.ts (изоляция в <child_memory_facts>)", "server/textPolicy.mjs + server/locales/{en,ru}.mjs (0 языковых регулярок в сервисе)"] }
          ],
          proof: ["server/promptBuilder.test.mjs", "src/lib/persona.test.ts", ".cto-memory/reports/security-report.md"]
        }
      },
      {
        label: "Интерфейс ?parent и голос",
        value: "Одиночное/массовое удаление + P1/P2/P3",
        info: {
          eyebrow: "Экран S-1 и синхронизация сессии",
          title: "Отказоустойчивый голос и ?parent без tombstones",
          summary: "Добавлена страница ?parent с бейджами 5 категорий, локализованными <time> (B-010), фильтрами (P1), живым индикатором SQLite (P2), 30-секундным Undo-окном (P3) и авто-переподключением VoiceSession при голосовом удалении.",
          sections: [
            { heading: "Проверено", items: ["Скриншоты Playwright в светлой и тёмной темах", "Ноль inline style={{...}} (токены CSS)", "Баннер Memory server offline не блокирует голосовой диалог"] }
          ],
          proof: ["src/Parent.tsx", "src/parent.test.tsx", ".cto-memory/reports/screenshots/parent-facts.png", ".cto-memory/reports/screenshots/parent-facts-dark.png"]
        }
      },
      {
        label: "Верификация и правила",
        value: "348 Vitest + 30 Node тестов · 0 B/M",
        info: {
          eyebrow: "Итоги всего PR (main -> a04d19f)",
          title: "Два тест-раннера, Playwright E2E и Bar-Raiser Раунд 3",
          summary: "Рост тестов с 294 до 348 в Vitest (33/33 файлов) + 30 нативных node --test, чистая сборка tsc -b && vite build (1.08с), Playwright E2E, усиленные проверки cto-kit и Bar-Raiser Раунд 3: APPROVE (0 Блокеров, 0 Мажоров, 6 Миноров).",
          sections: [
            { heading: "Правила AGENTS.md", items: ["worker/ и src/scene/* без изменений относительно main", "0 новых runtime-зависимостей", "8/8 правил rulesMatrix + Prompt Contract + DRY/DIP + Locale Hygiene пройдены"] }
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
            value: "7/7 FR · 5/5 UC · B-003/010/011 ЗАКРЫТЫ",
            delta: "Весь PR + P1–P3 выполнены",
            info: {
              eyebrow: "Сквозная трассировка",
              title: "100% покрытие спеки по итогам C-000 и C-001",
              summary: "Выполнены все требования спецификации, родительские и голосовые сценарии, SQLite-усиление, PromptBuilder & TextPolicy, TelemetrySink (B-003), матрица TG-3 (B-011) и UX-полировка ?parent P1–P3 (B-010).",
              sections: [{ heading: "Проверенные сценарии", items: ["UC-1 Категоризированное сохранение на языке ребёнка в SQLite", "UC-2 Фильтры ?parent (P1), Undo 30с (P3) и Delete all", "UC-3 Точное голосовое удаление и реконнект VoiceSession", "UC-4 RU/EN неоднозначность и сбои LLM", "UC-5 Живой SELECT 1 /api/health + индикатор P2 + offline-баннер"] }],
              proof: ["docs/SPEC.md", ".cto-memory/reports/e2e-evidence.json"]
            }
          },
          {
            label: "Рост автотестов от main",
            value: "294 -> 348 Vitest · +30 тестов Node",
            delta: "Сборка tsc -b + vite build 1.08с",
            info: {
              eyebrow: "Два тест-раннера",
              title: "Vitest (33/33 файлов) и нативный node --test (4/4 наборов)",
              summary: "Добавлено +54 теста в Vitest и 30 прямых серверных проверок относительно исходной ветки main при нуле отключённых тестов.",
              sections: [{ heading: "Запуски", items: ["npm test -> 33 файла, 348 тестов PASS", "node --test server/*.test.mjs -> 30 тестов PASS", "Сборка npm run build -> tsc -b && vite build (1.08с) PASS"] }],
              proof: ["server/persistence.test.mjs", "server/promptBuilder.test.mjs", "src/parent.test.tsx"]
            }
          },
          {
            label: "Zero-Context Bar-Raiser",
            value: "APPROVE · 0 B / 0 M",
            delta: "Раунд 3 (6 миноров в бэклог)",
            info: {
              eyebrow: "Независимый аудит",
              title: "Раунд 3 пройден без блокеров и мажоров на a04d19f",
              summary: "Внешний Bar-Raiser без доступа к .cto-memory/ и .cto-kit/ проверил полный дифф main..a04d19f и выдал APPROVE (0 Блокеров, 0 Мажоров).",
              sections: [{ heading: "Топ рисков (Watchlist)", items: ["[P0] Живая проверка RU+EN с активным токеном перед демо", "[P1] Вынести очередь реконнекта из App.tsx за пределы LEGACY_LOC_ALLOWLIST", "[P1] Следить за запасом до 350 строк в store.mjs / Parent.tsx / index.mjs"] }],
              proof: [".cto-memory/reports/bar-raiser-c001-round-3.md"]
            }
          },
          {
            label: "Правила и чистота PR",
            value: "0 пакетов · worker/ 0 правок",
            delta: "Все новые файлы <= 325 строк",
            info: {
              eyebrow: "Соблюдение AGENTS.md",
              title: "Строгие границы и чистота зависимостей",
              summary: "Ноль новых runtime-пакетов npm (встроенный node:sqlite и node:http), ноль изменений в worker/ и src/scene/*, ноль рендеров на кадр rAF и нетронутый техдолг B-004..B-008.",
              sections: [{ heading: "Границы", items: ["Задачи B-001/002/004..009 осознанно сохранены в бэклоге", "Чистые императивные коммиты в ветке cto/g1-baseline", "Delivery Pack вынесен за пределы целевого PR в репозиторий cto-kit"] }],
              proof: [".cto-memory/reports/review-report.md", "src/architecture.test.ts"]
            }
          }
        ]
      },
      {
        type: "radar-scorecard",
        title: "Оценка готовности к продакшну (main -> a04d19f)",
        subtitle: "Сравнение исходной ветки main (до PR) и итогового состояния PR (SQLite + PromptBuilder + TextPolicy + ?parent)",
        badge: "6 осей",
        axes: [
          {
            label: "Персистентность памяти",
            axis: "Хранение",
            before: 10,
            after: 90,
            summary: "С нуля на main до node:sqlite WAL + UNIQUE COLLATE NOCASE + ACID-транзакций + разового импорта facts.json.",
            info: {
              eyebrow: "Хранилище SQLite (+80%)",
              title: "ACID-хранилище за портом FactStore",
              summary: "Ноль утечек SQLite за пределы server/store.mjs; server/data/*.db* исключены в .gitignore.",
              sections: [{ heading: "Масштабирование", items: ["Порт FactStore со storageKind готов к Postgres/D1 в B-009"] }],
              proof: ["server/store.mjs", "server/persistence.test.mjs"]
            }
          },
          {
            label: "Приватность, промпты и стирание",
            axis: "Приватность",
            before: 40,
            after: 95,
            summary: "Со статичного промпта на main до PRAGMA secure_delete=ON + wal_checkpoint(TRUNCATE) + erasureEpoch + PromptBuilder + TextPolicy.",
            info: {
              eyebrow: "GDPR-K / COPPA (+55%)",
              title: "Затирание на диске, защита от гонок и инъекций",
              summary: "Удалённые байты затираются сразу; устаревшие вставки после удаления отбрасываются; недоверенный ввод очищается и изолируется в XML-тегах.",
              sections: [{ heading: "Контроли", items: ["Права 0o600/0o700 и счётчик meta.erasure_epoch", "NFKC + снятие zero-width normalizeUntrustedText и <untrusted_input>/<child_memory_facts>", "Реконнект VoiceSession сразу при голосовом удалении"] }],
              proof: ["server/store.mjs", "server/promptBuilder.mjs", "src/lib/persona.ts", ".cto-memory/reports/security-report.md"]
            }
          },
          {
            label: "Родительский экран ?parent",
            axis: "UX ?parent",
            before: 10,
            after: 90,
            summary: "С отсутствия экрана на main до полноценного ?parent: бейджи + <time> (B-010), чипы P1, индикатор SQLite P2, Undo 30с P3.",
            info: {
              eyebrow: "Экран S-1 (+80%)",
              title: "Полноценное управление памятью для родителя",
              summary: "Проверено визуально в Playwright (светлая и тёмная темы) без единого inline style={{...}}.",
              sections: [{ heading: "Состояния", items: ["Удаление по одному, группой и подтверждённое Delete all", "Фильтрация по All/Pets/Hobbies/Family/Favorites/General", "30с отмена Undo без мягких удалений в SQLite"] }],
              proof: ["src/Parent.tsx", "src/parent.test.tsx", ".cto-memory/reports/screenshots/parent-facts.png"]
            }
          },
          {
            label: "Наблюдаемость и Health",
            axis: "Мониторинг",
            before: 20,
            after: 90,
            summary: "С отсутствия серверного мониторинга на main до живого SELECT 1 GET /api/health (200/503) + порта TelemetrySink / ErrorReporter (B-003).",
            info: {
              eyebrow: "Закрыт B-003 (+70%)",
              title: "Структурная JSON-телеметрия без ПДн",
              summary: "Каждый HTTP-запрос логирует только requestId, op, status, latencyMs, addedCount, deletedCount без фактов и токенов.",
              sections: [{ heading: "Верификация", items: ["Тесты H2 HTTP 200/503 на отказ БД", "Проверка утечки email и x-vibe-token в логах"] }],
              proof: ["server/telemetry.mjs", "server/index.mjs", "server/server.test.mjs"]
            }
          },
          {
            label: "Тесты и edge-кейсы",
            axis: "Тестирование",
            before: 50,
            after: 92,
            summary: "С 294 базовых тестов до 348 Vitest + 30 Node тестов, матрицы TG-3 (B-011), тестов PromptBuilder/persona, Playwright и ATL.",
            info: {
              eyebrow: "Закрыт B-011 (+42%)",
              title: "348 Vitest + 30 Node тестов",
              summary: "Покрыты стенды H1 SQLite, H2 HTTP/json_schema/таймауты, RU/EN ПДн, падежи голосового удаления, PromptBuilder и UI P1–P3.",
              sections: [{ heading: "Наборы", items: ["server/persistence.test.mjs (7) и server/memoryService.test.mjs (10)", "server/promptBuilder.test.mjs (5) и server/server.test.mjs (8)", "src/parent.test.tsx (9) и src/lib/persona.test.ts (4)"] }],
              proof: ["server/memoryService.test.mjs", "server/promptBuilder.test.mjs", "src/parent.test.tsx"]
            }
          },
          {
            label: "Архитектура и границы",
            axis: "Правила",
            before: 50,
            after: 92,
            summary: "От нуля ATL-проверок на main до автотестов архитектуры, гексагональных портов (FactStore, TextPolicy, PromptBuilder, TelemetrySink) и 0 правок worker/.",
            info: {
              eyebrow: "Соблюдение AGENTS.md (+42%)",
              title: "Чистая модульная архитектура",
              summary: "Все новые/изменённые файлы <= 325 строк, единые замороженные константы и строгий tsc -b без type escapes.",
              sections: [{ heading: "Метрики", items: ["store.mjs — 325, index.mjs — 315, Parent.tsx — 319 строк", "memoryService.mjs — 169, llm.mjs — 130, promptBuilder.mjs — 113 строк", "textPolicy.mjs — 112, telemetry.mjs — 107, persona.ts — 48 строк"] }],
              proof: [".cto-memory/reports/review-report.md", ".cto-memory/reports/bar-raiser-c001-round-3.md"]
            }
          }
        ]
      },
      {
        type: "mermaid-tabs",
        title: "Эволюция архитектуры (main -> a04d19f)",
        subtitle: "На основе docs/ARCHITECTURE.md и ADR",
        defaultTab: "after",
        tabs: [
          {
            id: "before",
            label: "До (main)",
            code: "flowchart LR\n  Child[\"Child Browser (src/App.tsx, Static SYSTEM_PROMPT)\"] --> Pipe[\"VoiceSession (ElevenLabs / Deepgram)\"]\n  Pipe --> Worker[\"worker/index.js (Token + /llm/v1/*)\"]\n  Child --> Scene[\"src/scene/* (rAF, refs only)\"]",
            commentary: [
              {
                heading: "Исходное состояние на ветке main",
                bullets: [
                  "Не было персистентного бэкенда, SQLite-хранилища и эндпоинтов здоровья/телеметрии",
                  "SYSTEM_PROMPT был полностью статичным без ?parent и без голосового удаления фактов"
                ]
              }
            ]
          },
          {
            id: "after",
            label: "После (Весь PR)",
            code: "flowchart LR\n  Child[\"Child (src/App.tsx + persona.ts)\"] -->|Utterance :8788| Server[\"server/index.mjs (+ TelemetrySink)\"]\n  Parent[\"Parent (?parent: P1 Filters, P2 Health, P3 30s Undo)\"] -->|/api/facts* + /api/health| Server\n  Server -->|erasureEpoch check| Service[\"server/memoryService.mjs (DI)\"]\n  Service -->|FactStore port| Sqlite[\"server/store.mjs (node:sqlite WAL + secure_delete)\"]\n  Service -->|TextPolicy DI| Locales[\"server/textPolicy.mjs + server/locales/{en,ru}\"]\n  Service -->|PromptBuilder + json_schema| Llm[\"server/llm.mjs -> worker/llm.js\"]",
            commentary: [
              {
                heading: "Реализованная архитектура всего PR",
                bullets: [
                  "Отдельный сервер :8788 с node:sqlite (WAL, secure_delete=ON), erasureEpoch, живым /api/health и TelemetrySink без ПДн",
                  "Контрактный PromptBuilder (PROMPT_VERSION, normalizeUntrustedText, строгий json_schema, сохранение языка) и подключаемый TextPolicy",
                  "На ?parent: бейджи категорий, локализованные <time>, чипы P1, статус БД P2 и 30с Undo P3 + реконнект VoiceSession"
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
                heading: "Следующие шаги (B-008 / B-009)",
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
        title: "Статус бэклога по итогам PR",
        subtitle: "Синхронизировано с .cto-memory/reports/ledger.json",
        badge: "3 закрыто · 7 в бэклоге",
        phases: [
          {
            title: "Закрыто в PR (B-003, B-010, B-011)",
            horizon: "Готово",
            estimate: "B-003, B-010, B-011",
            tone: "pass",
            items: [
              {
                title: "B-003: Живой /api/health и порт TelemetrySink / ErrorReporter без ПДн",
                current: "Отсутствовали проверка БД и структурные логи на main",
                target: "Закрыто в T-028 (server/telemetry.mjs + server/index.mjs)",
                estimate: "2 pts",
                trigger: "Поставлено в PR",
                impact: "Реальная проверка SELECT 1 + JSON-события без ПДн и токенов",
                info: { eyebrow: "Закрыто в T-028", title: "Телеметрия и здоровье БД", summary: "Добавлены TelemetrySink / ErrorReporter и живой /api/health.", sections: [{ heading: "Доказательства", items: ["server/telemetry.mjs", "server/server.test.mjs"] }], proof: [".cto-memory/reports/ledger.json"] }
              },
              {
                title: "B-010 + P1/P2/P3: Категории, даты, фильтры, статус SQLite и Undo 30с на ?parent",
                current: "Экран ?parent полностью отсутствовал на main",
                target: "Закрыто в T-030 (src/Parent.tsx + src/lib/parentFacts.ts + src/memory.css)",
                estimate: "2 pts",
                trigger: "Поставлено в PR",
                impact: "Быстрая фильтрация, видимость готовности SQLite и защита от случайного клика",
                info: { eyebrow: "Закрыто в T-030", title: "UX ?parent", summary: "Проверено тестами таймеров в Vitest и скриншотами Playwright.", sections: [{ heading: "Доказательства", items: ["src/Parent.tsx", "src/parent.test.tsx", ".cto-memory/reports/screenshots/parent-facts.png"] }], proof: [".cto-memory/reports/ledger.json"] }
              },
              {
                title: "B-011 (TG-3): Пограничные ПДн RU/EN, голосовое удаление и сбои LLM",
                current: "На main не было тестов пайплайна памяти",
                target: "Закрыто в T-029 + T-038 + T-039 (348 Vitest + 30 Node тестов)",
                estimate: "2 pts",
                trigger: "Поставлено в PR",
                impact: "Все 348 тестов Vitest и 30 тестов node --test стабильно зелёные",
                info: { eyebrow: "Закрыто в T-029", title: "TG-3 и PromptBuilder", summary: "Покрыты RU/EN падежи, конфликты отрицаний, гонки erasureEpoch, TextPolicy и PromptBuilder.", sections: [{ heading: "Доказательства", items: ["server/memoryService.test.mjs", "server/promptBuilder.test.mjs", "src/lib/persona.test.ts"] }], proof: [".cto-memory/reports/ledger.json"] }
              }
            ]
          },
          {
            title: "Осознанно оставлено в бэклоге (без раздувания PR)",
            horizon: "Позже",
            estimate: "B-001, B-002, B-004..B-009 + 6 миноров",
            tone: "info",
            items: [
              {
                title: "B-001, B-002, B-004..B-007: Старый техдолг базового репозитория",
                current: "Существующие задачи базовой ветки main не трогались ради компактного PR",
                target: "Отдельный технический PR",
                estimate: "8 pts",
                trigger: "Плановый технический спринт",
                impact: "PR не перегружен посторонним рефакторингом worker/ и старых файлов",
                info: { eyebrow: "Вне скоупа PR", title: "Нетронутый старый код", summary: "Оставлено в бэклоге для чистоты PR-диффа.", sections: [{ heading: "Тикеты", items: ["B-001", "B-002", "B-004..B-007"] }], proof: [".cto-memory/reports/ledger.json"] }
              },
              {
                title: "B-008, B-009 и Watchlist Bar-Raiser (D1/Postgres, PIN-вход, NFKC PII defense-in-depth)",
                current: "Локальный однопользовательский SQLite без авторизации",
                target: "Управляемая БД + PIN-код + 6 миноров от Раунда 3",
                estimate: "8 pts",
                trigger: "Переход на мульти-устройства или следующий релиз",
                impact: "Чёткая дорожная карта масштабирования и минорных улучшений",
                info: { eyebrow: "Watchlist", title: "План развития", summary: "Объединяет Top-5 рисков Раунда 3 и эпики B-008/B-009.", sections: [{ heading: "Источник", items: [".cto-memory/reports/bar-raiser-c001-round-3.md"] }], proof: ["docs/ARCHITECTURE.md"] }
              }
            ]
          }
        ]
      },
      {
        type: "time-budget",
        title: "Сводка исполнения всего PR (main -> a04d19f)",
        subtitle: "Данные по executionLog из ledger.json для всех тикетов T-001..T-039 (C-000 + C-001)",
        badge: "39 тикетов (49 pts)",
        stats: [
          { label: "Зафиксировано в работе", value: "190 мин", sub: "39 тикетов (T-001..T-039)", info: { eyebrow: "Пропускная способность", title: "Полная поставка ветки", summary: "Суммирует G-1 аудит/ATL, первый цикл C-000 MVP + 3 раунда Bar-Raiser и второй цикл C-001 (SQLite, Telemetry, TextPolicy, PromptBuilder).", sections: [{ heading: "Метрики", items: ["39 закрытых тикетов (49 story pts)", "В среднем ~3.9 мин на 1 pt"] }], proof: [".cto-memory/reports/ledger.json"] } },
          { label: "Рост тестов от main", value: "294 -> 348", sub: "+54 Vitest + 30 Node", info: { eyebrow: "Регрессия", title: "Два тест-раннера", summary: "Каждое изменение поведения покрыто тестами без ослабления проверок.", sections: [{ heading: "Запуски", items: ["Vitest: 33 файла / 348 тестов", "node --test: 4 файла / 30 тестов", "Сборка tsc -b + vite build: 1.08с"] }], proof: [".cto-memory/reports/e2e-report.md"] } }
        ],
        breakdown: [
          { phase: "G-1 Базовый ATL и аудит", minutes: 10, duration: "10 мин", points: "3 pts", info: { eyebrow: "G-1", title: "Стартовые инварианты", summary: "Тикеты T-001..T-003 закоммитили нативный ATL-набор (035d0b1).", sections: [{ heading: "Артефакты", items: ["src/architecture.test.ts", "project-context.md"] }], proof: [".cto-memory/reports/ledger.json"] } },
          { phase: "C-000 Первая версия MVP (G-2..G-5)", minutes: 85, duration: "85 мин", points: "22 pts", info: { eyebrow: "C-000", title: "Первый цикл поставки MVP", summary: "Тикеты T-004..T-021: сервер server/, ?parent UI, реконнект VoiceSession, Playwright E2E и 3 раунда Bar-Raiser.", sections: [{ heading: "Артефакты", items: ["server/*", "src/Parent.tsx", "src/lib/memoryClient.ts"] }], proof: [".cto-memory/reports/ledger.json"] } },
          { phase: "C-001 Дизайн и планы (G-2)", minutes: 20, duration: "20 мин", points: "4 pts", info: { eyebrow: "G-2", title: "Проектирование усиления и P1–P3", summary: "Тикеты T-022..T-025: SQLite ADR-001, erasureEpoch, TelemetrySink, TG-3, P1–P3 и AMD-001 PromptBuilder.", sections: [{ heading: "Артефакты", items: ["docs/SPEC.md", "docs/ARCHITECTURE.md", "verification-plan.json"] }], proof: [".cto-memory/reports/ledger.json"] } },
          { phase: "C-001 + AMD-001 Сборка (G-3)", minutes: 46, duration: "46 мин", points: "14 pts", info: { eyebrow: "G-3", title: "SQLite, TextPolicy, PromptBuilder и UI", summary: "Тикеты T-026..T-031, T-038 (пакеты TextPolicy) и T-039 (PromptBuilder, PROMPT_VERSION, сохранение языка) выполнены.", sections: [{ heading: "Артефакты", items: ["server/store.mjs", "server/promptBuilder.mjs", "server/textPolicy.mjs", "src/Parent.tsx"] }], proof: [".cto-memory/reports/ledger.json"] } },
          { phase: "C-001 Приёмка и финальный G-5", minutes: 29, duration: "29 мин", points: "6 pts", info: { eyebrow: "G-4 + G-5", title: "Верификация и Bar-Raiser Раунд 3", summary: "Тикеты T-032..T-037: Playwright light/dark, аудит безопасности, ревью и Zero-Context Bar-Raiser Раунд 3 APPROVE (0 B / 0 M).", sections: [{ heading: "Артефакты", items: ["e2e-evidence.json", "Отчёт bar-raiser-c001-round-3.md", "cto-summary.html"] }], proof: [".cto-memory/reports/bar-raiser-c001-round-3.md"] } }
        ]
      },
      {
        type: "pipeline",
        title: "Статус этапов пайплайна (Весь PR)",
        subtitle: "Канонический Track B по итогам C-000 и C-001",
        badge: "G-1..G-5",
        steps: [
          { id: "G-1", name: "Базовый ATL", summary: "ПРОЙДЕН (035d0b1)", info: { eyebrow: "G-1", title: "ATL", summary: "6 инвариантов ATL зафиксированы до кода фичи.", sections: [{ heading: "Итог", items: ["ПРОЙДЕН"] }], proof: ["src/architecture.test.ts"] } },
          { id: "G-2", name: "Спека и архитектура", summary: "ПРОЙДЕН (HITL-9192/1224)", info: { eyebrow: "G-2", title: "Заморозка контрактов", summary: "Утверждены спека, мокап ?parent, ADR, SQLite, TelemetrySink, P1–P3 и контракты PromptBuilder.", sections: [{ heading: "Итог", items: ["ПРОЙДЕН"] }], proof: ["docs/SPEC.md", "docs/ARCHITECTURE.md"] } },
          { id: "G-3", name: "Сборка всего PR", summary: "ПРОЙДЕН (a04d19f)", info: { eyebrow: "G-3", title: "Реализация и AMD-001", summary: "348 Vitest + 30 node --test + tsc -b + 9/9 замороженных контрактов в коде.", sections: [{ heading: "Итог", items: ["ПРОЙДЕН (35/35)"] }], proof: ["server/store.mjs", "server/promptBuilder.mjs", "src/Parent.tsx"] } },
          { id: "G-4", name: "Playwright и аудит", summary: "ПРОЙДЕН (42/42)", info: { eyebrow: "G-4", title: "Приёмка", summary: "Playwright светлая/тёмная темы, безопасность, AI Prompt Contract & Locale Hygiene и ревью пройдены.", sections: [{ heading: "Итог", items: ["ПРОЙДЕН (42/42)"] }], proof: [".cto-memory/reports/e2e-report.md"] } },
          { id: "G-5", name: "Bar-Raiser и релиз", summary: "ПРОЙДЕН (37/37)", info: { eyebrow: "G-5", title: "Финальный гейт", summary: "Zero-Context Bar-Raiser Раунд 3 утвердил (0 Блокеров, 0 Мажоров, 6 Миноров) + одобрение Human CTO.", sections: [{ heading: "Итог", items: ["ПРОЙДЕН (37/37)"] }], proof: [".cto-memory/reports/bar-raiser-c001-round-3.md"] } }
        ]
      },
      {
        type: "decision-log",
        title: "Ключевые архитектурные решения (main -> a04d19f)",
        subtitle: "ADR и контрактный харднинг",
        items: [
          {
            title: "ADR-001: Встроенный node:sqlite FactStore с WAL и secure_delete",
            summary: "Отдельный сервер :8788 на DatabaseSync (Node 24/26, 0 npm-пакетов) с физическим затиранием байтов, UNIQUE COLLATE NOCASE и erasure_epoch.",
            info: { eyebrow: "ADR-001", title: "Адаптер SQLite", summary: "100% изоляция SQL внутри server/store.mjs за портом FactStore.", sections: [{ heading: "Файл", items: ["docs/adr/ADR-001-standalone-zero-dependency-node-esm-memory-serve.md"] }], proof: ["server/store.mjs", "server/persistence.test.mjs"] }
          },
          {
            title: "ADR-002 + PromptBuilder: Прокси Worker LLM со Structured Output и родным языком",
            summary: "Переиспользует Worker /llm/v1/chat/completions без правок и обеспечивает PROMPT_VERSION, normalizeUntrustedText, <untrusted_input>, строгий json_schema и сохранение языка ребёнка.",
            info: { eyebrow: "ADR-002 и T-039", title: "Контрактная сборка промптов", summary: "Устраняет перевод русских фактов на английский и защищает от инъекций.", sections: [{ heading: "Файлы", items: ["server/promptBuilder.mjs", "server/llm.mjs", "src/lib/persona.ts"] }], proof: ["server/promptBuilder.test.mjs", "src/lib/persona.test.ts"] }
          },
          {
            title: "ADR-003 + P3: Физическое удаление, реконнект VoiceSession и 30с Undo",
            summary: "Стирает данные без tombstones на диске (переподключая живой диалог при голосовом удалении), а 30с Undo в ?parent живёт только в памяти React.",
            info: { eyebrow: "ADR-003 и P3", title: "Полное удаление и безопасный UX", summary: "Защищает от случайного клика без ослабления гарантий физического стирания.", sections: [{ heading: "Файлы", items: ["src/Parent.tsx", "src/App.tsx", "server/memoryService.mjs"] }], proof: ["src/parent.test.tsx", ".cto-memory/reports/screenshots/parent-facts.png"] }
          }
        ]
      }
    ]
  }
};
