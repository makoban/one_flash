import { cookies } from "next/headers";
import type { Metadata } from "next";
import ManageContract from "./ManageContract";
import "../transaction.css";

export const metadata: Metadata = { title: "ご契約の管理 | OnePage-Flash", robots: { index: false, follow: false } };

export default async function ManagePage() {
  const access = (await cookies()).has("oneflash-billing-access");
  return <ManageContract access={access} />;
}
