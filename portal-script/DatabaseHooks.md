# Code.gs edits for the database (3 Dec 2026)
Database.gs is its own file in the portal script. Code.gs got six small hooks (live script; this folder's Portal.gs is older):
1. table_(name): `if (name === 'Users' && dbMode_()) return dbUsers_(tableRaw_(name));` — old body is now tableRaw_(name).
2. setUserField_: after the sheet setValue, `dbAfterUserSet_(email, field, value);`
3. userColSet_: after sheetColSet_('Users', …), `dbAfterUserSet_(email, header, value);`
4. appendObj_: Users rows go through appendObjRaw_ (the old body) then `dbAfterUserAdd_(obj);`
5. doPost: after the JSON.parse of the request, `DB_REQ = req.db === 1;` (only login-test/ sends db: 1)
6. log_: `try { dbAudit_(who, action, details); } catch (e4) {}` (only 'marked left' and 'offers set' go to audit_log)
Switch: dbSwitchOn() / dbSwitchOff() in Database.gs (Script property DB_PEOPLE).

## Step 3a hooks (3 Dec 11:30)
7. json_(o): `dbAfterAction_(o);` first (copies the changed lead row after saveLead, bookNow, closerLog, cz2Log/Take/Give/Wa/Reply/Approve; rep tab + pool after getLeads).
8. doPost parse line: `DB_LASTREQ = req;` next to DB_REQ.
9. After `var me = auth_(req.session);`: `DB_ME = me;`
