# Z1P Core release candidate evidence ledger

Latest implementation and adoption results are in the
[dogfood execution ledger](docs/DOGFOOD-EXECUTION.md). The dated snapshots below
remain historical evidence; internal pilot acceptance is separate from G0–G4.

## 0.39.0 release, 26 December 2026

Tag `v0.39.0` is `38c084c`. Its package sources are the same as in the local
candidate below.

- [Hosted CI](https://github.com/forgesworn/context/actions/runs/51978479497)
  passed on that commit.
- The first [release run](https://github.com/forgesworn/context/actions/runs/51979102016)
  passed the tests and release checks for core on Ubuntu 24.04, and two separate
  runners built byte-identical archives. npm then refused the upload with a 404.
  Neither package was published.
- The GitHub release has both archives and `SHA256SUMS`. Core is the archive that
  run built. The tools archive was built from the tag on macOS and is
  byte-identical to the candidate's. The package smoke check passed on both files,
  and so did a clean installation.
- The 97 ecosystem tests also passed locally on Python 3.11.10 and 3.12.8.

Publication to npm, installation from npm and real coding-client acceptance are
still open. See [the next goals](GOALS.md#next-after-0390).

## 0.39.0 local candidate, 26 December 2026

Working tree based on `8a32a0f`, macOS arm64, Node 24.21.0 and Python 3.14.6.
The candidate removes the task console and dashboard, adds `usage sessions`,
makes `impact` name the repositories it could not read, and adds a workflow for
releasing to npm.

- `npm ci`, the build, 36 core, 355 tools and 97 ecosystem tests and the other
  workspace suites passed from a clean clone. 0.38.1 had 484 tools tests,
  including the console's. Navigation smoke, the consumer-impact benchmark, both
  token benchmark gates, the 22 SQLite and postings tests and the 10,000-record
  postings probe also passed.
- The release checks from anvil v0.13.0 passed for both packages: pinned actions,
  matching tag and version, runtime audit, exports, secret scan and install
  hooks. Builds from two clean clones on one machine gave byte-identical
  archives, `npm publish --dry-run` accepted both, and a clean installation of
  the pair ran the CLI.
- Every export name and command in npm's 0.3.3 is still present. Type signatures
  were not compared.

Local evidence only. The release workflow has not run. Hosted CI, publication,
installation from npm and real coding-client acceptance remain separate. G0 to G4
in [GOALS.md](GOALS.md) are still open, including measured savings, and this
candidate makes no savings claim.

## 0.38.1 local candidate, 25 December 2026

Working tree based on `e6e1ba3`, macOS arm64, Node 24.21.0 and Python 3.14.6.
A maintenance candidate: it packages the dependency updates already on `main`
and changes no product behaviour or interface.

- `@modelcontextprotocol/sdk` moves from 1.30.0 to 1.32.3 and `zod` from 4.5.4
  to 4.6.7, with the SDK's transitive dependencies refreshed in the lockfile.
  `npm audit` listed 14 affected packages before the update, ten of them in the
  production tree, and none after it. The tools use only the SDK's stdio and
  in-memory transports, so its HTTP, OAuth, Express and Hono advisories were not
  reachable from shipped code. Reachability of the zod memory-exhaustion
  advisory was not assessed.
- One run with default Vitest workers passed `npm ci`, the build, 36 core, 484
  tools and 93 ecosystem tests, the other workspace suites, navigation smoke,
  the consumer-impact benchmark, both token benchmark gates, the 22 SQLite and
  postings tests, the 10,000-record postings probe and independent tarball
  installation.
- The first hosted run for the dependency update failed one
  `console-workflow` test, where a one-second wait for a task to reach
  `running` expired; the rerun passed. Twenty interleaved runs of that file
  against the previous dependencies showed no failures on either side and
  matching wall times. The cause of the single failure is not established
  beyond timing. The fixture's four waits now allow five seconds.

Local evidence only. Hosted CI, publication, a clean installation of the
published archives and real coding-client acceptance remain separate.

## 0.38.0 local candidate, 16 December 2026

Working tree based on `82f12ba`, macOS arm64, Node 24.21.0 and Python 3.14.2.
The candidate adds selected npm workspace resolution, installed
`encrypted-context impact` and a separate, opt-in `impact-mcp` stdio server.
The default navigation catalogue still contains seven tools.

- The first parallel `npm run check` failed 27 tools tests during high machine
  load, including five-second timeouts. `VITEST_MAX_WORKERS=1 npm run check`
  passed with the original timeouts. This included 36 core, 484 tools and
  93 ecosystem tests, the other workspace suites and independent tarball
  installation. The installed impact probe checked CLI and MCP agreement,
  bounded responses, new commits, wrong roots and changed selections.
- `npm run benchmark:impact` found all four fixture consumers with no incorrect
  source attributions. See the [real-project qualification and corrections](docs/DOGFOOD-EXECUTION.md).
- `npm run benchmark:tokens:check` and `npm run benchmark:tokens:parity` passed
  unchanged, each with minimum required-source recall of 1. Navigation smoke,
  the 22 SQLite and postings tests and the 10,000-record postings probe passed.

Local evidence only. Hosted CI, publication, registry installation, real
coding-client acceptance and whole-task savings remain separate.

## 0.11.0 project workflows and default context, 2 November 2026

Adds explicit root-confined TS config aliases, namespace value bindings,
Tree-sitter Rust/Kotlin syntax spans and packet planning, derived graph queries,
root manifest/lock observations and a private offline HTML viewer. Runtime calls,
Cargo build configuration, Kotlin compiler resolution and installed dependency
identity remain unproven and labelled. Selected syntax grammars execute no
project code. The existing signed collection format/capacity is unchanged.

`setup-hooks` manages supported Claude/Codex SessionStart and Kimi
UserPromptSubmit hooks while preserving unrelated configuration. Startup observes
Git metadata and supplies shared guidance; source is retrieved after checkout
selection. Codex trust remains an owner `/hooks` action. The shared skill now
ships in the package for release-pinned installation across all four hosts.
`usage` packages the existing offline commands, adds qualified Kimi 1.5 wire
imports and reconciles an explicit whole-task attempt inventory.

Local checks passed 573 tests and independent packed-package probes. Both
unchanged retrieval benchmark gates, navigation smoke, scale tests and the
10k postings probe passed. Real Chrome graph interaction/mobile checks passed.
Observed failing regressions for binding, callback ownership, lock source kind,
generation races and Git discovery ceilings were repaired. Native host results
and limits are in the [delivery record](docs/PROJECT-WORKFLOW-DELIVERY.md).

Claude hook execution is proven, but model adherence failed in the clean trial.
Kimi used native packets by default; no complete four-host lifecycle acceptance
is claimed. Primary coordinator usage and billing are missing; whole-task cost
and savings remain unknown. Hosted CI and exact public archive/download/install
readback are separate shipment evidence, recorded with the GitHub release.

## 0.10.0 routine host startup, 2 November 2026

Adds `setup codex|claude|kimi` preview/apply/remove for a managed section in
the host's existing global instructions. It preserves unrelated bytes and
permission bits, respects configured host homes and Codex overrides, and follows
a dormant managed section on removal after a later override. Linked, oversized,
invalid or ambiguous destinations are rejected. This installs guidance, not
MCP, hooks, approval policy, provider configuration or guaranteed adherence.

Thirteen focused tests cover the installer. Observed failing regressions for
permission loss and dormant Codex-section removal were fixed. A separately
written installed-CLI probe covers preview, idempotence, preservation and
refusals. Native Kimi wrote the startup guide while Claude independently wrote
the package probe and integration changed the command. Addressed ownership notes
and a native Codex checkpoint review exercised actual coordination. A fresh
Codex process started from the non-Git parent workspace selected the intended
checkout and retrieved a current source packet. Exact evidence and gaps are in
the [execution ledger](docs/DOGFOOD-EXECUTION.md).

The shared skill also supplies a bounded direct-worker preamble to the existing
engineering adapter. One actual Flash/off review used that host-mediated path;
its substantive concurrency claim was not accepted. No raw Ollama tools or skill
discovery is claimed. Complete root usage/billing and a controlled comparison
are unavailable; measured whole-task savings remain open. Final hosted checks,
release asset hashes and installed readback must accompany shipment.

## 0.9.0 portable session lifecycle, 1 November 2026

Adds `connect ROOT`, a task-scoped JSON-lines shell transport over the existing
repository MCP server. It keeps root binding, source generations, private
handovers and addressed-note identity within one process. Optional task startup
reads coordination and publishes intended paths; explicit work steps renew its
lease when due. Clean close/EOF and handled input errors attempt per-slot finish,
with unknown outcomes reported without automatic replay. The shared skill now
describes startup, work steps and handover for native and shell hosts.

Ten focused tests cover the shell lifecycle. Three observed failing cleanup
regressions cover per-slot transport failure, abnormal input termination and
closed output while waiting for backpressure. Independent installed
package checks exercise the actual CLI, source generation, root isolation and
finished activity. Native Kimi continuation and the host-mediated Ollama packet
path supplied concrete review findings; Codex and Claude independently found
the output-closure defect. The failed first Ollama claim was
retained and rejected. Final native reviews and release gates are recorded in
the [execution ledger](docs/DOGFOOD-EXECUTION.md).

This transport does not inject native tools into an existing conversation,
install hooks, create a daemon, change providers or establish universal agent
adoption. Browser-safe core behaviour is unchanged; its version stays aligned
with the tools package. GitHub release tarballs and matching CI/install readback
are distribution gates. npm publication, native Windows qualification and
measured whole-task savings remain separate.

## 0.5.0 release preparation, 1 November 2026

Adds installed CLI/API task handovers and opt-in MCP save/resume with explicit
private storage, compatible expectedRoot guards on navigation requests, atomic
exclusive checkpoint publication and validation of checkpoint directories.
The unsigned v1 record format is retained. The browser-safe core changes only
its version, kept in step with the tools package.

Local workspace and isolated packed-package checks passed. Native Codex save,
Claude resume and Kimi resume/edit/stale-rejection were observed; Kimi used a
process-only project trust setting. Independent native review informed the
fault/cancellation/directory fixes. Details and limits are in the
[execution ledger](docs/DOGFOOD-EXECUTION.md#1-november-2026--native-acceptance-and-050-release-preparation).

Final commit CI, matching tarball checksums and fresh installation readback must
accompany the GitHub release. npm publication is not part of this release.
No task-cost, subscription-headroom, general G0–G4 completion or cash-saving claim
is made. The existing broader qualification gates remain open.

## 0.4.3 shipment checks, 27 September 2026

Navigation refresh no longer fails on a source-suffixed file that is not valid
UTF-8:

- Such a file, for example an MPEG transport-stream video segment saved as
  `.ts`, is skipped and counted as `invalidUtf8` in the refresh exclusions.
  The freshness manifest skips the same files, so status stays current, and a
  file that later becomes valid text makes the index stale as before. The
  0.4.2 install survey refreshed 267 of 268 local checkouts; the one failure
  was this case. On that checkout the fixed build indexed 1,920 files, skipped
  six as `invalidUtf8` and stayed current.
- `.gitignore` and `.z1p-navigation.json` that are not valid UTF-8 still fail
  the refresh.

`@forgesworn/context` is unchanged apart from its version, kept in step with
the tools package.

Local Node 24.21.0 checks from `npm ci --ignore-scripts` passed 457 tests,
independent packed-package smoke, navigation stdio smoke (now including a
skipped and counted invalid-UTF-8 source), 22 scale tests and the 10k postings
probe. Both unchanged benchmark gates passed with required-source recall 1.0:
raw evidence 37.02x, navigation 364.88x (the baseline is this repository's own
source, so the figures move with it).

Measured benefit: none shown. This restores coverage for affected checkouts
and was not measured on an executor. No token, subscription or cash saving is
claimed. Reconnect existing MCP servers after upgrading.

## 0.4.2 shipment checks, 27 September 2026

Local navigation widened so one client entry can serve every ordinary
checkout:

- The build caps rise to 600,000 indexed lines, six million postings, 128 MiB
  of source and 50,000 files. Nine ordinary ForgeSworn checkouts, several of
  them feature worktrees, had failed on the old 100,000-line cap. Single local
  runs with no scope files refreshed all nine; the largest indexed 307,510
  lines and 2.1 million postings at about 385 MiB resident.
- `.dart` is indexed lexically and returned by `build` packets; `plan`
  packets still reject it. This is exact-token support, not Dart parsing.
- `navigate` with no directory binds the canonical Git top level of the
  directory it starts in, for the life of the process, and exits with an
  error outside a checkout. `navigate <directory>` is unchanged.
- The server instructions name the bound root, so a client can compare it
  with its own checkout without a status call.

`@forgesworn/context` is unchanged apart from its version, kept in step with
the tools package.

Local Node 24.21.0 checks from `npm ci --ignore-scripts` passed 456 tests,
independent packed-package smoke (now including Dart and a no-directory
launch), navigation stdio smoke, 22 scale tests and the 10k postings probe.
Both unchanged benchmark gates passed with required-source recall 1.0: raw
evidence 36.88x, navigation 364.57x (the baseline is this repository's own
source, so the figures move with it).

Client acceptance of the no-directory entry in Claude Code is not yet
recorded. The setup guide keeps Codex on explicit roots because its default
server working directory has not been checked.

Measured benefit: none shown. These changes widen coverage and were not
measured on an executor. No token, subscription or cash saving is claimed.
Reconnect existing MCP servers after upgrading.

## 0.4.1 shipment checks, 23 September 2026

A `repository_packet` follow-up from a model-free reading of the 0.4.0 cost
screen's recorded sessions
([results](docs/experiments/screen-pro-040-20260923/RESULTS.md)):

- A build over the byte cap now returns, instead of a bare error, each
  requested TypeScript or JavaScript file's top-level declarations and class
  methods with their line ranges, and no source text, so the caller can
  request one block. It is still reported as an error.
- The text form prints the packet caveat in full on the first packet of a
  session and a one-line reference after that. JSON output is unchanged.
- The server instructions and the documented project instruction say not to
  re-read packet lines with other tools.

`@forgesworn/context` is unchanged apart from its version, kept in step with
the tools package.

Local Node 24.21.0 checks from `npm ci --ignore-scripts` passed 452 tests,
independent packed-package smoke, navigation stdio smoke, 22 scale tests and
the 10k postings probe. Both unchanged benchmark gates passed with
required-source recall 1.0: raw evidence 36.35x, navigation 360.81x (the
baseline is this repository's own source, so the figures move with it).

Measured benefit: none shown. The 0.4.0 cost screen on a DeepSeek V4 Pro
executor did not pass: 1.09 times plain tools' executor input and 1.22 times
Graphify's. These changes were found on the same locked tasks and have not
been measured on an executor. No token, subscription or cash saving is
claimed. Reconnect existing MCP servers after upgrading.

## 0.4.0 shipment checks, 23 September 2026

Local navigation gains two tools and loses most of the friction recorded in
the retrieval experiments:

- `repository_explore` answers one symbol per call: declaration source, scoped
  references with their enclosing declarations, importers and tests.
- `repository_coverage` is a deterministic pre-submit check. It lists explored
  files a draft leaves uncited and quotes that are not verbatim; it checks the
  first eight symbols and names the rest as not checked.
- Search takes `pathPrefix` and printable literals whose ends fall on whole
  tokens, not only identifiers. Search and packet responses render as compact
  text by default; pass `format: "json"` for the previous structure.
- Search, explore and coverage build the index on first use; an explicit
  `repository_refresh` is needed only after edits or branch changes.
- `repository_packet` queues concurrent calls (up to eight waiting), requires
  only `sources` through MCP, reads a whole file from a path alone or to the
  end when `endLine` runs past it, merges overlapping ranges and states file
  lengths in range errors.
- Plan mode also selects named classes, interfaces, type aliases and enums, so
  an anchor on a field or signature line returns its whole declaration.
- Served tool instructions and schemas are smaller (5,586 bytes for the tool
  listing).
- `@forgesworn/context` retrieval ranks by BM25 with a source-label bonus.

Local Node 24.21.0 checks from `npm ci --ignore-scripts` passed 451 tests,
independent packed-package smoke, navigation stdio smoke, 22 scale tests and
the 10k postings probe. Both unchanged benchmark gates passed with
required-source recall 1.0: raw evidence 37.93x, navigation 356.2x.
Commit-specific CI, archive checksums and registry checks accompany the
release; this entry does not pre-claim them.

External repository walkthrough (tool level, no model): the packed 0.4.0
tarballs installed outside the workspace, then `doctor` and a stdio MCP client
on `sindresorhus/ky` at `0d59458` (89 files, 18,463 locations). Explore built
the index on first use; a packet given only a path returned the whole file;
explore resolved `HTTPError` with references and tests; a literal search, a plan anchor on a
class field (whole class returned) and a read past the end of a file succeeded;
an edit made navigation stale and packets were refused until refresh, after
which the new line was found; paths outside the root and under `node_modules`
were refused; an unknown symbol returned an explicit empty result. This is not
client, developer or task acceptance on that repository.

Measured benefit: none shown. A locked repeated run on a DeepSeek V4 Pro
executor (72 cells, eight tasks, three repetitions;
[results](docs/experiments/repeated-pro-20260923/RESULTS.md)) found the
pre-release Context arm used more executor input than plain tools (geometric
mean ratio 1.17, 90% interval 0.79 to 1.36) and Graphify (1.31, 0.94 to 1.64),
and was accepted on 3 of 8 tasks against 5 for each. Its input followed extra
turns rather than larger tool results; the first-use build, whole-file packets
and range merging above remove the deterministic part of that overhead but are
not yet measured on an executor. No token, subscription or cash saving is
claimed for this release.

Reconnect existing MCP servers after upgrading. Clients that parsed the JSON
search or packet output must now request `format: "json"`.

## 0.3.3 shipment checks, 22 September 2026

The TS/JS scanner now binds calls to scoped compiler symbols over selected source
files. It avoids false shadowed targets and nested-callback attribution, follows
supported local aliases, rejects type-only/ambiguous exports and separates
same-named static/instance methods. Analysis uses no LLM and the compiler host has
no filesystem, configuration, default-library or network fallback. Full project
resolution and default-export expression assignments remain unsupported.

Implementation validation passed 420 tests, independent packed-package smoke and
both unchanged benchmark gates with required-source recall 1.0. Independent
review findings were repaired and rechecked. See the
[execution ledger](docs/DOGFOOD-EXECUTION.md#22-september-2026--scope-aware-tsjs-call-evidence-local-unreleased)
for attempts, repairs and the distinction between worker tokens and total cost.
Versioned shipment CI, archive checksums and public-download checks accompany the
GitHub release; this source entry does not pre-claim their outcome.

Install both matching 0.3.3 tarballs with Node 24. Existing MCP servers require a
reconnect after upgrading. npm authentication again returned HTTP 401 on
22 September; registry publication remains blocked. Actual client acceptance,
consumer upgrades and measured developer/subscription/cash benefits are separate
checks; this scanner correction does not close those gates.

## 0.3.2 shipment checks, 22 September 2026

Navigation and exact source packets now accept `.kts`, `.cc`, `.cxx`, `.hh`,
`.hpp` and `.hxx`, matching the broad scanner's existing lexical coverage.
Syntax-aware planning remains TS/JS-only and Dart remains unsupported.
See the [language support matrix](docs/LANGUAGE-SUPPORT.md).

Local Node 24.21.0 checks passed 402 tests, independent package installation,
both unchanged benchmark gates, navigation stdio smoke, 22 scale tests and the
10k postings probe. Added coverage checks each suffix's search, exact source
lines/hashes, stale rejection and refresh, policy exclusion, unsupported planning
and retrieval through installed stdio MCP. Commit-specific CI, public artifact
checksums and download verification accompany the GitHub release.

npm authentication still returns HTTP 401; registry publication is outstanding.
Upgrade using matching GitHub tarballs or the source build, then reconnect the
MCP server: refreshing its source index does not reload its implementation.
These checks do not establish new Claude lifecycle acceptance or measured
whole-task/subscription/cash savings. The first actual Claude audit and its
incomplete host-cost coverage are recorded in the execution ledger.

## 0.3.1 shipment, 22 September 2026

This patch adds an installed, read-only `doctor` command that verifies the exact
Git checkout, all four repository tools and one source line's generation/hash
through a fresh stdio connection. It reports client acceptance as `not-tested`;
an SDK probe does not establish Claude/Codex task acceptance.

The raw-evidence benchmark now uses versioned v2 synthetic collections, retaining
every corpus chunk within the existing 128-record and 32-collection bounds.
Each question queries every collection and counts every response. Per-call
budgets and gate thresholds are unchanged; the total per-question budget scales
with the collection count. See [the methodology](benchmarks/README.md).

The version-bumped 0.3.1 local checks passed 386 tests, independent installed-package smoke,
both benchmark gates, navigation stdio smoke, 22 scale tests and the 10k postings
probe. Raw v2 measured 32.53x and navigation 270.71x, both with required-source
recall 1.0. Commit-specific CI and artifact checksums accompany the GitHub release. No new client,
consumer or whole-task savings acceptance follows from these checks.

npm authentication returned HTTP 401 on 22 September. Registry publication
remains blocked; matching release tarballs provide the independent installation
route. The next adoption gate is an accepted Claude task with complete usage,
repair and review accounting, alongside continuing Codex use.

## Current internal adoption review, 21 September 2026

The [ForgeSworn dogfooding plan](docs/FORGESWORN-DOGFOOD-GOALS.md) now tracks
remaining internal adoption work separately from public release gates.
On `dda2284` plus the six existing freshness code/test/doc modifications,
`npm run check` passed 33 core tests, 77 tools tests and independent tarball
smoke under Node 24.21.0 on macOS. Both built benchmark runners passed with
`--check` and declared-source recall 1.0. No benchmark threshold was changed.

Actual Codex MCP refresh/search returned `freshness: current`: 60 files,
8,033 indexed locations, and a 12-result / 2,844-byte first search page with a
continuation. This snapshot preceded the new planning documentation. Freshness
work remains uncommitted, so these are working-tree results.
[Main CI](https://github.com/forgesworn/context/actions/runs/35588618564) passed
for `dda22841b9cc38735b67f84e04dc5e07e2d048c2`, independently of those local changes.
Exact `0.3.0` registry lookups for both packages returned E404.

The dated baseline and blocker lists below are historical. Local navigation now
provides a separate route beyond 128 locations, refresh and Codex tool use are
implemented, and a [paired diagnostic trial](docs/PAIRED-TRIAL.md) has run.
Signed v1 still has a 128-record ceiling; complete-task monetary savings,
Claude tool-use acceptance, public release qualification and broader ecosystem
adoption remain open. No G0–G4 gate is closed by this review.

## Source shipment verification, 21 September 2026

The scale-foundations shipment passes 33 core tests, 28 tools tests, independent packed-package smoke, both token benchmark gates, 22 synthetic scale tests and the 10k posting-index runner. The memory blob fixture now copies Node Buffer inputs independently and rejects non-string digests before coercion. CI includes navigation recall, both scale suites and the 10k probe. These are source-shipment checks, not closure of G0-G4 or an npm publication. PR and main CI provide commit-specific remote evidence; earlier entries below remain historical snapshots.

Updated: 21 September 2026.

## Candidate metadata

| Field | Value |
| --- | --- |
| Evidence date | 21 September 2026 |
| Tested commit | `5540c4d` |
| Working tree | Uncommitted `README.md`, `GOALS.md` and this ledger are documentation changes only |
| Runtime | Node v24.21.0 |
| Platform | macOS arm64 |
| Registry | `@forgesworn/context-tools@0.3.0` is not published |

Overall status: **G0 in progress, not passed.**

The tested commit builds and its current automated tests pass.  CI has not been rerun for the eventual release commit, known release gaps remain, and no readiness or security conclusion follows from this evidence.

## Commands and observed outcomes

```sh
npm run check && npm run benchmark:tokens:check && npm run benchmark:tokens:parity
```

| Check | Outcome | Evidence |
| --- | --- | --- |
| TypeScript builds | Passed | Both workspace packages compiled |
| `@forgesworn/context` tests | Passed | 4 files, 25 tests |
| `@forgesworn/context-tools` tests | Passed | 4 files, 24 tests |
| Packed-package smoke | Passed | Independent Node import, declarations and browser bundle; independent CLI create, append and restart recovery |
| Raw evidence benchmark | Passed | 26 files, 67,087 baseline tokens, 6 queries, aggregate 28.30x reduction multiplier, 96.47% reduction, minimum declared-source recall 1.0; 10x regression floor passed |
| Navigation benchmark | Passed with material limitation | 25 files, 60,541 baseline tokens, 8 queries, average 140.71x, minimum 138.54x and median 140.47x, minimum declared-source recall 1.0; 71.5x reference target passed |

The navigation scan retained 128 graph records and dropped 111.  This makes the present collection ceiling a release and product blocker for whole-codebase claims.  The navigation result measures compact pointers to required sources.  It is not sufficient answer evidence and is not a measured inference-bill saving.

## Gate status

| Gate | Status | Evidence and remaining gaps |
| --- | --- | --- |
| G0 reproducible baseline | In progress | Local build, 49 tests, packed smoke and both benchmarks passed. The release commit and a current CI run remain outstanding. Test-to-gate coverage is recorded below. |
| G1 trust boundaries | Partially evidenced | Tests cover grant and scope rechecks, proof refusal, uploader signing boundaries, bounded traversal and scanner path/symlink handling. The full negative boundary matrix and published threat model remain outstanding. |
| G2 usable evidence | Partially evidenced | Tests cover deterministic scans, corrections, provenance, ambiguity and response bounds. Repository refresh across deletion and rename is not implemented or proven. The 128-record collection ceiling prevents whole-codebase claims. |
| G3 independent use | Partially evidenced | Real tarballs work outside the workspace. A published-registry install, documented end-to-end walkthrough and named real MCP client robustness check remain outstanding. |
| G4 cost per accepted task | Not started | No paired pilot trial has run. Current token benchmarks do not measure accepted task quality, retries, review time or billed cost. |

## Existing test evidence

- `retrieval.test.ts`: bounded query hits and one-hop links without external reads; current-head corrections; exact UTF-8 caps and oversized omission; source revisions are not conflated.
- `graph.test.ts`: atomic links and cycles; bounded query and path operations without crossing collections; provenance; invalid, absent and corrected endpoints; byte, depth and node caps; corrected stale topology; deterministic shortest paths.
- `index.test.ts`: grant and scope rechecks; identity sharing and restore; malformed provenance; unknown proof and personal-sharing refusal; host proof adapter; uploader signing boundaries.
- Scanner tests: deterministic JS/TS and conservative broad-language output; hidden, generated and symlinked trees ignored or rejected; UTF-8 and resource bounds; append-safe relations; ambiguous packages and links handled.
- `blossom.test.ts`: published envelope fixture compatibility.
- The package smoke builds real tarballs and checks the independent consumers described above.

These statements describe the named tests.  They do not extend to untested environments, attacks or integrations.

## Known blockers

1. Design and prove a route beyond 128 records while keeping each read bounded.
2. Define and test repository refresh for changed, deleted and renamed files, including explicit stale-snapshot behaviour.
3. Exercise initialisation, errors, cancellation and bounded results through a named real MCP client.
4. Publish the matching packages through the authorised process, then repeat the independent smoke against the registry versions.
5. Run CI on the eventual release commit and record its result separately from this local pass.
6. Publish the threat model and complete the negative trust-boundary test matrix.
7. Run the paired cost-per-accepted-task trial.  Include retries, failures, review effort, scan/refresh cost and the actual charging basis.

## Claim boundaries

- Passing these checks does not establish that Z1P Core is secure, release-ready or production-ready.
- The broad-language scanner is conservative lexical navigation, not compiler-level semantic analysis.
- The benchmark corpora and declared-source checks do not prove task answer quality.
- No cost saving is claimed until the paired trial measures complete accepted tasks.
- Registry availability, current CI, a real client workflow and normal-work use remain separate gates.

## Next action

Follow the [enterprise scale review](docs/ENTERPRISE-SCALE-REVIEW.md): prove indexed queries and resource budgets before implementing a new cryptographic paging format.

## Subsequent working-tree checks

Adding the experimental paging memory stores increased the test count to 55; both builds, all tests and independent package smoke passed.  Raw-evidence reduction was 28.90x with minimum declared-source recall 1.0.

The expanded navigation corpus failed: 27 files, 128 retained records, 122 dropped records, and `retrieveView` source recall 0.  The earlier passing baseline above remains historical evidence only.  The current working tree does not pass the full gate.  No scanner repair has been applied, and no benchmark threshold has been relaxed.

### Worker implementation follow-up

The scanner regression above has now been repaired by adding bounded exported-name anchors to file records and allocating symbol detail round-robin across files.  Existing IDs, source fields and the 128-record limit are preserved.  Full workspace verification passed: 31 core tests, 28 tools tests, independent package smoke and both unchanged token benchmark gates.  Navigation minimum declared-source recall is again 1.0, with aggregate reduction 144.73x on this working tree.

The separate [synthetic scale probe](benchmarks/scale/README.md) adds eight passing tests and successful 10k/50k and 100k/500k record/edge runs.  This prototype is not integrated into Core and does not lift the current collection limit or qualify private-data storage.
