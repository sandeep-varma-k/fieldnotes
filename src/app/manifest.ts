import type { MetadataRoute } from "next";

// Lets the owner install the web app to the iPhone home screen (Share, then Add to Home Screen).
export default function manifest(): MetadataRoute.Manifest {
  return { name: "Fieldnotes", short_name: "Fieldnotes", start_url: "/", display: "standalone", background_color: "#ffffff", theme_color: "#111111" };
}
