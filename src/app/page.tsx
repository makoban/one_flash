import StructuredData from "@/components/StructuredData";
import { homeMetadata, homeStructuredData } from "@/lib/seo";
import LandingPage from "./LandingPage";

export const metadata = homeMetadata;

export default function HomePage() {
  return (
    <>
      <StructuredData data={homeStructuredData} />
      <LandingPage />
    </>
  );
}
