import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { authenticate, requireAdmin } from "../../middleware/auth.js";

const router = Router();
router.use(authenticate, requireAdmin);

interface ProductPackageInput {
  name?: string;
  price?: number | string;
}

// GET /api/admin/products
router.get("/", async (req, res) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const statusFilter = (req.query.status as string) || "default";
    const pageSize = 10;
    const skip = (page - 1) * pageSize;

    const where: any = {};
    if (statusFilter === "all") {
      // no filter
    } else if (statusFilter === "ACTIVE") {
      where.status = "ACTIVE";
    } else if (statusFilter === "INACTIVE") {
      where.status = "INACTIVE";
    } else if (statusFilter === "ARCHIVED") {
      where.status = "ARCHIVED";
    } else {
      where.status = { in: ["ACTIVE", "INACTIVE"] };
    }

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: { category: true, packages: true },
        orderBy: [{ sequence: "asc" }, { createdAt: "desc" }],
        skip,
        take: pageSize,
      }),
      prisma.product.count({ where }),
    ]);

    res.json({ products, totalPages: Math.ceil(total / pageSize) });
  } catch (error) {
    console.error("Error fetching products:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// POST /api/admin/products
router.post("/", async (req, res) => {
  try {
    const { name, description, details, price, image, categoryId, stock, slug, packages, status } = req.body;

    if (!name || !description || !price || !image || !categoryId || !slug) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const priceNum = parseFloat(price);
    if (isNaN(priceNum) || priceNum < 0) return res.status(400).json({ error: "Invalid price" });

    const stockNum = parseInt(stock) || 0;
    if (isNaN(stockNum) || stockNum < 0) return res.status(400).json({ error: "Invalid stock quantity" });

    const normalizedStatus = status || "ACTIVE";
    if (!["ACTIVE", "INACTIVE", "ARCHIVED"].includes(normalizedStatus)) {
      return res.status(400).json({ error: "Invalid product status" });
    }

    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) return res.status(400).json({ error: "Category not found" });

    const existingProduct = await prisma.product.findUnique({ where: { slug } });
    if (existingProduct) return res.status(400).json({ error: "Product with this slug already exists" });

    const product = await prisma.$transaction(async (tx) => {
      const lastProduct = await tx.product.findFirst({ orderBy: { sequence: "desc" }, select: { sequence: true } });

      const newProduct = await tx.product.create({
        data: {
          name, description, details, price: priceNum, image, categoryId, stock: stockNum,
          status: normalizedStatus, archivedAt: normalizedStatus === "ARCHIVED" ? new Date() : null,
          slug, sequence: (lastProduct?.sequence ?? -1) + 1,
        },
      });

      if (packages?.length > 0) {
        const validPackages = (packages as ProductPackageInput[]).filter(
          (pkg) => Boolean(pkg.name) && pkg.price !== undefined && pkg.price !== null
        );
        if (validPackages.length > 0) {
          await tx.package.createMany({
            data: validPackages.map((pkg) => ({
              name: pkg.name as string,
              price: parseFloat(String(pkg.price)),
              productId: newProduct.id,
            })),
          });
        }
      }

      return tx.product.findUnique({
        where: { id: newProduct.id },
        include: { category: { select: { name: true } }, packages: true },
      });
    });

    res.json(product);
  } catch (error) {
    console.error("Error creating product:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// POST /api/admin/products/reorder
router.post("/reorder", async (req, res) => {
  try {
    const { items } = req.body as { items: { id: string; sequence: number }[] };
    if (!items?.length) return res.status(400).json({ error: "No items provided" });

    await prisma.$transaction(
      items.map((item) => prisma.product.update({ where: { id: item.id }, data: { sequence: item.sequence } }))
    );

    res.json({ success: true });
  } catch (error) {
    console.error("Error reordering products:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// GET /api/admin/products/:id
router.get("/:id", async (req, res) => {
  try {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: { category: true, packages: true },
    });
    if (!product) return res.status(404).json({ error: "Product not found" });
    res.json(product);
  } catch (error) {
    console.error("Error fetching product:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// PUT /api/admin/products/:id
router.put("/:id", async (req, res) => {
  try {
    const { name, description, details, price, image, categoryId, stock, slug, packages, status } = req.body;

    const product = await prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id: req.params.id },
        data: {
          name, description, details,
          price: price !== undefined ? parseFloat(price) : undefined,
          image, categoryId, stock: stock !== undefined ? parseInt(stock) : undefined,
          slug, status,
          archivedAt: status === "ARCHIVED" ? new Date() : null,
        },
      });

      if (packages) {
        await tx.package.deleteMany({ where: { productId: req.params.id } });
        const validPackages = (packages as ProductPackageInput[]).filter(
          (pkg) => Boolean(pkg.name) && pkg.price !== undefined
        );
        if (validPackages.length > 0) {
          await tx.package.createMany({
            data: validPackages.map((pkg) => ({
              name: pkg.name as string,
              price: parseFloat(String(pkg.price)),
              productId: req.params.id,
            })),
          });
        }
      }

      return tx.product.findUnique({
        where: { id: req.params.id },
        include: { category: true, packages: true },
      });
    });

    res.json(product);
  } catch (error) {
    console.error("Error updating product:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// DELETE /api/admin/products/:id
router.delete("/:id", async (req, res) => {
  try {
    await prisma.product.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting product:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

export default router;
