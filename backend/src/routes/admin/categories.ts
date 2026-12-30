import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { authenticate, requireAdmin } from "../../middleware/auth.js";

const router = Router();
router.use(authenticate, requireAdmin);

// GET /api/admin/categories
router.get("/", async (_req, res) => {
  try {
    const categories = await prisma.category.findMany({ orderBy: { name: "asc" } });
    res.json({ categories });
  } catch (error) {
    console.error("Error fetching categories:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// POST /api/admin/categories
router.post("/", async (req, res) => {
  try {
    const { name, slug, description, image } = req.body;

    if (!name || !slug) {
      return res.status(400).json({ error: "Name and slug are required" });
    }

    const existingCategory = await prisma.category.findFirst({
      where: { OR: [{ name }, { slug }] },
    });

    if (existingCategory) {
      return res.status(400).json({ error: "Category with this name or slug already exists" });
    }

    const category = await prisma.category.create({ data: { name, slug, description, image } });
    res.json(category);
  } catch (error) {
    console.error("Error creating category:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

export default router;
