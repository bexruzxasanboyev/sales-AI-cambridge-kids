import { prisma } from "../utils/prisma";

// Kompaniya hujjatlaridan + courseInfo dan kontekst yig'adi.
// pipelineName bo'yicha voronka-specific ma'lumotni birinchi qo'yadi.
export async function getRAGContext(
  companyId: string,
  pipelineName?: string | null
): Promise<string> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      courseInfo: true,
      documents: {
        select: { content: true, filename: true },
        orderBy: { createdAt: "desc" },
        take: 5,
      },
    },
  });

  if (!company) return "";

  const parts: string[] = [];

  // 1. Global courseInfo
  if (company.courseInfo?.trim()) {
    parts.push(`=== Kompaniya kurs ma'lumoti ===\n${company.courseInfo.trim()}`);
  }

  // 2. Hujjatlar (har biri max 1500 belgi)
  if (company.documents?.length) {
    for (const doc of company.documents) {
      if (doc.content?.trim()) {
        parts.push(
          `=== Hujjat: ${doc.filename} ===\n${doc.content.trim().slice(0, 1500)}`
        );
      }
    }
  }

  // Max 4000 belgi
  return parts.join("\n\n").slice(0, 4000);
}
