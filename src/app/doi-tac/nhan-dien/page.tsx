import { ActionForm } from "@/app/quan-tri/action-form";
import { Field } from "@/components/fields";
import { getT } from "@/i18n/server";
import { saveBrandingAction } from "@/lib/partner/actions";
import { requirePartner } from "@/lib/partner/me";
import { rpc } from "@/lib/rpc";

export type Branding = { display_name?: string | null; primary_color?: string | null; footer_text?: string | null; logo_mime?: string | null; logo_base64?: string | null };

export default async function Page() {
  const [me, { t }, { data }] = await Promise.all([requirePartner(), getT(), rpc<Branding>("app_partner_branding")]);
  const color = data?.primary_color ?? "#1d4ed8", name = data?.display_name ?? me.org.name;
  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-bold">{t("pt.brTitle")}</h1><p className="mt-1 text-sm text-slate-600">{t("pt.brLead")}</p></div>
      <section className="card flex items-center gap-4 border-l-8" style={{ borderLeftColor: color }}>
        {data?.logo_base64 && <img alt={name} className="h-16 max-w-40 object-contain" src={`data:${data.logo_mime};base64,${data.logo_base64}`} />}
        <div><p className="text-lg font-bold" style={{ color }}>{name}</p><p className="text-sm text-slate-500">{data?.footer_text}</p></div>
      </section>
      {me.isAdmin ? (
        <section className="card">
          <ActionForm action={saveBrandingAction} submit={t("pt.save")} className="grid gap-4 sm:grid-cols-2">
            <Field name="display_name" maxLength={150} label={t("pt.brName")} defaultValue={name} />
            <label className="block text-sm"><span className="font-medium text-slate-700">{t("pt.brColor")}</span><input type="color" name="primary_color" defaultValue={color} className="mt-1 block h-10 w-20 cursor-pointer rounded border border-slate-300" /></label>
            <Field className="sm:col-span-2" name="footer_text" label={t("pt.brFooter")} defaultValue={data?.footer_text ?? ""} />
            <Field name="logo" type="file" accept="image/png,image/jpeg" label={t("pt.brLogo")} />
            {data?.logo_base64 && <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="remove_logo" />{t("pt.brRemove")}</label>}
          </ActionForm>
        </section>
      ) : <p className="text-sm text-slate-500">{t("pt.e.PARTNER_ADMIN_REQUIRED")}</p>}
    </div>
  );
}
