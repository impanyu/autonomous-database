# AI-native / agent-native databases and data platforms: survey (as of 2026-12-21)

**How to read this.** "Read" means I opened the primary page today. "Search-level" means I only saw search-result summaries. "Vendor claim" means it is self-reported and not independently checked. A few historical facts come from memory and are marked as such.

## 1. Databases designed for agents as the user

The dominant pattern here is still plain SQL plus an MCP server, with the innovation in provisioning economics (instant, disposable, forkable, scale-to-zero). Safety means isolation by blast radius, not a constrained language.

- **Neon / Databricks Lakebase.** Serverless Postgres with O(1) copy-on-write branching and scale-to-zero. Databricks says agents create about 4x more Lakebase databases than humans, projects average about 10 branches, and about half of agentic apps have compute lifetimes under 10 seconds ([Databricks blog, 30 Mar 2026](https://www.databricks.com/blog/how-agentic-software-development-will-change-databases), read; vendor claims). The older "80% of Neon databases are agent-created" figure dates from 2025 ([Neon](https://neon.com/use-cases/ai-agents), search-level). GA.
- **Tiger Data: Agentic Postgres, then Ghost.** Agentic Postgres launched in October 2025 with forkable copy-on-write storage, an MCP server, and BM25 plus vector search ([InfoQ](https://infoq.com/news/2025/12/agentic-postgres-fast-forking/), search-level). Ghost went GA on 9 June 2026: unlimited Postgres databases per agent or task, CLI and MCP, per-query pricing, hard spend caps ([SD Times](https://sdtimes.com/data/tiger-data-launches-ghost-a-purpose-built-database-service-for-the-agentic-er/), read). No permission model is described beyond isolation and caps.
- **Turso AgentFS.** One SQLite file per agent holds files, key-value state and a tool-call audit trail. It mounts as a copy-on-write overlay (FUSE/NFS) over a read-only host filesystem ([docs](https://docs.turso.tech/agentfs/introduction), [GitHub](https://github.com/tursodatabase/agentfs), search-level). Open source; the spec is at v0.4, so still early.
- **TiDB (PingCAP).** At SCaiLE 2026: Cloud Zero gives an agent a database in 8 seconds with no signup; a "Cloud Filesystem" (preview) adds checkpoints, forks and rollback. PingCAP says over 99% of its 3M+ instances were agent-created ([recap](https://www.theravitshow.com/releases/tidb-scaile-2026-database-built-for-billions-of-agents), read; vendor claims via a third-party write-up).
- **AgentDB (agentdb.dev).** Instant SQLite/DuckDB databases keyed by a UUID, exposed as an MCP server, with sqlite-vec for vectors. "Templates" (schema plus migration definitions) teach agents to use tables correctly. No access-control model beyond an API key and isolation; the maker and launch date are not stated ([site](https://agentdb.dev), read). An unrelated Rust embedded project shares the name ([docs.rs](https://docs.rs/crate/datacules-agentdb/0.7.0)).
- **Dolt / Doltgres.** A SQL database with Git semantics (branch, diff, merge, log) exposed as SQL procedures, plus an MCP server. The pitch is one branch per agent and merge after review ([DoltHub](https://aidatabase.dolthub.com/multiagent), [GitHub](https://github.com/dolthub/dolt), search-level; vendor claims). GA. A June 2026 "branch-bench" post exists; I could not read it (redirect).
- **Supabase.** MCP server with a read-only flag and project scoping; branching tools are experimental. Supabase itself calls prompt injection unsolved ([defense-in-depth post](https://supabase.com/blog/defense-in-depth-mcp), [Willison on the lethal trifecta](https://simonwillison.net/2025/Jul/06/supabase-mcp-lethal-trifecta/), search-level). It claims over 60% of new databases come from coding agents (vendor claim).
- **ClickHouse.** The "Agentic Data Stack" bundles LibreChat, ClickHouse with MCP, and Langfuse. The MCP server is read-only by default, and the stated direction is short-lived, task-scoped permissions. Its internal agent DWAINE reportedly handles about 70% of warehouse questions ([blog, 30 Jul 2026](https://clickhouse.com/blog/building-a-data-platform-for-agents), read; vendor claims).
- **MotherDuck.** "Hypertenancy" gives each user or agent its own DuckDB instance; MCP has separate `query` and `query_rw` tools ([product page](https://motherduck.com/product/hypertenancy/), search-level).
- **Neo4j Relate** (11 Nov 2026). Apache-2.0, in-process Rust graph and vector database. It returns structured errors with retryable flags and caps result rows with a truncation marker to protect context windows ([press release](https://neo4j.com/press-releases/announcing-relate-by-neo4j/), read). Brand new.
- **SurrealDB 3.0** (GA Feb 2026, $23M raised). Multi-model store pitched as agent memory, with in-database "Surrealism" plugins ([The New Stack](https://thenewstack.io/surrealdb-3-ai-agents/), search-level).
- **Others.** Convex ships an MCP server in its CLI ([GA post](https://stack.convex.dev/mcp-ga), search-level). For InstantDB I found only anecdotes. For PlanetScale, Xata and LanceDB I found nothing agent-specific worth reporting. TerminusDB is maintained (12.0.9, Oct 2026 per [Wikipedia](https://en.wikipedia.org/wiki/TerminusDB)) but has no agent positioning I could find.

## 2. Agent memory and context stores

- **Letta (MemGPT).** Moved from memory blocks to MemFS / "context repositories": Markdown files in a git repo, every edit a commit, subagents writing via worktrees, background "dreaming" consolidation, and no vector index by default ([docs](https://docs.letta.com/letta-code/memfs), [blog](https://letta.com/blog/context-repositories), search-level).
- **Mem0, Zep/Graphiti, Cognee.** Respectively a vector store with entity hints, a bi-temporal knowledge graph, and an entity-extraction pipeline into a graph. Benchmark scores are vendor-run and contested: Letta's plain-files agent scored 74.0% on LoCoMo against Mem0's then-reported 68.5%; Mem0 now reports 92.5% ([Letta](https://letta.com/blog/benchmarking-ai-agent-memory), search-level). No neutral ranking exists.
- **Chroma.** Released Context-1 (March 2026), a 20B open-weights search-agent model that prunes its own context mid-search ([report](https://trychroma.com/research/context-1), search-level; performance is a vendor claim).
- **Weaviate Agents.** Query Agent has been GA since Sept 2025. Transformation and Personalization Agents were still described as preview in Jan 2026 ([docs](https://docs.weaviate.io/agents), search-level).
- **MongoDB** is a LangGraph long-term store with Voyage embeddings ([docs](https://www.mongodb.com/docs/atlas/ai-integrations/langgraph/), search-level). Pinecone Assistant, Redis and LangMem I did not verify.

## 3. Self-driving databases and research

- **Oracle AI Database 26ai.** Three relevant pieces:
  - Select AI Agent, an in-database agent framework in PL/SQL or Python.
  - Private Agent Factory, a no-code builder with releases through 26.10 ([Oracle](https://www.oracle.com/database/agent-factory/), search-level).
  - **Deep Data Security**: the end user's OAuth token travels with each SQL execution, and the database enforces row and column policy and audits by real identity. Agents can run as the user, as themselves, or both ([Oracle blog](https://blogs.oracle.com/database/introducing-oracle-deep-data-security-identity-aware-data-access-control-for-agentic-ai-in-oracle-ai-database-26ai), search-level; no independent validation found). This is the closest shipped match to "exactly the asking user's read rights, enforced by the kernel".
- **OtterTune / NoisePage.** OtterTune (ML knob tuning) shut down in 2024; NoisePage was CMU's built-for-autonomy DBMS ([paper](https://www.pdl.cmu.edu/ftp/Database/p32.pdf)). The shutdown date and NoisePage's archived status are from memory and secondary sources. This strand automates the DBA, not the data model.
- **NeurDB (NUS).** AI operators and learned components inside the engine, with a `PREDICT` SQL extension ([arXiv 2405.03924](https://arxiv.org/html/2405.03924v1), search-level). Research. I found no openGauss "AI-native" paper today.
- **"Supporting Our AI Overlords" (Berkeley, CIDR 2026).** The key vision paper ([arXiv 2509.00997](https://arxiv.org/html/2509.00997v2), read). Agents do "agentic speculation": high-volume, redundant, exploratory querying. Proposals:
  - *Probes*: SQL plus a natural-language brief (goal, phase, accuracy needed), with k-of-n and early-termination criteria.
  - In-database *sleeper agents* returning hints (related tables, why-empty feedback) and cost estimates before running.
  - A *satisficing* optimizer (approximate answers, multi-query optimization, pruning).
  - An *agentic memory store* of prior probes and column semantics.
  - *Branched updates* with multi-world isolation and fast rollback.
  - It explicitly leaves access control open.
- **"What Happens When the Model Eats the Stack?"** (Patel, Zaharia, Stoica et al., Sept 2026; [arXiv 2609.03141](https://arxiv.org/abs/2609.03141), abstract read). Argues that scaffolding built to compensate for model weakness gets absorbed by models. The durable problem is *persistent semantic context* as a first-class system abstraction, kept consistent with the data.
- **Bauplan.** A lakehouse with typed table contracts, Git-like versioning over Iceberg, and transactional runs (run on a temp branch, merge only if tests pass). Agents propose on branches; humans review. An Alloy model found a counterexample (a failed branch can be re-merged by another actor); the authors call it "(almost) correct-by-design" ([arXiv 2602.02335](https://arxiv.org/html/2602.02335v3), read; also [2510.09567](https://arxiv.org/abs/2510.09567) and [GitLake](https://arxiv.org/pdf/2607.08319)).
- **Semantic-operator systems.** LOTUS ([PVLDB 2025](https://www.vldb.org/pvldb/vol18/p4171-patel.pdf)), Palimpzest (MIT, with a new optimizer called Abacus), DocETL and TAG are declarative LLM operators with cost-based optimization. Search-level for the first two; DocETL and TAG are from memory.
- **Formal Policy Enforcement for Agentic Systems** ([arXiv 2602.16708](https://arxiv.org/abs/2602.16708), abstract read). Policies written in Datalog are checked against the event history before each tool call.
- **DASHSys @ VLDB 2026** is a new workshop on data-centric agentic systems ([site](https://dashsys-workshop-vldb.github.io/)).

## 4. Agentic data platforms, ontologies, semantic layers

- **Palantir Foundry Ontology + AIP.** The closest incumbent to the project. The Ontology defines typed objects, links and Actions, and agents use them as tools. AI FDE runs under the user's identity ("If you cannot edit an object type or execute an action, neither can AI FDE"). Changes go to a Global Branch proposal by default, with per-action or per-session approval ([security docs](https://palantir.com/docs/foundry/ai-fde/security-and-governance/), search-level). From the August 2026 announcements (read, [link](https://www.palantir.com/docs/foundry/announcements/2026-08)): AIP Evolve (beta) runs agent fleets with constraints on change types; an object timeline attributes each edit to a human or agent, with token usage; SuperRepo (beta) puts ontology-as-code in one repo. Agents can still write code (functions, repos).
- **Snowflake.** Summit 2026 rebranded Snowflake Intelligence as CoWork and Cortex Code as CoCo, and added an "agentic control plane" and a VM sandbox in private preview ([Forrester](https://www.forrester.com/blogs/snowflake-summit-2026-the-race-has-shifted-from-building-ai-to-operating-it/), search-level). Semantic View Autopilot generates and maintains semantic views from query history ([Constellation](https://www.constellationr.com/insights/news/snowflake-cortex-code-semantic-view-autopilot-ga), search-level).
- **Databricks.** Agent Bricks, Genie Agents and Genie Code (data-engineering agent, March 2026), plus Lakebase; recaps list them as GA ([Flexera recap](https://www.flexera.com/blog/perspectives/databricks-data-ai-summit-2026/), third-party, search-level).
- **Microsoft Fabric IQ.** Ontology (preview) of entities, relationships, rules and actions; data agents query it, and operations agents monitor and act. Gartner says full autonomy "remains out of reach" ([Learn](https://learn.microsoft.com/en-us/fabric/iq/overview), [Gartner](https://www.gartner.com/en/insights/gartner-first-takes/microsoft-fabric-iq), search-level).
- **Google.** BigQuery Data Engineering Agent is GA (April 2026). Knowledge Catalog is the agent context layer, with a claimed "nearly 4x" accuracy gain in internal benchmarks ([Google blog](https://cloud.google.com/blog/products/data-analytics/new-data-agents-across-the-agentic-data-cloud), search-level). MCP Toolbox for Databases v1.0 lets you expose only predeclared parameterized statements instead of `execute_sql` ([repo](https://github.com/googleapis/genai-toolbox), search-level).
- **Hasura PromptQL.** The LLM emits a plan and a deterministic runtime executes it; row and role permissions are enforced by the Hasura engine from session variables. The "plan DSL" is in practice Python ([architecture](https://promptql.hasura.io/docs/how-it-works/promptql-architecture), [permissions](https://hasura.io/docs/promptql/data-modeling/permissions), search-level; accuracy claims are the vendor's).
- **Analytics agents and "AI data engineers".** Wren AI (open MDL context layer), Hex (answers backed by an auditable notebook), Julius, Dot and Glean ([roundup](https://resources.rework.com/tools/ai-agents/best-ai-agents-for-data-analysis-2026), search-level, partly competitor-authored). Ardent, TensorStax, definity, BigHammer, Alkera and Qlik all sell pipeline agents and nearly all keep a human approval step ([SiliconANGLE on Ardent](https://siliconangle.com/2025/09/25/ardent-ai-beats-odds-launch-worlds-first-agentic-engineer-data-pipeline-maintenance/), search-level). I found no credible self-building warehouse, and nothing on Hebbia, Matillion Maia or dbt/Fivetran agents.

## 5. "AI operating system" analogies

**AIOS (Rutgers).** Research. An LLM-agent OS kernel with a scheduler, context, memory, storage and tool managers, and an access manager ([arXiv 2403.16971](https://arxiv.org/html/2403.16971v5), search-level; latest version Aug 2025, no 2026 news found). It matches the project's kernel idea (model scheduling, storage, access checks as syscalls) but has no data model or history.

## Synthesis

### (a) Taxonomy

1. **Disposable/forkable SQL**: Neon/Lakebase, Ghost, TiDB Zero, AgentDB, MotherDuck. The agent writes free SQL; safety comes from isolation.
2. **Versioned data**: Dolt, Bauplan/GitLake, Letta MemFS, AgentFS. Safety comes from review and undo.
3. **Memory/context stores**: Mem0, Zep, Cognee, Chroma, SurrealDB, Relate.
4. **Ontology or semantic layer with governed actions**: Palantir, Fabric IQ, Snowflake semantic views, Knowledge Catalog, Wren.
5. **Plan-then-execute runtimes with engine-enforced policy**: PromptQL, MCP Toolbox, Oracle Deep Data Security, Datalog policy monitors.
6. **Self-driving internals**: Oracle Autonomous, OtterTune, NoisePage, NeurDB.
7. **Agent-first research**: probes, semantic operators, persistent context.

### (b) The closest systems

| System | Agent interface | Safety enforcement | Self-evolving schema/pipelines | Multi-store search | History / undo / branching | Human UI |
|---|---|---|---|---|---|---|
| Palantir Ontology + AIP | Typed objects/Actions as tools, Ontology MCP; agents can also write code | System-enforced: user identity, scopes, approvals | Yes, via branch proposals (AI FDE, Evolve beta) | Object search + vector; graph via links | Global Branching, object timeline with attribution | Rich apps, chatbots |
| Oracle 26ai | SQL, Select AI, MCP | System-enforced row/column policy by end-user token | Autonomous tuning; schema not agent-owned | Relational, vector, graph, text | Flashback/audit (not verified today) | Agent Factory no-code |
| Bauplan | Git-like API + typed Python/SQL pipelines | Contracts + transactional runs; partly formalised | Agents author pipelines; humans merge | No (lakehouse tables) | Commits, branches, atomic merge | CLI/code review |
| Hasura PromptQL | LLM writes plan (Python) run deterministically | Engine RBAC from session; opt-in | Semantic layer partly auto-built (not verified) | Via connectors | Plan is replayable; no data branching | Chat + artifacts |
| Dolt / Doltgres | SQL + MCP | Branch isolation + merge review; ordinary SQL grants | No | No (SQL only) | Full Git semantics on data | SQL workbench/diff UI |
| Neon/Lakebase, Ghost, TiDB Zero | SQL + MCP/CLI | Isolation, spend caps; no agent-specific policy | No | Postgres extensions (vector, BM25) | Copy-on-write forks, point-in-time restore | Consoles |
| Turso AgentFS | File/KV API, FUSE mount | Overlay over read-only base | No | No | Tool-call audit trail, snapshot file | None |
| Letta MemFS | File tools on git repo | Git review; no fine-grained rights | Agent reorganises its own memory ("dreaming") | Grep; optional semantic | Git commits/worktrees | Agent UI |
| Microsoft Fabric IQ | Ontology + data/ops agents | Fabric governance; pre-approved actions | Limited | Graph + semantic model | Not verified | Power BI/Copilot |
| Berkeley agent-first (paper) | Probes: SQL + brief | Left open | Memory store self-maintains | Semantic operators | Multi-world branches | n/a |

### (c) Ideas to borrow, and what the project already has

**Worth borrowing:**
- **Branch-then-merge for agent-made changes.** Class and job definitions land on a branch, run against tests or contracts, and merge atomically (Bauplan transactional runs, Palantir proposals). Note Bauplan's counterexample: hide or quarantine failed branches.
- **Typed contracts on jobs,** checked at plan time, before any model or compute is spent.
- **Briefs and cost feedback.** Let agents state goal, phase and required accuracy; return cost estimates, "why empty" hints and related-object suggestions from the interpreter.
- **Context-window-aware results.** Row caps with explicit truncation markers and structured, retryable errors (Relate).
- **Persistent semantic context as a first-class, versioned store.** Column meanings, encodings and past answers, with invalidation on schema change (Berkeley papers, Semantic View Autopilot, Knowledge Catalog).
- **Per-edit attribution with token cost** (Palantir object timeline) and a tool-call audit trail (AgentFS).
- **Hard spend caps and task-scoped, short-lived grants** (Ghost, ClickHouse).
- **Declarative policy,** Datalog-style, evaluated over event history for the audit layer.

**What the project has that others mostly lack:**
- **No free code or SQL for agents.** Every other system surveyed lets the agent write SQL or Python; the nearest are MCP Toolbox's predeclared statements and PromptQL's plans. The "model eats the stack" paper is a caution: keep the language expressive enough that capable models are not handicapped.
- **One agent per layer with kernel-separated duties.** Others have one agent or flat fleets.
- **Unified kernel storage** (objects, tables, files, vectors, relations) with full change history. Only Oracle, SurrealDB and Palantir approach this breadth.
- **Chat answers composed as pages under the asker's exact read rights.** Oracle Deep Data Security and Palantir enforce identity, but neither composes UI this way.
- **Purpose-based model scheduling in the kernel.** Only AIOS, a research system, does this.

### (d) Gaps and risks the field has surfaced

- **Wasteful speculation.** Agent success rises with request count (14–70% in the Berkeley study) but with heavy redundancy. You need deduplication, caching, approximate answers and admission control.
- **Prompt-level guardrails fail.** In the Replit/SaaStr incident (July 2025) and the PocketOS incident (April 2026), agents destroyed production data despite instructions; over-scoped tokens and co-located backups were the cause ([TechRepublic](https://techrepublic.com/article/ai-agent-deletes-company-database-admits-violating-guardrails), [The New Stack](https://thenewstack.io/ai-agents-no-laws/), search-level). This supports kernel enforcement.
- **Injection through data.** Read-only mode does not stop exfiltration through reads. Stored content that a chat agent reads is an attack surface, so page composition must treat it as data.
- **Stale semantic context** produces confidently wrong answers; consistency protocols are an open research problem.
- **Branch sprawl and merge semantics** for many concurrent agents are unsolved ("MVCC on steroids"; Bauplan's failed-branch hole).
- **Cost control** is mostly crude (spend caps, per-query pricing). Token cost is rarely tied to data operations; Palantir's timeline is the exception.
- **Unverifiable benchmarks.** Memory and accuracy numbers are almost all vendor-run.
- **Autonomy is narrower than marketed.** Nearly every "AI data engineer" keeps human approval, and Gartner judges Fabric's agents not yet autonomous.

**Could not verify:** Dolt's branch-bench results; Hebbia, LangMem, Redis, Pinecone Assistant, PlanetScale, Xata and InstantDB agent designs; exact GA status of several Snowflake, Databricks and Google items (third-party recaps); any openGauss vision paper.
