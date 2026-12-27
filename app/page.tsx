import { cookies } from "next/headers";
import { Login } from "../components/login.tsx";
import { Simulator } from "../components/simulator.tsx";
import { SESSION_COOKIE, appPassword, isSession } from "../lib/auth.ts";
import { HAIRCUTS } from "../lib/haircuts.ts";

export default async function Page() {
  const session = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isSession(session)) return <Login configured={appPassword() !== null} />;
  return <Simulator haircuts={HAIRCUTS.map(({ id, name, detail }) => ({ id, name, detail }))} />;
}
