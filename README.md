# Inventory Reconciliation Simulator

An **offline, synthetic-data-only** recreation of K-Tech's legacy bilingual inventory reconciliation (存貨盤點) workflow for safe UI and automation development.

**Not affiliated with K-Tech Systems Corp.** No K-Tech executable, database, company information, or captured real inventory is included.

## Run

Install Python 3.10+ and run:

```powershell
python app.py
```

No third-party dependencies or server are required. On Windows, double-click `run.bat`.

## Features

- Search inventory records by code or Chinese/English name.
- Review system quantity, invoice quantity, remaining inventory, and weights separately.
- Enter a physical count and physical weight with input validation.
- Mark entries verified; only verified entries can be staged.
- Visualize discrepancies without guessing missing values.
- Preview *simulated* posting adjustments without writing to any real database.
- Export staged sample adjustments as CSV for testing.
- Local synthetic-only state. Changes are not persisted.

## Safety boundaries

This application does **not** connect to K-Tech, DBISAM, the company network, a live database, or any external endpoint. It does not drive a real K-Tech window or perform real accounting operations. The "Preview adjustments" button only displays differences within the simulator and never posts them. Never import real inventory data into a public repository.

## Tests

```powershell
python -m unittest discover -s tests -v
```

## Project roadmap

- v0.1 (this version): Synthetic reconciliation UI, search, verification, simulated adjustments and unit tests.
- v0.2: Administrator-approved inventory catalog import (local/offline).
- v0.3: Chinese printed/handwritten count ingestion with manual validation.
- v0.4: Product-code matching, alias resolution and review dashboard.
- v0.5: Simulated UI automation, end-to-end tests and audit trail.
- v0.6: Separately approved read-only diagnostic testing on real K-Tech.
- v1.0: Controlled assisted entry, with manual final posting and readback validation.

## Important

Field labels and behavior are approximated from screenshots and a demonstration. Exact K-Tech accounting semantics and keyboard controls are not verified. Validate with the authorized business administrator before any production integration.
