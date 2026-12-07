import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { LoginForm } from "./login-form";
import { HelpButton } from "./help-dialog";
import { demoPassword } from "./demo-accounts";

export const metadata = { title: "Masuk · BranchX" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">BranchX</h1>
          <HelpButton />
        </div>
        <p className="mt-1 mb-6 text-sm text-neutral-500">
          Masuk dengan akun yang dibuat oleh BBC.
        </p>
        <LoginForm demoPassword={demoPassword(process.env)} />
      </div>
    </main>
  );
}
