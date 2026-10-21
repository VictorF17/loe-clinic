import type { Metadata } from "next";

import { AuthCard } from "../entrar/auth-card";
import { FirstAccessForm } from "./first-access-form";

export const metadata: Metadata = { title: "Primeiro acesso | Briefing Loê Clinic", robots: { index: false, follow: false } };

export default function FirstAccessPage() {
  return (
    <AuthCard eyebrow="Primeiro acesso" title="Vamos criar a sua senha." description="Já tem o link de acesso? Abra ele para definir a senha. Se ainda não tem, peça o seu aqui com o e-mail autorizado.">
      <FirstAccessForm />
    </AuthCard>
  );
}
