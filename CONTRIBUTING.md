# Contributing

Run the README setup and verification commands first. For optional local hooks use `uv run --frozen pre-commit install`. Keep changes small and credit sources. Never submit private data, secrets or proprietary examples. Contributions should be available under Apache-2.0 with all third-party licenses respected.

- **good first issue** means a scoped docs, terminology, accessible label or unit-test improvement with an expected outcome.
- **verification** means an independent derivation, regression or reference dataset with domain, units, license and tolerance.
- **solver proposal** requires governing equations, a resource budget, explicit unsupported regimes and a verification plan. Start with [the SDK exercise](docs/sdk.md).
- **accessibility** covers keyboard operation, readable labels and equivalent tables.

Describe the behavior, tests, operating system and limitations in your PR. Add a reproducible example and negative cases. Run `python dev.py verify` and repeat measurements when changing numerical methods. Format with `uv run --frozen ruff format .` and `npm --prefix web exec -- prettier --write web/src` from the root. Include locks after controlled updates. Review advisories regularly and before release. Update a dependency group at a time, inspect diffs, rebuild, refresh third-party notices and rerun checks. Follow [security reporting](SECURITY.md) for confidential issues.
