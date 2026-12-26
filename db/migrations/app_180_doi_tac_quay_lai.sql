-- Undo app_180. Loses data entered after go-live: applications, contracts, quotas, vouchers, classes, branding, venue checks.
-- Bookings, payments, organisations and venues themselves stay.
drop trigger if exists partner_booking_guard on aivac_core.exam_bookings;
drop trigger if exists partner_batch_guard on aivac_core.exam_booking_batches;
drop trigger if exists partner_payment_guard on aivac_core.payment_obligations;
drop function if exists aivac_core.partner_payment_guard();
do $$ declare f record; begin
  for f in select p.oid::regprocedure s from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and (p.proname in ('app_vouchers','app_voucher_save','app_voucher_set_status','app_voucher_apply','app_centers_admin','app_candidate_compliance') or p.proname like 'app\_partner\_%' or p.proname like 'app\_center\_%'))
       or (n.nspname = 'aivac_core' and p.proname in ('is_partner_ops','need_partner_ops','my_org','jtext','partner_contract_covers','partner_seats_used','partner_booking_guard','partner_batch_guard','quota_rows','contract_rows',
         'org_card','member_rows','partner_member_put','need_center','center_card','voucher_used','compliance_rows'))
  loop execute format('drop function if exists %s cascade', f.s); end loop;
end $$;
alter table aivac_core.exam_centers drop column if exists owner_org_id;
alter table aivac_core.exam_rooms drop column if exists equipment;
drop table if exists aivac_core.center_signoffs, aivac_core.center_readiness_checks, aivac_core.center_readiness_items, aivac_core.center_proctors, aivac_core.partner_branding,
  aivac_core.partner_cohort_members, aivac_core.partner_cohorts, aivac_core.partner_invites, aivac_core.voucher_redemptions, aivac_core.exam_vouchers, aivac_core.partner_quotas,
  aivac_core.partner_contracts, aivac_core.partner_campuses, aivac_core.partner_applications;
