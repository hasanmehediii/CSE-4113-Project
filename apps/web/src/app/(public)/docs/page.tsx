import type { Metadata } from "next";
import ProjectDocs from "./ProjectDocs";

export const metadata: Metadata = {
  title: "Project documentation",
  description: "How DubsiBhai works, its architecture and roadmap, and the AI_TookMyJob team.",
};

export default function DocsPage() {
  return <ProjectDocs />;
}
