/** User input shared by the create, preview, publish and revision flows. */
export interface SiteFormData {
  siteName: string;
  catchphrase: string;
  description: string;
  contactInfo: string;
  colorTheme: "clean-light" | "royal-navy" | "bloom-pink" | "soft-blossom" | "sunset-cafe" | "dark-dining" | "trust-blue" | "modern-minimal" | "pop-school" | "blueprint" | "free-wave" | "executive";
  email: string;
  subdomain: string;
}
