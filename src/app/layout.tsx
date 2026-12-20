import type { Metadata } from "next";
import { ContextMenuGuard } from "./ContextMenuGuard";
import "../index.css";

export const metadata: Metadata = {
  title: "Qlarissa",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body><ContextMenuGuard />{children}</body>
    </html>
  );
}
