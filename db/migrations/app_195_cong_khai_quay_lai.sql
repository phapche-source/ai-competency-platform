-- Undo of app_195. DATA LOSS: every public document, draft and published, and its history is deleted.
drop function if exists public.app_site_docs(), public.app_site_doc(uuid), public.app_site_doc_save(jsonb), public.app_site_doc_publish(uuid, text), public.app_site_doc_retire(uuid), public.app_site_doc_restore(uuid, integer),
  public.app_public_docs(text, text), public.app_public_samples(text), public.app_public_spec(text);
drop table if exists aivac_core.site_document_versions, aivac_core.site_documents;
drop function if exists aivac_core.site_version_fixed(), aivac_core.can_site_edit(), aivac_core.can_site_publish();
