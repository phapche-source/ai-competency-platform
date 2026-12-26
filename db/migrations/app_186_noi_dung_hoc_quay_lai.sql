-- Chỉ gỡ nội dung mẫu còn ở trạng thái nháp, chưa ai sửa (version = 1) và chưa ai dùng. Nội dung đã sửa hoặc đã phát hành được giữ.
delete from aivac_core.learning_paths p where p.code ~ '^LT-F[1-6]$' and p.version = 1 and p.status = 'DRAFT' and not exists (select 1 from aivac_core.learning_enrolments n where n.path_id = p.id);
delete from aivac_core.learning_items i where i.code ~ '^(DG|PR|SM)-D[1-8]-' and i.version = 1 and i.status = 'DRAFT' and not exists (select 1 from aivac_core.learning_attempts a where i.id = any (a.item_ids));
delete from aivac_core.learning_lessons l where l.code like 'LS-%' and l.version = 1 and l.status = 'DRAFT' and not exists (select 1 from aivac_core.learning_lesson_done d where d.lesson_id = l.id);
