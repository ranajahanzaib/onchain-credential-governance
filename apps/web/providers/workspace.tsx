"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { useState, type ReactNode } from "react";
import { WagmiProvider, createConfig, http, injected } from "wagmi";
import { baseSepolia, foundry, optimismSepolia } from "wagmi/chains";
const config = createConfig({
  chains: [foundry, baseSepolia, optimismSepolia],
  connectors: [injected()],
  transports: {
    [foundry.id]: http(),
    [baseSepolia.id]: http(),
    [optimismSepolia.id]: http(),
  },
  ssr: true,
});
export function WorkspaceProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 2, staleTime: 15000 } },
      }),
  );
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <MotionConfig reducedMotion="user">{children}</MotionConfig>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
