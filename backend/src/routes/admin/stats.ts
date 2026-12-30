import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { authenticate, requireAdmin } from "../../middleware/auth.js";

const router = Router();
router.use(authenticate, requireAdmin);

// GET /api/admin/stats
router.get("/", async (_req, res) => {
  try {
    const [totalOrders, totalProducts, totalUsers, recentOrders, activeProducts, inactiveProducts, archivedProducts] =
      await Promise.all([
        prisma.order.count(),
        prisma.product.count(),
        prisma.user.count(),
        prisma.order.count({ where: { createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } } }),
        prisma.product.count({ where: { status: "ACTIVE" } }),
        prisma.product.count({ where: { status: "INACTIVE" } }),
        prisma.product.count({ where: { status: "ARCHIVED" } }),
      ]);

    res.json({ totalOrders, totalProducts, totalUsers, recentOrders, activeProducts, inactiveProducts, archivedProducts });
  } catch (error) {
    console.error("Error fetching admin stats:", error);
    res.status(500).json({ message: "Error fetching statistics" });
  }
});

// GET /api/admin/stats/monthly-orders
router.get("/monthly-orders", async (_req, res) => {
  try {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const orders = await prisma.order.findMany({
      where: { createdAt: { gte: sixMonthsAgo } },
      select: { createdAt: true, totalAmount: true },
    });

    const monthlyData: Record<string, { count: number; revenue: number }> = {};
    for (const order of orders) {
      const monthKey = order.createdAt.toISOString().slice(0, 7);
      if (!monthlyData[monthKey]) monthlyData[monthKey] = { count: 0, revenue: 0 };
      monthlyData[monthKey].count += 1;
      monthlyData[monthKey].revenue += order.totalAmount;
    }

    const result = Object.entries(monthlyData)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, data]) => ({ month, ...data }));

    res.json(result);
  } catch (error) {
    console.error("Error fetching monthly orders:", error);
    res.status(500).json({ message: "Error fetching monthly orders" });
  }
});

export default router;
