import { SceneLayout } from "~/components/auth/scene-layout";

export default function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <SceneLayout>{children}</SceneLayout>;
}
