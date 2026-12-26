# Changelog

`@forgesworn/context` and `@forgesworn/context-tools` share one version. Notes
for earlier versions are on the
[releases page](https://github.com/forgesworn/context/releases).

## 0.39.0

The first npm release since 0.3.3. The versions in between were released on
GitHub only. Every export and command in 0.3.3 is still present.

### Removed

- `workspace dashboard` and the task console behind it, including `--control-dir`,
  `--girnel-links` and the options that launched Codex, Claude, Kimi and Ollama
  tasks. Existing console data on disk is not read, changed or deleted. Agent
  coordination, `workspace activity`, handovers and the offline `workflow`
  commands stay. The code and guides remain at the
  [v0.38.1 tag](https://github.com/forgesworn/context/tree/v0.38.1/docs).

### Added

- `encrypted-context usage sessions` totals the Claude Code and Codex logs in
  folders you name, and shows where the input went. See
  [the guide](https://github.com/forgesworn/context/blob/main/docs/DAILY-USAGE.md#see-where-session-input-goes).

### Changed

- `impact` names every selected repository it could not read, each with a fixed
  reason, instead of stopping with one generic message.
