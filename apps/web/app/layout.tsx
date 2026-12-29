import type { ReactNode } from "react";
import { WorkspaceProviders } from "../providers/workspace";
import "./style.css";
export const metadata = {
  title: "Credence | Credential infrastructure",
  description: "On-chain credential lifecycle and verification",
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <WorkspaceProviders>{children}</WorkspaceProviders>
      </body>
    </html>
  );
}
