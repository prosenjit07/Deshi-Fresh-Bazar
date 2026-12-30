import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { authenticate, requireAdmin } from "../../middleware/auth.js";
import { SteadfastService } from "../../services/steadfast.js";
import * as XLSX from "xlsx";

const router = Router();
router.use(authenticate, requireAdmin);

const ITEMS_PER_PAGE = 10;

// GET /api/admin/orders
router.get("/", async (req, res) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const search = (req.query.search as string) || "";
    const status = req.query.status as string;
    const sort = (req.query.sort as string) || "desc";
    const skip = (page - 1) * ITEMS_PER_PAGE;

    const where: any = {};
    if (search) {
      where.OR = [
        { customerName: { contains: search, mode: "insensitive" } },
        { customerEmail: { contains: search, mode: "insensitive" } },
        { customerPhone: { contains: search, mode: "insensitive" } },
      ];
    }
    if (status) where.status = status;

    const [orders, totalOrders] = await Promise.all([
      prisma.order.findMany({
        where,
        include: { items: { include: { product: { select: { name: true, image: true } } } } },
        orderBy: { createdAt: sort === "asc" ? "asc" : "desc" },
        skip,
        take: ITEMS_PER_PAGE,
      }),
      prisma.order.count({ where }),
    ]);

    const mappedOrders = orders.map((order) => ({
      ...order,
      items: order.items.map((item: any) => ({
        id: item.id,
        productName: item.product?.name || item.productName,
        productImage: item.product?.image || item.productImage,
        packageType: item.packageType,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.totalPrice,
      })),
    }));

    res.json({ orders: mappedOrders, totalPages: Math.ceil(totalOrders / ITEMS_PER_PAGE) });
  } catch (error) {
    console.error("Error fetching orders:", error);
    res.status(500).json({ message: "Error fetching orders" });
  }
});

// PATCH /api/admin/orders
router.patch("/", async (req, res) => {
  try {
    const { orderId, status } = req.body;
    if (!orderId || !status) return res.status(400).json({ message: "Order ID and status are required" });

    const updatedOrder = await prisma.order.update({ where: { id: orderId }, data: { status } });
    res.json({ order: updatedOrder });
  } catch (error) {
    console.error("Error updating order status:", error);
    res.status(500).json({ message: "Error updating order status" });
  }
});

// POST /api/admin/orders/sync - sync courier status
router.post("/sync", async (req, res) => {
  try {
    const ordersToSync = await prisma.order.findMany({
      where: {
        courierConsignmentId: { not: null },
        status: { notIn: ["DELIVERED", "CANCELLED"] },
      },
      select: { id: true, courierConsignmentId: true },
    });

    const results = [];
    for (const order of ordersToSync) {
      try {
        const statusRes = await SteadfastService.getStatusByCid(order.courierConsignmentId!);
        const mappedStatus = SteadfastService.mapStatus(statusRes.delivery_status);

        await prisma.order.update({
          where: { id: order.id },
          data: {
            status: mappedStatus,
            courierStatus: statusRes.delivery_status,
            courierLastSyncedAt: new Date(),
          },
        });
        results.push({ id: order.id, status: mappedStatus });
      } catch (err) {
        console.error(`Failed to sync order ${order.id}:`, err);
      }
    }

    res.json({ synced: results.length, results });
  } catch (error) {
    console.error("Error syncing orders:", error);
    res.status(500).json({ message: "Error syncing orders" });
  }
});

// GET /api/admin/orders/export
router.get("/export", async (req, res) => {
  try {
    const status = req.query.status as string;
    const where: any = {};
    if (status) where.status = status;

    const orders = await prisma.order.findMany({
      where,
      include: { items: true },
      orderBy: { createdAt: "desc" },
    });

    const rows = orders.map((o) => ({
      "Order ID": o.id,
      "Customer Name": o.customerName,
      "Phone": o.customerPhone,
      "Email": o.customerEmail || "",
      "Address": o.shippingAddress,
      "City": o.shippingCity || "",
      "Status": o.status,
      "Total": o.totalAmount,
      "Payment": o.paymentMethod,
      "Tracking": o.courierTrackingCode || "",
      "Created": o.createdAt.toISOString(),
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Orders");
    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename=orders-${Date.now()}.xlsx`);
    res.send(buffer);
  } catch (error) {
    console.error("Error exporting orders:", error);
    res.status(500).json({ message: "Error exporting orders" });
  }
});

export default router;
