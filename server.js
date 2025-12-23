const path = require("path");
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const mongoose = require("mongoose");

dotenv.config();

// Basic config
const PORT = process.env.PORT || 5000;
const ADMIN_KEY = process.env.ADMIN_KEY || ""; // optional: set to protect edit/delete
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/recipes";

// Mongo connection
mongoose
  .connect(MONGODB_URI)
  .then(() => console.log("✅ MongoDB connected"))
  .catch((err) => {
    console.error("❌ MongoDB connection error:", err.message);
    process.exit(1);
  });

// Schema / Model
const RecipeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "", trim: true },
    ingredients: { type: [String], default: [] },
    steps: { type: [String], default: [] },
    category: { type: String, default: "General", trim: true },
    image: { type: String, default: "" },
    likes: { type: Number, default: 0 },
    comments: {
      type: [
        {
          name: { type: String, default: "Anonymous" },
          text: { type: String, required: true },
          date: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
  },
  { timestamps: { createdAt: "createdAt", updatedAt: "updatedAt" } }
);

const Recipe = mongoose.model("Recipe", RecipeSchema);

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Helpers
const nowISOString = () => new Date().toISOString();
const parseArrayInput = (value) => {
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  if (typeof value === "string") {
    return value
      .split(/[\n,]/)
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
};

const requireAdmin = (req, res) => {
  if (!ADMIN_KEY) {
    return res.status(403).json({ error: "Admin key not configured" });
  }
  const key = req.header("x-admin-key") || "";
  if (key !== ADMIN_KEY) {
    return res.status(403).json({ error: "Invalid admin key" });
  }
  return null;
};

// Routes
app.post("/api/recipes/add", async (req, res) => {
  try {
    const { title, description = "", ingredients, steps, category = "General", image = "" } = req.body || {};

    const ingredientsArr = parseArrayInput(ingredients);
    const stepsArr = parseArrayInput(steps);

    if (!title || ingredientsArr.length === 0 || stepsArr.length === 0) {
      return res.status(400).json({ error: "Title, ingredients, and steps are required" });
    }

    const doc = await Recipe.create({
      title: String(title).trim(),
      description: String(description).trim(),
      ingredients: ingredientsArr,
      steps: stepsArr,
      category: String(category || "General").trim() || "General",
      image: String(image || "").trim(),
      likes: 0,
      comments: [],
    });

    return res.status(201).json({ id: doc._id, _id: doc._id, createdAt: doc.createdAt });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to add recipe" });
  }
});

app.get("/api/recipes/all", async (req, res) => {
  try {
    const { search = "", category = "", sort = "latest" } = req.query;

    const query = {};

    if (search) {
      const regex = new RegExp(search, "i");
      query.$or = [{ title: regex }, { description: regex }];
    }
    if (category) {
      query.category = category;
    }

    const sortOpt = sort === "popular" ? { likes: -1, createdAt: -1 } : { createdAt: -1 };

    const rows = await Recipe.find(query).sort(sortOpt).lean();
    const data = rows.map((r) => ({ ...r, id: r._id }));
    return res.json(data);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to fetch recipes" });
  }
});

app.get("/api/recipes/:id", async (req, res) => {
  try {
    const row = await Recipe.findById(req.params.id).lean();
    if (!row) return res.status(404).json({ error: "Recipe not found" });
    row.id = row._id;
    return res.json(row);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to fetch recipe" });
  }
});

app.put("/api/recipes/:id", async (req, res) => {
  if (requireAdmin(req, res)) return;

  try {
    const existing = await Recipe.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Recipe not found" });

    const { title, description, ingredients, steps, category, image } = req.body || {};

    const ingredientsArr = ingredients ? parseArrayInput(ingredients) : existing.ingredients;
    const stepsArr = steps ? parseArrayInput(steps) : existing.steps;

    existing.title = title ? String(title).trim() : existing.title;
    existing.description = description !== undefined ? String(description).trim() : existing.description;
    existing.ingredients = ingredientsArr;
    existing.steps = stepsArr;
    existing.category = category ? String(category).trim() : existing.category;
    existing.image = image !== undefined ? String(image).trim() : existing.image;

    await existing.save();
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to update recipe" });
  }
});

app.delete("/api/recipes/:id", async (req, res) => {
  if (requireAdmin(req, res)) return;
  try {
    const deleted = await Recipe.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: "Recipe not found" });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to delete recipe" });
  }
});

app.post("/api/recipes/like/:id", async (req, res) => {
  try {
    const updated = await Recipe.findByIdAndUpdate(req.params.id, { $inc: { likes: 1 } }, { new: true }).lean();
    if (!updated) return res.status(404).json({ error: "Recipe not found" });
    return res.json({ likes: updated.likes || 0 });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to like recipe" });
  }
});

app.post("/api/recipes/comment/:id", async (req, res) => {
  try {
    const { name = "Anonymous", text } = req.body || {};
    if (!text || !String(text).trim()) return res.status(400).json({ error: "Comment text is required" });

    const comment = {
      name: String(name || "Anonymous").trim() || "Anonymous",
      text: String(text).trim(),
      date: nowISOString(),
    };

    const updated = await Recipe.findByIdAndUpdate(
      req.params.id,
      { $push: { comments: comment } },
      { new: true }
    ).lean();

    if (!updated) return res.status(404).json({ error: "Recipe not found" });
    return res.status(201).json({ comments: updated.comments || [] });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to add comment" });
  }
});

// Fallback to index
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

