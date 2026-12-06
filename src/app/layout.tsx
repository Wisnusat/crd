import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BranchX",
  description: "Pencatatan referral dan reward KCP",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
