import type { Metadata } from "next";
import "./globals.css";
import { StoreProvider } from "./StoreProvider";
import ThemeProvider from "./ThemeProvider";

export const metadata: Metadata = {
  title: "DocuSign — Sign documents",
  description: "Electronic signature workflow",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <StoreProvider>
          <ThemeProvider>{children}</ThemeProvider>
        </StoreProvider>
      </body>
    </html>
  );
}
