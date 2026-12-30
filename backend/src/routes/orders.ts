import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";
import { SteadfastService } from "../services/steadfast.js";
import { sendMetaCapiEvent } from "../services/meta-capi.js";

const router = Router();

interface OrderItem {
  id: string;
  name: string;
  image: string;
  quantity: number;
  price: number;
  totalPrice: number;
  selectedPackage?: string;
}

// POST /api/orders - create order (public, optionally authenticated)
router.post("/", async (req, res) => {
  try {
    const {
      fullName, email, phone, address, city, postalCode, country,
      items, subtotal, shipping, total, paymentMethod,
    } = req.body;

    // Try to get user from auth header if present
    let userId: string | null = null;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith("Bearer ")) {
      try {
        const jwt = await import("jsonwebtoken");
        const token = authHeader.slice(7);
        const decoded = jwt.default.verify(token, process.env.JWT_SECRET || "") as { id: string };
        userId = decoded.id;
      } catch { /* guest checkout */ }
    }

    let order = await prisma.order.create({
      data: {
        ...(userId ? { userId } : {}),
        customerName: fullName,
        customerEmail: email,
        customerPhone: phone,
        shippingAddress: address,
        shippingCity: city,
        shippingPostalCode: postalCode,
        shippingCountry: country,
        subtotal,
        shippingCost: shipping || 0,
        totalAmount: total,
        paymentMethod,
        status: "PENDING",
        items: {
          create: items.map((item: OrderItem) => ({
            productId: item.id,
            productName: item.name,
            productImage: item.image,
            quantity: item.quantity,
            unitPrice: item.price,
            totalPrice: item.totalPrice,
            packageType: item.selectedPackage,
          })),
        },
      },
      include: { items: true },
    });

    // Create Steadfast shipment for COD
    if (paymentMethod === "Cash on Delivery") {
      try {
        const itemDescriptions = items.map((i: OrderItem) => `${i.name} (x${i.quantity})`).join(", ");
        const steadfastRes = await SteadfastService.createOrder({
          invoice: order.id,
          recipient_name: fullName,
          recipient_phone: phone,
          recipient_address: `${address}, ${city}, ${postalCode}`,
          recipient_email: email,
          item_description: itemDescriptions,
          cod_amount: total,
          note: "FreshBazar Order",
        });

        order = await prisma.order.update({
          where: { id: order.id },
          data: {
            courierProvider: "Steadfast",
            courierInvoice: steadfastRes.invoice || order.id,
            courierConsignmentId: steadfastRes.consignment_id?.toString(),
            courierTrackingCode: steadfastRes.tracking_code,
            courierStatus: "pending",
            courierStatusRaw: JSON.stringify(steadfastRes),
            courierShipmentCreatedAt: new Date(),
            courierLastSyncedAt: new Date(),
          },
          include: { items: true },
        });
      } catch (err) {
        console.error("Steadfast shipment creation failed:", err);
        await prisma.order.update({
          where: { id: order.id },
          data: { courierProvider: "Steadfast", courierError: err instanceof Error ? err.message : String(err) },
        });
      }
    }

    // Meta CAPI Purchase event
    try {
      await sendMetaCapiEvent({
        eventName: "Purchase",
        eventId: order.id,
        actionSource: "website",
        customData: {
          currency: "BDT",
          value: total,
          content_type: "product",
          content_ids: items.map((item: OrderItem) => item.id),
          contents: items.map((item: OrderItem) => ({
            id: item.id, quantity: item.quantity, item_price: item.price, title: item.name,
          })),
          num_items: items.reduce((sum: number, item: OrderItem) => sum + item.quantity, 0),
        },
        userData: {
          clientIpAddress: req.ip,
          clientUserAgent: req.headers["user-agent"],
          emails: email ? [email] : undefined,
          phones: phone ? [phone] : undefined,
          firstName: fullName,
          cities: city ? [city] : undefined,
          zipCodes: postalCode ? [postalCode] : undefined,
          countries: country ? [country] : undefined,
          externalId: userId || undefined,
        },
      });
    } catch (err) {
      console.error("Failed to send Meta CAPI Purchase event:", err);
    }

    res.json(order);
  } catch (error) {
    console.error("Order creation error:", error);
    res.status(500).json({ error: "Failed to create order" });
  }
});

// GET /api/orders - user's orders (authenticated)
router.get("/", authenticate, async (req, res) => {
  try {
    const orders = await prisma.order.findMany({
      where: { userId: req.user!.id },
      include: { items: true },
      orderBy: { createdAt: "desc" },
    });
    res.json(orders);
  } catch (error) {
    console.error("Error fetching orders:", error);
    res.status(500).json({ message: "Failed to fetch orders" });
  }
});

// GET /api/orders/:id
router.get("/:id", async (req, res) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: { items: true },
    });
    if (!order) return res.status(404).json({ message: "Order not found" });
    res.json(order);
  } catch (error) {
    console.error("Error fetching order:", error);
    res.status(500).json({ message: "Failed to fetch order" });
  }
});

export default router;
