# Offline daily usage imports

The checkout now provides `scripts/daily-usage.mjs` for FS2. It imports explicitly
selected Claude Code or Codex usage exports and summarises task receipts offline.
Explicit CLI captures from Codex, Claude and Kimi have a separate invocation
import; Ollama helper attempts retain their existing importer.
It needs Node from `.nvmrc`; it does not need a model, provider SDK, login or
network connection. Accounting is also available through the installed
`encrypted-context usage` command (`z1p usage` with the owner's wrapper). The
checkout scripts are compatibility entrypoints for that implementation. This
is not a new MCP operation. It does not alter client configuration or collect
transcripts automatically. Only [`usage sessions`](#see-where-session-input-goes)
reads whole folders, and only the ones you name.

## See where session input goes

`usage sessions` totals the Claude Code and Codex logs in folders you name. Use
it to find what drives token use, and to compare sessions started before and
after a change.

```sh
encrypted-context usage sessions --claude ~/.claude/projects \
  --codex ~/.codex/sessions --since 2026-12-01 --split 2026-12-15
```

For each client it shows calls, input, cache share, output, mean context per call
and the five largest sessions. It also shows how much input comes from:

- the part of each call's context above `--ceiling`, 200,000 tokens by default
- agents, and sessions over 300 calls
- each model and effort level
- responses that wait or check CI (Claude Code only)

The first call of a new session is a guide to what loads at startup, such as
instructions and tool definitions.

How it counts:

- A response logged on several lines, or copied into another log, counts once.
- A response can run the model more than once, for example around an advisor
  call. Each pass is a call with its own context. Advisor calls are listed
  separately.
- A response waits or checks CI when every tool call in it is a waiting tool, or
  a Bash command containing `sleep N`, `gh run watch|view|list` or
  `gh pr checks|view|status`. Such a command can do other work too, so read the
  share as an estimate.
- Sessions with an unknown start time count as started before `--split`.
- Records it cannot read are reported as not counted.

It reads every `.jsonl` file in those folders that changed since `--since`. There
is no default folder, and links inside them are not followed. Nothing is written
or sent. The output holds totals, dates, and model and effort names. `--names`
adds log paths, which can include project names. `--format json` gives the
figures to scripts.

Clients may delete old logs, so an earlier period can be incomplete. Input counts
every token processed, including cache reads. It is not a bill or an allowance.

## Reconcile a whole task

```sh
z1p usage task --input /absolute/private/host-usage.json \
  --input /absolute/private/review-usage.json \
  --spec /absolute/private/task-inventory.json --out /absolute/private/task-total.json
```

Use [the inventory example](examples/task-usage-inventory.json). List every
attempt, including repairs and unknown outcomes, with its client, phase and
receipt checksum (or `null` when missing). Mark each phase `used`, `not-used`
or `unknown`. A used phase needs attempts. `inventoryComplete` is your explicit
declaration, not something inferred from the receipts. One receipt cannot cover
two listed attempts. Request-window receipts may cover multiple requests in
the named attempt/window; invocation receipts describe one invocation.

Missing attempts, unassigned receipts, unknown phases or incomplete input/output
counters keep `taskTotalTokens` null. `completeAsDeclared` means the declared
inventory reconciles; `independentlyVerified` remains false. Whole-task billing
and savings remain unknown. Do not mark omitted host preparation as `not-used`
merely because no receipt is available.

## Import Kimi Code session-export counters

Kimi Code 2.x's prompt stream still has no qualified token counters. A separate
import accepts its explicitly selected **fresh one-prompt main-agent** session
export, wire protocol 1.5. Obtain the chosen session's `manifest.json` and
`agents/main/wire.jsonl` locally from its ZIP export; no archive extraction or
session discovery is performed by this importer.

```sh
z1p usage import-kimi --input /absolute/private/wire.jsonl \
  --manifest /absolute/private/manifest.json \
  --spec /absolute/private/kimi-spec.json --out /absolute/private/kimi-usage.json
```

Use the CLI invocation spec with `client: "kimi"` and `freshSession: true`.
The manifest session ID must match; it is not authenticated provider evidence.
Import includes only additive `usage.record` events for agent `main`, once.
Fresh input, cache read and cache creation form input total; output is separate.
Cumulative status, context-window counts, prose and estimates are ignored.
Duplicate indistinguishable usage events, multiple prompts, mismatched identity,
out-of-window usage and unsupported protocol versions reject. Other agents need
their own future qualified evidence; they are excluded and reported here.
Missing counters remain unknown, reasoning remains unknown, and the receipt is
one CLI invocation aggregate, not a provider-request count.

The counter mapping follows upstream
[usage accumulation](https://github.com/MoonshotAI/kimi-code/blob/main/packages/agent-core-v2/src/session/usage/usageAgentModel.ts)
and [input totals](https://github.com/MoonshotAI/kimi-code/blob/main/packages/agent-core-v2/src/human/llm/usage.ts).

## Capture a task window as you work

Use [the task profile](examples/daily-usage-profile.json) to supply task,
developer, repository, account and exact client session IDs once per task/phase.
Use nonsecret labels; the profile and boundary retain the session ID locally.
`client` is `codex`, `claude` or `kimi`. Start before preparation, between requests:

```sh
node scripts/daily-usage.mjs start \
  --spec /absolute/private/task-profile.json \
  --out /absolute/private/task-start.json
```

After the last request has finished and its usage event has been recorded, close
the window. For a complete task this includes repairs and review; a separate
review session needs its own profile/window with the same task ID and phase
`review`. Do not finish a window while a request is still running.

```sh
node scripts/daily-usage.mjs finish \
  --input /absolute/private/task-start.json \
  --out /absolute/private/task-import.json

node scripts/daily-usage.mjs import \
  --input /absolute/private/session-export.jsonl \
  --spec /absolute/private/task-import.json \
  --out /absolute/private/task-usage.json
```

`start` records the local UTC clock; `finish` produces the existing import spec.
It does not read a transcript, identify a session or contact a provider. Both
commands require an existing private directory and write new mode-0600 files.
They reject symlinks, oversized inputs, extra fields and overwrites. The original
boundary stays unchanged. Its checksum detects accidental edits, not dishonest
attribution. A reversed/equal clock is rejected; other clock drift is not detected.

The generated spec leaves acceptance, review duration and every coverage field
`null`. Review and set those assertions explicitly before import when established;
keep shared task assertions consistent across host/worker/reviewer specs. Elapsed
window time is not review time. `contextUsed` comes from your profile and may stay
`null`. A captured window proves neither complete usage nor savings.

Start a new window when switching task, phase, session or checkout. The repository
label is operator supplied: these commands do not watch Git, retarget MCP or verify
worktree identity. Summary rejects overlapping windows for different tasks/phases
in the same client session; independent sessions may run concurrently.
Keep the request-boundary and stable-export requirements below. For a task already
underway, label the captured portion incomplete; use the manual import spec for
older boundaries supported by evidence. Do not pretend a new start covers earlier
preparation. Ollama attempts continue to use `import-worker` and explicit attempt
IDs; task capture does not replace their receipt evidence.

## Import a selected task window

Keep the input export, specification and output in private local storage. Use
absolute paths without symlink ancestors. If a live session file is still growing,
first obtain a stable export; the importer rejects detected changes while reading.

Copy [the import specification](examples/daily-usage-import.json), replacing its
sample IDs and timestamps. `sessionId` must be the exact session in the export.
`from` is inclusive and `to` exclusive, both UTC. Attribution follows the usage
event's timestamp, not the request start: prefer task boundaries between requests.
A request crossing a boundary cannot be split accurately by this tool.

```sh
node scripts/daily-usage.mjs import \
  --input /absolute/private/session-export.jsonl \
  --spec /absolute/private/task-import.json \
  --out /absolute/private/task-usage.json

node scripts/daily-usage.mjs summary \
  --input /absolute/private/task-usage.json \
  --input /absolute/private/another-task-usage.json \
  --out /absolute/private/weekly-usage.json
```

Outputs are new files only, mode `0600`; existing files are never overwritten.
Success prints a schema and checksum, not transcript content. Errors are generic
and exit 2. A successful import may still have incomplete usage or task coverage;
read its warnings and totals. Source/output hashes detect accidental changes,
not authenticity or faithful selection by an operator.

The specification assigns stable nonsecret task/developer/repository labels, an
optional account label, phase and outcome assertions. Use `category: development`
for work building Context, `evaluation` for trials and `ecosystem-task` for normal
application development. This keeps tool-building investment separate from the
workflow it is meant to improve. `accepted`, `contextUsed`, review time and all
coverage fields remain `null` until explicitly established; import never derives
them from tool success. Do not put credentials, private paths or prose in labels.

The original [daily receipt draft](examples/daily-use-receipt.json) remains a
manual task worksheet. It is not this import specification or an accepted input
to the paired D5 reporter. The new command has its own versioned receipt format.

## Import an Ollama worker attempt

The same offline tool accepts one raw `ollama_task.py` `receipt.json` per
`import-worker` call. Use the [worker specification](examples/worker-usage-import.json)
with the same task/developer/repository labels, outcome assertions and review time
as the host receipt. Set `client: "ollama"`, `phase: "worker"` and the fixed
`sessionId: "ollama-workers"`. Assign the actual worker account separately from
the host account; a localhost endpoint does not establish free inference.

```sh
node scripts/daily-usage.mjs import-worker \
  --input /absolute/private/worker-attempt/receipt.json \
  --spec /absolute/private/worker-import.json \
  --out /absolute/private/worker-usage.json

node scripts/daily-usage.mjs summary \
  --input /absolute/private/host-usage.json \
  --input /absolute/private/worker-usage.json \
  --out /absolute/private/task-summary.json
```

The helper currently records neither a stable request ID nor a wall-clock time.
Supply `attemptId` and `at` explicitly from your task evidence. Reuse one unique
attempt ID across copies/imports; give every actual retry or repair a new ID,
even if its prompt and counters match. Do not derive IDs from a prompt hash,
receipt bytes or filenames. `at` is the operator-recorded accounting timestamp,
within the selected half-open window; it is not a provider-certified request time.
If original timing is unavailable, disclose a capture-time attribution in your
private task ledger rather than inventing a request time. Identity and timing
assertions cannot be authenticated by this importer. Renaming a duplicate with a
new ID can overcount; reusing an ID for separate identical attempts can undercount.

Imports retain known prompt/completion counters, including truncated or unusable
drafts. Refused, unknown, busy and refused-pending receipts retain unknown usage;
busy and refused-pending are coordination outcomes, not proof of inference calls.
The summary's `workerAttempts` counts each distinct recorded attempt by status.
Different tasks may overlap in time; the same attempt cannot be reassigned to a
different task/account or combined with conflicting metrics or statuses.
After reconciling an unknown attempt, retain its history privately and select the
reconciled receipt for aggregation; do not import both versions or assign a new
attempt ID merely to avoid the conflict check.

Cache and reasoning counters remain unknown. The helper's model and thinking
fields describe the requested configuration, not independently confirmed returned
model metadata. Warnings preserve these limitations. Successful generation is
not accepted implementation: `accepted` and coverage remain explicit task-level
assertions. Keep the helper's separate review receipt and actual test evidence
privately; this adapter does not import review prose or measure host review time.

The adapter reads only the selected receipt (maximum 4 MiB) and spec. It never
opens adjacent prompts, answers, HTTP diagnostics or review files, and strips
task prose, endpoint and provider error bodies from its output. No worker replay,
provider calls or directory discovery occur. The existing private-path, stable
read, no-overwrite and generic-error rules apply. Preserve original 402 receipts
privately for diagnosis; they are not exposed in the aggregate.

## Import an explicit CLI invocation

Use `import-run` for a stable capture from `codex exec --json`,
`claude --print --output-format stream-json --verbose`, or
`kimi --prompt ... --output-format stream-json`. No command is executed by the
importer. Supply the [invocation specification](examples/cli-usage-import.json):

```sh
node scripts/daily-usage.mjs import-run \
  --input /absolute/private/cli-capture.jsonl \
  --spec /absolute/private/cli-invocation.json \
  --out /absolute/private/cli-usage.json
```

The spec adds a stable `attemptId`, an operator-recorded accounting timestamp
`at`, and an observed `exitCode` (0–255 or `null` when unknown). Reuse the attempt
ID for copies of one invocation; allocate a new ID for each actual retry or
resumed process. Capture-file names, content hashes and timestamps do not identify
an inference attempt. Changing an ID on a copied capture can overcount. Keep
the attribution evidence privately; the importer cannot authenticate it. If only
capture time is known, disclose that limitation rather than inventing provider
request times. `at` must lie within the declared half-open window.

Each import covers one invocation, not a time-filtered subset of its requests:

- **Codex:** one thread identity and at most one turn. Import its final
  `turn.completed.usage` once; failed or missing terminal usage remains unknown.
  A terminal event must end the capture. Ambiguous multi-turn streams are rejected.
- **Claude:** one final `result` for the selected session. Add `freshSession: true`
  to the spec, based on an actual fresh launch without resume/continue/fork.
  Resumed-session accounting is not qualified by this adapter. Import only the
  result's `usage`, covering the main loop; subagent usage needs separate evidence.
  Do not add per-message counters, nested iteration/cache breakdowns, `modelUsage`
  counters or price estimates to it. One returned model key may label the
  aggregate; multiple model keys leave its model unknown. The final result must
  end the capture; multi-result streaming sessions are rejected.
- **Kimi:** the qualified shape starts with `system.version` and ends with one
  matching `session.resume_hint`. It records one invocation with all usage,
  model and effort fields unknown. No counter mapping is qualified for this
  stream; assistant prose does not establish usage.

An exit code describes the observed process outcome, not task acceptance or
complete inference usage. Failed runs retain any reported counters; missing
usage is never converted into a zero. Existing acceptance, review-time and
coverage assertions stay explicit, and billing/savings remain unknown.

Invocation receipts use `context-daily-cli-usage-v1`. A summary containing one
uses `context-daily-summary-v2`: `cliInvocations`/`observedInvocations` count
captured invocations, while `observedRequests` is `null` for a cohort containing
an aggregate. Duplicate counts describe usage records, not provider requests.
Legacy-only summaries keep their v1 format. Copies deduplicate with the same
invocation ID and attribution; conflicting counters, status or attribution are
rejected. Aggregates and request-level transcripts for the same client/session
cannot be combined, even with different declared time windows, because that
could count the same inference twice. Reconcile them explicitly and select one
accounting route. Different client sessions and existing Ollama receipts can
share a task summary.

Input/source bounds, private-file rules, no-overwrite writes and generic errors
are the same as the other imports. Captures are not discovered automatically;
their source prose, commands, private paths and provider diagnostics are not
copied into receipts. This remains checkout developer tooling, available by its
absolute script path from any working directory, rather than a packaged command.

The accounting contracts are supported by the
[Codex event definitions](https://github.com/openai/codex/blob/main/codex-rs/exec/src/exec_events.rs),
[Claude usage guidance](https://code.claude.com/docs/en/agent-sdk/cost-tracking),
and the selected retained CLI captures. The
[Kimi command reference](https://www.kimi.com/code/docs/en/kimi-code-cli/reference/kimi-command.html)
documents stream output; it does not qualify counters in our captured shape.

## Supported exports and accounting

| Source | Imported usage | Limitations |
| --- | --- | --- |
| Codex rollout JSONL | `token_usage_record.payload.usage`, keyed by session and response IDs | Ignores cumulative `event_msg/token_count`, `thread_token_usage` and `turn_token_usage`. Older cumulative-only logs are reported incomplete, not converted to a zero or guessed task delta. Model/effort come from a matching prior `turn_context` when available |
| Claude Code transcript JSONL | `assistant.message.usage`, keyed by `sessionId` and message ID | Model comes from the message; effort is unknown in this supported shape. Partial streamed copies with conflicting usage become an unknown record. Use the separate `import-run` route for qualified CLI captures; arbitrary provider/API exports are not supported |
| Ollama helper receipt JSON (`import-worker`) | `reportedTokens.prompt` and `completion`, keyed by the explicit attempt ID | Operator-supplied timestamp/identity; requested model/effort; unknown cache, reasoning and billing; no automatic helper review import |
| Codex CLI JSONL (`import-run`) | One completed turn's aggregate, with explicit invocation identity/time | One turn only; model/effort unknown; no mixing with transcript usage from that session |
| Claude CLI JSONL (`import-run`) | One fresh session's final main-loop aggregate | Requires `freshSession: true`; excludes subagent usage and price estimates; no resumed-session or multi-result qualification |
| Kimi CLI JSONL (`import-run`) | One identified invocation with unknown usage | Counter/model/effort extraction is not qualified; unknown is not zero |

Codex input already includes its reported cache fields. Claude's input total
adds fresh input, cache reads and cache creation once. Cache creation's nested
breakdown is not added again. Reasoning output is a subset when reported;
Claude thinking counts are retained only from explicit
`output_tokens_details.thinking_tokens`, validated as an output subset; they are
not inferred from prose. Missing metrics remain `null`,
including omitted cache fields; independently known metrics are retained.

Identical request copies are deduplicated, retaining the earliest event time.
Conflicting copies within one import remain one unknown record. Summary removes
identical receipt repeats and identical request repeats with the same task,
account, repository and phase. It rejects differing request data or conflicting
attribution, including overlapping windows assigned to different tasks/phases.
Do not merge a partial and a later repaired receipt; choose the intended capture.
Timestamp differences alone do not create a second request: same-task copies
keep the earliest observed time. A repeated request assigned to a different task
still requires explicit reconciliation rather than guessing task ownership.

A task may include a Codex host and Claude review. Task outcome, developer,
repository, category and review time must agree; usage remains in separate
client/account/model/effort/Context-use cohorts. Cohort task counts must not be
summed as a count of distinct tasks. The top-level task list deduplicates them.
Summary retains rejected and unknown tasks and the asserted coverage of every
receipt. It does not authenticate assertions or infer whole-task completeness.

Each metric reports a known subtotal, unknown record count and complete total
for the **selected observed records**. Empty selections have a null complete
total. This does not establish that all host, worker or reviewer activity was
captured. Unrecognised events are counted, missing request/session identity is
flagged, and malformed selected usage fails the import. Source content, raw
session/response IDs and input paths are omitted from output; their hashes and
selected metadata remain. Keep even these reduced receipts private by default.

Limits: 64 MiB per log, 4 MiB per line, 100,000 lines; 64 KiB specification;
16 MiB output/individual summary input; 32 receipt inputs with 32 MiB combined
input and 100,000 records across unique receipts. Regular-file/ancestor checks
reject symlinks and detected file replacement. They are not a filesystem sandbox
against a hostile process racing parent directories. No source files, paths or
URLs stored inside the exported transcript are followed.

## What the summary cannot tell you yet

Cash savings, monthly spend and token savings stay `null`: this is observed-use
accounting, not a baseline comparison or billing importer. It never estimates a
subscription allowance from tokens. Reconcile account bills using the
[monthly review](examples/monthly-savings-review.md), separately from measured
same-model task comparisons. Pricing estimates and invoice attribution are
different evidence. Account identifiers group usage; no subscription charge is
invented or multiplied by the number of tasks.

Remaining FS2 work: wider client-version coverage,
complete everyday host/worker/review captures and convenient weekly report
rendering. Explicit task boundaries and worker-helper receipt imports are available. The current tool handles explicit exports immediately, and `usage sessions` reads folders you name;
automatic session discovery, provider authentication and telemetry are excluded.

## First local acceptance

On 22 September 2026 a frozen, usage-only projection of the explicitly selected
Context session was imported for 07:00–07:50 UTC. It produced 49 request records,
6,014,669 input tokens (5,693,056 reported cached) and 41,646 output tokens.
Reported reasoning, 4,327 tokens, is already included in output. There were no
duplicate/conflicting request records in that selection. Some model/effort
metadata was unavailable and all whole-task coverage assertions were false.

This is a partial Context **development** window, not an accepted Heartwood task,
a baseline, a complete cost of this implementation or evidence of savings. No
real Claude export was present in the selected Context export directory; the
Claude adapter had synthetic fixture acceptance only at that point. The active Heartwood
session was not inspected or modified. Private evidence is recorded in the
[execution ledger](DOGFOOD-EXECUTION.md).

## First real Claude export acceptance

On 22 September 2026, Claude Code 2.1.278 completed a read-only Context language
coverage audit using an independently installed 0.3.1 MCP package. Its frozen
transcript contained 19 assistant entries representing seven unique message IDs.
The existing importer removed 12 identical usage copies, found no conflicts and
reconciled exactly with the CLI result: 166,442 total input tokens (130,617 cache
reads, 35,811 cache creation and 14 fresh input) plus 5,322 output tokens. Cache
creation's nested breakdown was not added again. No adapter code change was needed.

The observed model was `claude-sonnet-5`; medium effort was requested in the launch
command, but transcript effort remains unknown to the adapter. The CLI separately
reported 1,310 thinking tokens within output; this adapter deliberately leaves
reasoning unknown for its supported transcript shape. The result's list-price
cost is not an invoice or subscription charge.

The audited document was accepted after host source-review corrections. Only the
Claude execution counters are complete here: Codex preparation, integration and
review are not fully captured, and review duration is unknown. Task coverage stays
incomplete. This validates one real Claude export shape and read-only task use;
it does not establish whole-task cost, normal-session lifecycle acceptance or
savings. See [the audit](LANGUAGE-SUPPORT.md) and [ledger](DOGFOOD-EXECUTION.md).
