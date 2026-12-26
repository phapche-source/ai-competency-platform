-- Undo of app_141. DATA LOST: source material, defence questions, import batches, leak incidents, bank targets, legal flags, stage limits. Files stay in the bank-media bucket.
drop trigger if exists app_item_guard on public.items;
do $$
declare f text;
begin
  foreach f in array array['app_item_search(jsonb)','app_item_try(text,jsonb,jsonb,jsonb)','app_item_compose(jsonb)','app_item_open(text)','app_item_bulk(uuid[],jsonb,text)','app_item_flag(uuid,text,text)','app_item_flag_clear(uuid,text)',
    'app_anchor_set(uuid[],boolean,text,text)','app_item_texts(int)','app_dup_save(jsonb)','app_dup_list(text,int)','app_dup_decide(uuid,text,text)','app_stimulus_list()','app_stimulus_save(jsonb)','app_stimulus_step(uuid,text)',
    'app_viva_list(text,text,text)','app_viva_save(jsonb)','app_viva_step(uuid,text,text)','app_viva_pick(text,int,int)','app_import_submit(text,text,text,jsonb)','app_import_list()','app_import_decide(uuid,text,text)','app_items_current(text[])',
    'app_export_request(jsonb,text,boolean,text)','app_export_list()','app_export_decide(uuid,boolean,text)','app_export_fetch(uuid)','app_leak_report(jsonb)','app_leak_list()','app_leak_effect(uuid)','app_leak_step(uuid,text,text,text)',
    'app_bank_stats(text)','app_bank_target_save(text,jsonb)','app_bank_queue(text)','app_stage_days_save(text,int)'] loop
    execute format('drop function if exists public.%s', f);
  end loop;
end $$;
drop function if exists public._app_item_guard(), public._app_item_insert(jsonb, text, uuid), public._app_item_change(uuid, jsonb, uuid), public._app_item_problems(text, jsonb, jsonb, jsonb), public._app_answer_right(text, jsonb, jsonb, jsonb),
  public._app_item_seen(text[], uuid, public.items), public._app_bank_roles(), public._app_text(jsonb);
drop policy if exists bank_media_read on storage.objects;
drop policy if exists bank_media_add on storage.objects;
drop table if exists public.app_leak_items, public.app_leak_incidents, public.app_import_batches, public.app_viva_questions, public.app_stimuli, public.app_bank_targets, public.app_item_legal_flags, public.app_stage_days;
alter table public.interop_item_exports drop column if exists with_keys, drop column if exists expires_at, drop column if exists downloads, drop column if exists max_downloads, drop column if exists watermark;
drop index if exists public.app_items_code_upper;
drop index if exists public.app_item_history_step;
