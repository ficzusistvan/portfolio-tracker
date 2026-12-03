import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Portfolio Rebalancer",
    short_name: "Rebalancer",
    description:
      "Deposit-only portfolio rebalancing for long-term buy-and-hold investors.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0b0e11",
    theme_color: "#0b0e11",
    lang: "en",
    categories: ["finance"],
    prefer_related_applications: false,
    icons: [
      {
        src: "/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Rebalance",
        short_name: "Rebalance",
        description: "Split a deposit across your target weights",
        url: "/rebalance",
      },
      {
        name: "Dashboard",
        short_name: "Dashboard",
        description: "Allocation, holdings, and value",
        url: "/",
      },
    ],
  };
}
