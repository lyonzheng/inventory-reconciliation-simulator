# Inventory Reconciliation Simulator v0.22

Static offline simulator. Open index.html or deploy main/root with GitHub Pages. Reconciliation-only layout based on sampled demo frames at 4:30–9:00: compact grid, search, count and weight cells, OK flags, lower totals, navigation and simulated posting dialog. 50 invented products; browser-local count persistence. F3/F5 and Enter navigation are simulator approximations, not verified native K-Tech shortcuts. Posting never changes balances. No real company data, server access, or external dependencies. Do not commit company data to this public repository. Browser testing remains pending.

## v0.21

Choose English or Traditional Chinese in the title bar; preference is saved locally. The search box filters by product-code prefix only, with a blank query showing all products (subject to category/OK filters). All six fields in the selected product's balance summary are editable. Remaining = system − issued; editing remaining adjusts system while preserving issued. Changes are saved locally and invalidate OK verification. Reset demo restores original synthetic balances and clears physical counts. No server connection.
 
## v0.22

The 50 synthetic products (codes 10000–10049) are defined explicitly in `data.js`, loaded before `app.js`. Edit the data file to change default product records. `sys`/`inv` are system/issued quantities; `sw`/`iw` are system/issued weights. Remaining balances are calculated. No API or fetch is needed, so opening index.html locally still works. Browser-local edits override defaults for matching codes; Reset demo restores defaults for the current catalog. Saved edits for removed product codes are retained locally but not displayed. Only synthetic records belong in the public repository.
