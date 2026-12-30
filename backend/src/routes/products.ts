import { Router } from "express";
import { prisma } from "../lib/prisma.js";

const router = Router();

// GET /api/products - public list of active products
router.get("/", async (_req, res) => {
  try {
    const products = await prisma.product.findMany({
      where: { status: "ACTIVE" },
      select: {
        id: true,
        name: true,
        description: true,
        details: true,
        price: true,
        image: true,
        stock: true,
        sequence: true,
        category: { select: { id: true, name: true, slug: true } },
        packages: { select: { id: true, name: true, price: true } },
      },
      orderBy: { sequence: "asc" },
    });
    res.json(products);
  } catch (error) {
    console.error("Error fetching products:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

export default router;
