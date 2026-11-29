import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Michele",
    short_name: "Michele",
    description: "fuel, move, live",
    start_url: "/",
    display: "standalone",
    background_color: "#F3F4F6",
    theme_color: "#F3F4F6",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
