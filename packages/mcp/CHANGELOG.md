# @reaatech/structured-repair-mcp

## 2.0.0

### Major Changes

- [#95](https://github.com/reaatech/structured-output-repair/pull/95) [`5157181`](https://github.com/reaatech/structured-output-repair/commit/515718191563e83f4350b0ed8ce8d2b8c4ecf0bc) Thanks [@reaatech](https://github.com/reaatech)! - Require Zod `^4.6.6` and remove the vulnerable Zod 3 test installation. Upgrade the MCP SDK and build toolchain, and tighten schema and repair-result types for Zod 4. Consumers must upgrade their Zod dependency to a patched Zod 4 release.

### Patch Changes

- [#95](https://github.com/reaatech/structured-output-repair/pull/95) [`5157181`](https://github.com/reaatech/structured-output-repair/commit/515718191563e83f4350b0ed8ce8d2b8c4ecf0bc) Thanks [@reaatech](https://github.com/reaatech)! - Preserve URLs, escaped strings, and comment-like text while removing real JSON comments, and replace the unquoted-key heuristic's ambiguous regex with a linear scan. Make MCP package imports side-effect-free, export `createStructuredRepairServer`, `jsonSchemaToZod`, and `startServer` with declarations, and move stdio startup to the dedicated `structured-repair` CLI.
  
  Closes [#46](https://github.com/reaatech/structured-output-repair/issues/46).
- Updated dependencies [[`5157181`](https://github.com/reaatech/structured-output-repair/commit/515718191563e83f4350b0ed8ce8d2b8c4ecf0bc), [`5157181`](https://github.com/reaatech/structured-output-repair/commit/515718191563e83f4350b0ed8ce8d2b8c4ecf0bc)]:
  - @reaatech/structured-repair-core@2.0.0
