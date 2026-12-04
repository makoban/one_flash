"use client";

import type { ReactNode } from "react";
import { trackEventBeacon } from "@/lib/utm";

export function PreviewLink({ className, children }: { className: string; children: ReactNode }) {
  return <a className={className} href="/create" onClick={() => trackEventBeacon("cta_click")}>{children}</a>;
}
