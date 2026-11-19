import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "NatureMist Botanical Rituals",
    short_name: "NatureMist",
    description: "Indian botanicals rooted in Ayurvedic tradition, with clear product and ingredient guides.",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f4e8",
    theme_color: "#173f2a",
  };
}

