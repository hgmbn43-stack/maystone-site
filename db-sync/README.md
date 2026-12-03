# db-sync: database copy for the view tracker, sheet script and Nuvora dialler (step 3b, 3 Dec 2026)
DbSync.gs goes into each script as its own file. Hooks per script:
- View tracker (Code.gs doGet): `recordView_(id); dbxTrack_(id);` and `recordLike_(like); dbxTrack_(like);` with
  `function dbxTrack_(id) { var h = findLead_(id); if (h) dbxSyncRow_(h.sheet, h.row); }` (in DbSync.gs of that script only).
Each script needs Script properties SUPABASE_URL + SUPABASE_KEY (Harvey pastes the key) and, for the tracker, one new
permission (connect to an external service): Harvey runs `authorise` in the editor and approves BEFORE the new version is deployed.
