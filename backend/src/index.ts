import "dotenv/config";
import express from "express";
import cors from "cors";

import authRoutes from "./routes/auth.js";
import productsRoutes from "./routes/products.js";
import ordersRoutes from "./routes/orders.js";
import usersRoutes from "./routes/users.js";
import uploadRoutes from "./routes/upload.js";
import adminProductsRoutes from "./routes/admin/products.js";
import adminOrdersRoutes from "./routes/admin/orders.js";
import adminCategoriesRoutes from "./routes/admin/categories.js";
import adminUsersRoutes from "./routes/admin/users.js";
import adminStatsRoutes from "./routes/admin/stats.js";

const app = express();
const PORT = process.env.BACKEND_PORT || 4000;

app.use(cors({ origin: process.env.FRONTEND_URL || "http://localhost:3000", credentials: true }));
app.use(express.json());

// Public routes
app.use("/api/auth", authRoutes);
app.use("/api/products", productsRoutes);
app.use("/api/orders", ordersRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/upload", uploadRoutes);

// Admin routes
app.use("/api/admin/products", adminProductsRoutes);
app.use("/api/admin/orders", adminOrdersRoutes);
app.use("/api/admin/categories", adminCategoriesRoutes);
app.use("/api/admin/users", adminUsersRoutes);
app.use("/api/admin/stats", adminStatsRoutes);

app.get("/health", (_, res) => res.json({ status: "ok" }));

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});
