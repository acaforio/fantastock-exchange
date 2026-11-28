import { requireUser } from "@/lib/auth";
import { Logo } from "@/components/Logo";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { I18nProvider } from "@/i18n/provider";

export default async function ChangePasswordPage() {
  const user = await requireUser({ allowTempPassword: true });
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-10">
      <div className="mb-8">
        <Logo size="xl" />
      </div>
      <I18nProvider namespaces={["auth"]}>
        <ChangePasswordForm forced={user.mustChangePassword} />
      </I18nProvider>
    </main>
  );
}
