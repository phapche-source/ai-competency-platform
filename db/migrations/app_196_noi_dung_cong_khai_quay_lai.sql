-- Undo of app_196: removes the seeded texts nobody has edited or published. Edited or published ones stay.
delete from aivac_core.site_documents d where d.updated_by is null and d.live_version is null and d.state = 'DRAFT';
