# Local API v1

Run from the root with `python dev.py run`. Use the same loopback origin as the browser. Inspect /openapi.json for transport schemas. The solver-specific field metadata and limits are at /api/v1/solvers.

```sh
curl -fsS http://127.0.0.1:8765/api/v1/health
curl -fsS -H 'Content-Type: application/json' --data-binary @examples/heat.json http://127.0.0.1:8765/api/v1/runs
```

| Method and path | Outcome |
| --- | --- |
| GET /api/v1/health | Local status and build |
| GET /api/v1/solvers | Trusted catalog, methods, assumptions, fields, units, examples and conditional controls |
| POST /api/v1/validate | Strict case echoed after schema and model checks. Output-dependent checks require solving. |
| POST /api/v1/runs | Completed Run including checks against separate reference cases |

Send a UTF-8 object up to 16 KiB. Every case requires schema_version "1", solver ID, exact solver version "1.0.0", units "SI" and inputs. See [examples](../examples). Numeric strings and extra fields are rejected. For heat convection, set boundary to "Convection", supply h and set right to ambient K. Omit h for fixed temperature. Input enum names are case sensitive. Errors use detail, with 400 for malformed JSON, 403 for foreign origins, 413 for size, 415 for media, 422 for incompatible or invalid cases, 429 for occupied slots and 503 for deadline expiry or server saturation. Host rejection can return plain text.

Run JSON embeds normalized case, units, theory, software versions, numerical backend source SHA-256, method, elapsed solve milliseconds, metrics, SI curves, optional states, diagnostics, warnings and verification errors with absolute tolerances. Fingerprint is SHA-256 over normalized sorted compact case JSON including versions. Timings and environment are excluded. It identifies inputs, without authenticating results. Compare source digest and environment separately. Use the embedded case for replay. CSV is long-form with metadata, inputs and SI samples. It is for analysis, not reimport.

The interface shows running while awaiting a request and reports errors directly. A failed request has no new saved result. Browser cases keep only the latest successful run. No server-side persistence or background jobs. Shape or meaning changes require a version bump and explicit migration with round-trip fixtures before accepting earlier inputs.
