// Company settings: the name and signature that appear on every supplement letter.
import CompanyForm from "@/components/CompanyForm";
import { BUCKET } from "@/lib/constants";
import { createClient } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: company } = await supabase.from("companies").select("name, signature, logo_path").maybeSingle();
  const logoUrl = company?.logo_path
    ? (await supabase.storage.from(BUCKET).createSignedUrl(company.logo_path, 3600)).data?.signedUrl ?? null
    : null;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Company settings</h1>
      <p className="text-sm text-slate-600">Used in the header and signature of your supplement letters.</p>
      <CompanyForm userId={user!.id} name={company?.name ?? ""} signature={company?.signature ?? ""} logoPath={company?.logo_path ?? null} logoUrl={logoUrl} />
    </div>
  );
}
