import { Router } from "express";
import multer from "multer";
import { uploadToSupabase, deleteFromSupabase } from "../services/supabase-storage.js";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

// POST /api/upload
router.post("/", upload.single("file"), async (req, res) => {
  try {
    const file = req.file;
    if (!file) return res.status(400).json({ error: "No file provided" });

    if (!ALLOWED_TYPES.includes(file.mimetype)) {
      return res.status(400).json({ error: "Invalid file type. Only JPEG, PNG, and WebP are allowed." });
    }

    const result = await uploadToSupabase(file.buffer, file.originalname, file.mimetype, "product-images");

    if ("error" in result) {
      return res.status(500).json({ error: result.error });
    }

    res.json({ success: true, filePath: result.path, message: "File uploaded successfully" });
  } catch (error) {
    console.error("Upload error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /api/upload
router.delete("/", async (req, res) => {
  try {
    const filePath = req.query.path as string;
    if (!filePath) return res.status(400).json({ error: "No file path provided" });

    const result = await deleteFromSupabase(filePath, "product-images");

    if (!result.success) {
      return res.status(500).json({ error: result.error || "Failed to delete file" });
    }

    res.json({ success: true, message: "File deleted successfully" });
  } catch (error) {
    console.error("Delete error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
