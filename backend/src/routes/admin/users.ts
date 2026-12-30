import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { authenticate, requireAdmin } from "../../middleware/auth.js";

const router = Router();
router.use(authenticate, requireAdmin);

// GET /api/admin/users
router.get("/", async (_req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        orders: { select: { id: true, totalAmount: true, status: true, createdAt: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    const result = users.map((u) => {
      const orders = u.orders || [];
      const totalSpent = orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        createdAt: u.createdAt,
        ordersCount: orders.length,
        totalSpent,
        lastOrder: orders[0] || null,
        deliveredCount: orders.filter((o) => o.status === "DELIVERED").length,
        pendingCount: orders.filter((o) => o.status === "PENDING").length,
      };
    });

    res.json(result);
  } catch (error) {
    console.error("Error fetching users for admin:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

export default router;
