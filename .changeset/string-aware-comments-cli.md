---
'@reaatech/structured-repair-core': patch
'@reaatech/structured-repair-mcp': patch
---

Preserve URLs, escaped strings, and comment-like text while removing real JSON comments, and replace the unquoted-key heuristic's ambiguous regex with a linear scan. Make MCP package imports side-effect-free, export `createStructuredRepairServer`, `jsonSchemaToZod`, and `startServer` with declarations, and move stdio startup to the dedicated `structured-repair` CLI.

Closes #46.
