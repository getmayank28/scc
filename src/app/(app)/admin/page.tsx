import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { isAdmin } from "@/lib/constants/admin"
import { getServerSession } from "next-auth";
import AdminDashboard from "./Dashboard";
import { redirect } from "next/navigation";
import { Suspense } from "react";

export default async function Page() {
  const session = await getServerSession(authOptions);
  const admin = isAdmin(session?.user?.phoneNumber)

  if (!admin) {
    redirect("/")
  }
  // AdminDashboard reads ?tab= with useSearchParams, which needs a Suspense boundary.
  return (
    <Suspense>
      <AdminDashboard />
    </Suspense>
  );
}
