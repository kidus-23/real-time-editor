import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { DocumentsPage } from "@/components/HomePage";

export default async function DocPage() {
  const { userId } = await auth();
  if (!userId) redirect("/");
  return <DocumentsPage />;
}
