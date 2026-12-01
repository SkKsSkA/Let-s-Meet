import { getLocale, serverMessages } from "@/lib/i18n/server";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  const t = serverMessages();
  return {
    name: "Let's meet!",
    short_name: "Let's meet!",
    description: t("appDescription"),
    start_url: "/",
    display: "standalone",
    background_color: "#2A1A78",
    theme_color: "#2A1A78",
    lang: getLocale(),
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
