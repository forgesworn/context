# Retrieval benchmarks

## Consumer impact

`npm run benchmark:impact` builds the tools and creates five disposable Git
projects. The fixed expectations cover one local consumer, its indirect
development consumer, a separate locked release and an unresolved external
path. The check compares identity, depth, scope, source attribution, versions
and selected import and test hints. It fails on a missing or unexpected
consumer, incorrect attribution or evidence, dirty selected inputs, or an
incomplete report. It reports elapsed time for one CLI invocation and reply
bytes. These measurements exclude setup and say nothing about review time,
model usage or billing.

For a real project, prepare a [private selection](../docs/DEPENDENCY-SNAPSHOTS.md)
and a separate expectations file from independent inspection of the selected
commits before invoking the tool. The minimum per-consumer fields are
`depth`, `scope`, `source` and `resolution`. Key each consumer and local source
by `repository-id/manifest-path`. Include the full consumer commit in `commit`
and any additional evidence to check, such as `lockedVersion`, `sourceVersion`,
`reason`, `references` or `suggestedChecks`. For example, an expected release
consumer could look like this.

```json
{
  "package": "palette",
  "ecosystem": "npm",
  "consumers": {
    "site/package.json": {
      "depth": 1, "scope": "dependencies", "source": null,
      "resolution": "locked-artifact", "lockedVersion": "1.3.0"
    }
  }
}
```

```sh
npm run benchmark:impact -- --root /absolute/workspace \
  --spec /private/selection.json --expect /private/expected.json
```

Repeat with a top-level `producer` ID and only its expected local consumers
to check attribution independently. An empty `consumers` object requires zero
matches. Keep the spec, expectations and individual project results private.
The benchmark prints aggregate counts. A successful run applies only to the
selected evidence and declared expectations.

## Small, targeted lookups

Run `npm run benchmark:targeted` to check the overhead of a known-identifier
lookup in TypeScript, Rust and Kotlin. Each short fixture contains a definition,
a caller and a negative-input check. The two paths are `git grep -n -w -C 2`
and a fresh in-process MCP server using JSON search followed by a text packet
planned from the returned lines. Each must return the required code. No project
code is executed. The fixture lives in a disposable local Git repository.

The command alternates order across three repetitions per language and reports
minimum, median and maximum elapsed milliseconds and reply tokens. The timer
includes starting Git or connecting the MCP client and building the index.
It excludes fixture setup, Node module loading and tokenisation. The offline
`o200k_base` counts cover tool replies only. The packet includes provenance
and coverage information that grep does not supply.

On 15 December 2026 the local run returned these token counts, expressed as
medians with ranges in brackets.

| Fixture | Git grep | Search and packet |
| --- | ---: | ---: |
| TypeScript | 111 (111–111) | 691 (686–692) |
| Rust | 113 (113–113) | 697 (697–698) |
| Kotlin | 111 (111–111) | 700 (695–700) |

For these small lookups a direct search returned all the requested lines with
less overhead. The examples say little about unfamiliar code or cross-project
changes. Whole-task usage, quality, human review time and bills remain unmeasured.
The existing regression thresholds below are unchanged.

## Token reduction

Run `npm run benchmark:tokens` to compare bounded Context retrieval with the
naive alternative of sending this repository's complete TypeScript and Markdown
corpus for every question. `npm run benchmark:tokens:check` also enforces full
required-source recall and a conservative 10x regression floor.

The benchmark counts the exact compact JSON strings with the offline
`o200k_base` tokenizer. Each fixed question declares the source files required
to answer it; reducing tokens by omitting required evidence fails the check.
Results are deterministic apart from intentional corpus changes and require no
model, API key or network access after dependencies are installed.

The fixture enters at the already-authorised `ContextView` boundary with fixed
record IDs, authors and event IDs. Signature and grant verification are tested
elsewhere; excluding fresh signatures prevents random signature bytes from
changing tokenizer merges between benchmark runs.

## Raw-evidence benchmark v2: growing corpora

The original v1 runner rejected a corpus above 128 chunks because it used one
synthetic signed-collection view. The repository grew to 136 chunks while adding
the installation doctor. V2 retains the complete original file selection,
3,600-character chunks, fixed questions and required sources. It partitions the
ordered records into consecutive collections of at most 128 records, within the
existing maximum of 32 collections. Nothing is dropped, and partitioning does
not depend on the query or expected answer. Larger corpora still fail explicitly.
Production signed-collection limits and authorisation are unchanged.

For every question, v2 calls the existing `retrieveView` once for **every**
collection, each with the original 8,192-byte, four-record response limits and
related expansion disabled. Token and byte totals sum each complete response,
including empty responses, metadata and duplicate evidence. Required-source
recall uses the union of returned sources; accounting never deduplicates or
discards responses. The report exposes each collection's cost, call count,
collection sizes, indexed record count and a corpus digest.

The per-call budgets are unchanged; the **total per-question budget scales with
the number of collections**. This is an explicit benchmark runner loop, not a
new production aggregate API, global ranking or cross-collection graph traversal.
It measures response payloads only: request tokens, MCP framing, model work,
indexing, signature verification and host/reviewer effort are outside this gate.
The existing 10x regression floor and full required-source recall still apply.
For a single collection the retrieval payload remains identical to v1. Multi-
collection results have a new `forgesworn-context-token-reduction-v2` label and
must not be presented as directly comparable to historical v1 results. The v1
runner remains reproducible from Git history; locked D5 experiments are untouched.
This synthetic naive-baseline comparison does not establish subscription or cash
savings, or guarantee a sufficient answer merely because a source was returned.

`npm run test:benchmark-corpus` checks partition boundaries, capacity rejection,
evidence beyond record 128, empty-response accounting and v1 single-view parity.

Run `npm run benchmark:tokens:parity` for the distinct source-navigation gate.
It compares the full raw TypeScript corpus with exact compact JSON returned from
the deterministic source graph, requiring every predeclared source to be found.
This measures the cost of knowing where to look, not the cost of reading enough
source to answer a question. The raw-evidence benchmark above remains the answer
evidence regression gate and the two results must not be combined.

Graphify publishes a 71.5x result (about 123k naive tokens versus 1.7k per query)
for its own 52-file mixed corpus. We record 71.5x as the parity target, but do
not call results directly comparable: Graphify does not publish its tokenizer,
full query set or evidence-recall protocol, and these benchmarks use a different
corpus. Reaching the number demonstrates measured navigation compression parity,
not reproduction of Graphify's result or sufficient evidence to answer.
