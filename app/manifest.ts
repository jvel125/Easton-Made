import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Easton Made",
    short_name: "Easton Made",
    description: "Sales, purchases and launch progress for Easton Made. Made on our street, for yours.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F7F5EF",
    theme_color: "#1F5C3F",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Add a sale", short_name: "Sale", url: "/admin?t=sale#add", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Add a purchase", short_name: "Purchase", url: "/admin?t=purchase#add", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
