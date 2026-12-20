import UploadForm from "@/components/UploadForm";

export default function NewClaimPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">New claim</h1>
      <p className="text-sm text-slate-600">
        Upload the insurance carrier&apos;s estimate and your own estimate. A measurement report and photos make the result better.
      </p>
      <UploadForm />
    </div>
  );
}
