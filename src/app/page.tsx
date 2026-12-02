import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";

export const instant = false;

export default async function HomePage() {
  const user = await getCurrentUser();
  redirect(user ? "/documents" : "/login");
}
