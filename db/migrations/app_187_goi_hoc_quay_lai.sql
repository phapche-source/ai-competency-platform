-- MẤT DỮ LIỆU: xóa các gói học đã nhập cùng kết quả học trong gói. Bài học gắn gói được giữ, chỉ bỏ liên kết.
do $$ declare f record; begin
  for f in select p.oid::regprocedure s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname = 'public' and (p.proname like 'app\_pkg\_%' or p.proname like 'app\_learn\_package%')) or (n.nspname = 'aivac_core' and p.proname = 'pkg_complete') loop
    execute format('drop function %s', f.s);
  end loop;
end $$;
alter table aivac_core.learning_lessons drop constraint if exists learning_lessons_package_fk;
update aivac_core.learning_lessons set package_id = null where package_id is not null;
drop table if exists aivac_core.learning_statements, aivac_core.learning_package_state, aivac_core.learning_launches, aivac_core.learning_package_files, aivac_core.learning_packages;
