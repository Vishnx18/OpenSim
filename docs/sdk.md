# Adding a trusted solver

Start with [the runnable linear spring](../tests/test_plugin.py). Run `uv run --frozen pytest tests/test_plugin.py -q` from the root. Its temporary registration exercises the API including a second 250 N/m, 0.02 m case yielding 5 N.

1. Add a module under opensim_core. Define a Strict model using number (inclusive bounds, SI unit, illustrative example) or choice plus Literal. Every displayed numeric field needs bounds. Require all active keys. Cross-field constraints belong in a model validator. See the rod for a conditional field.
2. Implement solve(model, context). Check the cooperative deadline in bounded loops. Return finite Metric values, diagnostics and at least one Curve with matching nonempty arrays. Supply units and signs. The standard UI offers a method card, metrics, charts and export for new registrations.
3. Implement verify() with independent references and absolute error thresholds. Construct Solver with a unique ID, exact version, discipline, display metadata, theory and functions. SDK v1 supplies metadata(), input_schema(), validate(case) and export(result). Model-dependent warnings travel with Result.
4. After review, import that module explicitly in opensim_core/api.py and include its instance in registry. No executable discovery or upload is supported. Add examples/ID.json, update the catalog assertion, add independent domain and invalid-input tests, document references and exercise a browser run. Keep numerical calculations on the server.
5. Run `python dev.py verify`. A new constitutive law or different unit semantics requires compatibility review. Treat all installed Python as privileged code. Never accept a module path from a case.
