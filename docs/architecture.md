# ADR 001 · Local modular application (accepted for 0.1)
Phase 0 uses a single loopback FastAPI process for the versioned API and built React app. No accounts, telemetry, database server or worker service. A local Python launcher and two lockfiles keep the build portable.
Phase 1 uses a typed Python registration contract alongside the core. JSON Schema drives web inputs. SciPy uses a banded solve. SVG provides precise units, interaction, text alternatives and printable plots without a second numerical engine.
Phase 2 adds trusted registrations and browser IndexedDB case and run snapshots. Storage is per origin and can be cleared, so export important work. Short bounded solves run synchronously per request with admission control. No simulated queue. Hard process isolation must precede longer workloads.
Phase 3 adds reproducibility gates. Phase 4 requires a new ADR for workers, migrations or remote storage.

    browser ─┬─ IndexedDB / JSON / CSV
             └─ /api/v1 → Pydantic → trusted registry → NumPy/SciPy → run envelope
