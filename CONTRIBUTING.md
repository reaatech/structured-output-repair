# Contributing to structured-output-repair

Thank you for your interest in contributing to **structured-output-repair**! This document provides guidelines and instructions for contributing to the project.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Workflow](#development-workflow)
- [How to Contribute](#how-to-contribute)
- [Coding Standards](#coding-standards)
- [Testing](#testing)
- [Submitting Changes](#submitting-changes)
- [Issue Templates](#issue-templates)
- [Pull Request Template](#pull-request-template)

## Code of Conduct

Please be respectful and constructive in your interactions. We are committed to providing a welcoming and inclusive experience for everyone.

## Getting Started

### Prerequisites

- Node.js 22.18+ (pinned in `.nvmrc`)
- pnpm 12.29+ (package manager)
- Git

### Setup

1. Fork the repository
2. Clone your fork:
   ```bash
   git clone https://github.com/your-username/structured-output-repair.git
   cd structured-output-repair
   ```
3. Install dependencies:
   ```bash
   pnpm install
   ```
4. Build all packages:
   ```bash
   pnpm build
   ```

### Verify Setup

```bash
# Run tests
pnpm test

# Check types
pnpm typecheck

# Check linting
pnpm lint

# Check formatting
pnpm format
```

## Project Structure

This is a **pnpm workspace monorepo** with Turborepo:

```
packages/
  core/         — Repair engine, all 6 strategies, types, errors
  mcp/          — MCP server tool (depends on core)
```

- **Build:** `tsup` per-package, Turborepo orchestration
- **Format/Lint:** Biome
- **Test:** Vitest (unit tests colocated at `src/*.test.ts`)
- **Release:** Changesets

## Development Workflow

### Branch Naming

- Feature branches: `feature/<description>`
- Bug fixes: `fix/<description>`
- Documentation: `docs/<description>`
- Chores: `chore/<description>`

### Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` New feature
- `fix:` Bug fix
- `docs:` Documentation changes
- `style:` Code style changes (formatting, etc.)
- `refactor:` Code refactoring
- `test:` Test additions or changes
- `chore:` Maintenance tasks

Example:
```
feat: add relax-schema repair strategy

Implements the final repair strategy that creates a more permissive
version of the schema as a last resort attempt.

Closes #42
```

## How to Contribute

### Reporting Bugs

1. Check existing issues first
2. Use the bug report template
3. Include:
   - Clear description
   - Steps to reproduce
   - Expected vs actual behavior
   - Environment details (Node.js version, OS)
   - Minimal reproduction code if possible

### Suggesting Features

1. Check existing issues
2. Use the feature request template
3. Explain the use case and benefits
4. Provide examples if helpful

### Contributing Code

1. **Find an issue** - Check GitHub issues for planned work
2. **Comment on the issue** - Let others know you're working on it
3. **Create a branch** - From main, create your feature branch
4. **Implement changes** - Follow coding standards
5. **Write tests** - Unit tests colocated at `src/*.test.ts`
6. **Update documentation** - Keep docs in sync with code
7. **Submit a PR** - Follow the pull request template

## Coding Standards

### TypeScript

- Strict mode enabled
- No `any` types in public API
- Proper type inference
- Explicit return types for public functions

### Code Style

- Use Biome for formatting and linting
- 2-space indentation
- Single quotes for strings
- Semicolons required
- Trailing commas in multiline objects
- 100 character line width

### Documentation

- JSDoc comments for all public APIs
- Include `@example` tags with runnable code
- Document parameters, return types, and errors
- Keep inline comments focused on "why", not "what"

## Testing

### Running Tests

```bash
# Run all tests
pnpm test

# With coverage
pnpm test:coverage

# Run tests for a specific package
pnpm --filter @reaatech/structured-repair-core test
```

### Test Requirements

- **Unit tests** for all public functions
- **Integration tests** for repair pipeline
- **Edge case tests** for error handling
- Coverage thresholds enforced

### Test Structure

Tests are colocated with source files as `src/*.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { stripFences } from './strip-fences.js';

describe('stripFences', () => {
  it('should remove json code fences', () => {
    const input = '```json\n{ "name": "test" }\n```';
    const expected = '{ "name": "test" }';
    expect(stripFences(input)).toBe(expected);
  });
});
```

## Submitting Changes

### Before Submitting

- [ ] All tests pass (`pnpm test`)
- [ ] No linting errors (`pnpm lint`)
- [ ] Code is formatted (`pnpm format`)
- [ ] TypeScript compiles without errors (`pnpm typecheck`)
- [ ] New features have tests
- [ ] Documentation is updated
- [ ] Commit messages follow conventions

### Pull Request Process

1. **Title** - Clear, concise description
2. **Description** - Explain what and why
3. **Link issues** - Reference related issues
4. **Checklist** - Complete the PR checklist
5. **Review** - Address review feedback

## Releasing

This project uses [Changesets](https://github.com/changesets/changesets) for versioning and publishing.

```bash
# Create a changeset
pnpm changeset

# Version packages (updates CHANGELOGs + package.json versions)
pnpm version-packages

# Publish from GitHub after npm trusted publishers are configured
# Actions → Release → Run workflow
```

After Changesets publishes new package versions to npm, Release mirrors exactly those versions to GitHub Packages. The mirror job has only `contents: read` and `packages: write`; npm publication remains in the OIDC-enabled release job. The mirror uses `pnpm publish` to resolve workspace dependency ranges and authenticates to `npm.pkg.github.com` with an isolated npm configuration containing only the workflow `GITHUB_TOKEN`. It never publishes to npm.

To backfill or recover a partial mirror, run **GitHub Packages** from the Actions tab. Leave `packages` empty to select every current public package under `packages/`; the private workspace root is excluded. Keep `dry_run` enabled to verify releases, test, build, and run packed-package smoke tests without publishing either registry:

```bash
gh workflow run github-packages.yml --repo reaatech/structured-output-repair \
  -f dry_run=true
```

Disable `dry_run` to publish, optionally selecting current or historical releases with a JSON array:

```bash
gh workflow run github-packages.yml --repo reaatech/structured-output-repair \
  -f packages='[{"name":"@reaatech/structured-repair-core","version":"2.0.0"}]' \
  -f dry_run=false
```

Every selected version must exist on npm and have a matching remote `<package>@<version>` tag whose tagged manifest is public and has the requested name and version. The workflow checks out each release commit in a temporary worktree, runs frozen installation, tests, build, and packed ESM/CJS/declaration/CLI smoke checks, then publishes only to GitHub Packages and verifies the registry record. Existing mirror versions are skipped, so rerunning after a partial failure processes only missing versions. Historical versions without matching remote tags cannot be backfilled until those tags exist.

## Resources

- [AGENTS.md](./AGENTS.md) - AI agent development guide
- [Zod Documentation](https://zod.dev/)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)
- [Conventional Commits](https://www.conventionalcommits.org/)

## Questions?

Feel free to open an issue for questions or discussions. We're happy to help!

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](./LICENSE).
