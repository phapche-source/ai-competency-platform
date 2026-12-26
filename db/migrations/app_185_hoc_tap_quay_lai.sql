-- MẤT DỮ LIỆU: xóa bài học, câu luyện tập, lượt làm bài, ghi danh và hồ sơ công nhận năng lực tạo từ app_185. Hoàn tác app_186, app_187 trước.
drop trigger if exists portfolio_guard on public.learning_portfolio_entries;
do $$ declare f record; begin
  for f in select p.oid::regprocedure s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname ~ '^app_(learn|quiz|portfolio|rpl)' or p.proname in ('app_partner_cohort_enrol','app_partner_cohort_learning')) loop
    execute format('drop function %s', f.s);
  end loop;
  for f in select p.oid::regprocedure s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'aivac_core' and p.proname in ('can_learn_edit','need_learn_edit','need_user','my_email','in_exam_bank','learning_item_guard','module_progress','module_card','lesson_done','attempt_view','jlist','rpl_card','need_rpl','portfolio_guard') loop
    execute format('drop function %s cascade', f.s);
  end loop;
end $$;
drop function if exists aivac_core.text_key(text);
drop table if exists aivac_core.rpl_reviews, aivac_core.rpl_evidence, aivac_core.rpl_applications, aivac_core.learning_lesson_done, aivac_core.learning_enrolments, aivac_core.learning_paths, aivac_core.learning_attempts, aivac_core.learning_items, aivac_core.learning_lessons;
alter table public.learning_portfolio_entries drop column if exists description;
