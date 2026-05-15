/**
 * EDIT-028 — Followup Tasks controller
 *
 * GET /api/followup-tasks
 * Query params:
 *   - managerId?     — only this manager's tasks (sotuvchi rejimi uchun)
 *   - pipelineName?  — voronka filter
 *   - status?        — "all" | "overdue" | "today" | "upcoming"
 *   - sortBy?        — "dueDate" | "daysOverdue" | "leadHeatScore"
 *   - limit?
 */

import { Request, Response } from "express";
import { success, error } from "../utils/response";
import { getFollowupTasks } from "../services/followup-tracker";

export const list = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = req.companyId;
    if (!companyId) {
      error(res, "Kompaniya aniqlanmadi", 401);
      return;
    }

    const managerIdParam = req.query.managerId as string | undefined;
    const managerFilter =
      managerIdParam && managerIdParam !== "all" ? managerIdParam : undefined;

    // Sotuvchi (manager role) faqat o'z tasklarini ko'radi
    const effectiveManagerId =
      req.userRole === "manager" ? req.managerId : managerFilter;

    const result = await getFollowupTasks({
      companyId,
      managerId: effectiveManagerId,
      pipelineName: req.query.pipelineName as string | undefined,
      status: (req.query.status as "all" | "overdue" | "today" | "upcoming") || "all",
      sortBy:
        (req.query.sortBy as "dueDate" | "daysOverdue" | "leadHeatScore") ||
        "dueDate",
      limit: req.query.limit ? parseInt(req.query.limit as string) : undefined,
    });

    success(res, result);
  } catch (err) {
    console.error("Followup list error:", err);
    error(res, "Followup tasklarni olishda xatolik");
  }
};
