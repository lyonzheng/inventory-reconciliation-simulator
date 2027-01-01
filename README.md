# Inventory Reconciliation Simulator v0.4

Static offline simulator. Open index.html or deploy main/root with GitHub Pages. Reconciliation-only layout based on sampled demo frames at 4:30–9:00: compact grid, search, count and weight cells, OK flags, lower totals, navigation and simulated posting dialog. 50 invented products; browser-local count persistence. F3/F5 and Enter navigation are simulator approximations, not verified native K-Tech shortcuts. Posting never changes balances. No real company data, server access, or external dependencies. Do not commit company data to this public repository. Browser testing remains pending.

## v0.21

Choose English or Traditional Chinese in the title bar; preference is saved locally. The search box filters by product-code prefix only, with a blank query showing all products (subject to category/OK filters). All six fields in the selected product's balance summary are editable. Remaining = system − issued; editing remaining adjusts system while preserving issued. Changes are saved locally and invalidate OK verification. Reset demo restores original synthetic balances and clears physical counts. No server connection.
 
## v0.22

The 50 synthetic products (codes 10000–10049) are defined explicitly in `data.js`, loaded before `app.js`. Edit the data file to change default product records. `sys`/`inv` are system/issued quantities; `sw`/`iw` are system/issued weights. Remaining balances are calculated. No API or fetch is needed, so opening index.html locally still works. Browser-local edits override defaults for matching codes; Reset demo restores defaults for the current catalog. Saved edits for removed product codes are retained locally but not displayed. Only synthetic records belong in the public repository.

## v0.3 — Classic desktop workspace

The existing reconciliation window opens by default, with the same classic styling and 50 synthetic products. Desktop menus, overlapping draggable windows, maximize/minimize/close, taskbar, and window arrangement are available. Current Inventory, Product Lookup and Variance Report are read-only views of the existing shared in-memory inventory, with code search and double-click/Enter to open the product in reconciliation. Changes and language are synchronized. Reset and language remain available even when the count window is closed. Other menu entries are explicitly disabled until implemented. No actual posting, transactions or history are implemented in this phase. The current data model and browser-local storage remain unchanged; all views use the same records.

## v0.4 — Shared data and product master

`data.js` has 50 synthetic products including packaging, unit weight, demo USD cost, and nine demo price levels. `model.js` owns the shared state and a versioned atomic localStorage snapshot (`inventory-simulator-v04`); prior v0.22/v0.3 inventory edits migrate by code. Language preference is retained. Products > Product Details and Pricing allow editing the master records (double-click or Edit). Inventory > Inventory History lists timestamped before/after changes to inventory and product fields (up to 2,000 edits retained). This is a local demo activity log, not an accounting ledger. Reset Simulation restores the synthetic catalog and clears the active history. The new model supports validated receipt/invoice draft creation and cancellation internally for later stages (no stock effects); receiving/invoicing/posting remain unimplemented. All inventory quantities and prices are synthetic; no connection to K-Tech. Existing classic styling remains.
