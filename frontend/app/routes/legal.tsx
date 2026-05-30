import type { MetaFunction } from "react-router";
import { useParams } from "react-router";
import { LegalCenter } from "../../src/features/legal/LegalCenter";
import { resolveLegalDocument } from "../../src/features/legal/legalContent";

export const meta: MetaFunction = ({ params }) => {
  const slug = params.slug;
  const doc = resolveLegalDocument(slug ? `/legal/${slug}` : '/legal');
  const title = doc?.title ? `${doc.title} — V FLOW AI Legal Center` : "Legal Agreements & Policies — V FLOW AI";
  const url = slug ? `https://v-flow-ai.com/legal/${slug}` : "https://v-flow-ai.com/legal";
  return [
    { title },
    { name: "description", content: "Terms of service, privacy policy, cookie policy, refund policy, and all legal guidelines of the V FLOW AI platform." },
    { property: "og:title", content: title },
    { property: "og:url", content: url },
    { property: "og:type", content: "website" },
  ];
};

export default function LegalRoute() {
  const { slug } = useParams();
  const activeDocument = resolveLegalDocument(slug ? `/legal/${slug}` : '/legal');
  return (
    <>
      <link rel="canonical" href={slug ? `https://v-flow-ai.com/legal/${slug}` : "https://v-flow-ai.com/legal"} />
      <LegalCenter activeDocument={activeDocument} />
    </>
  );
}
