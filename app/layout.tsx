import "../styles/globals.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "Urban Dawn Splash",
  description: "Teal & gold urban sunrise with dew and water splash.",
  icons: { icon: "/favicon.svg" }
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
