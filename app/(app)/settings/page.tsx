// Company settings: the name and signature that appear on every supplement letter.
import CompanyForm from "@/components/CompanyForm";
import { createClient } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: company } = await supabase.from("companies").select("name, signature").maybeSingle();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Company settings</h1>
      <p className="text-sm text-slate-600">Used in the header and signature of your supplement letters.</p>
      <CompanyForm userId={user!.id} name={company?.name ?? ""} signature={company?.signature ?? ""} />
    </div>
  );
}
