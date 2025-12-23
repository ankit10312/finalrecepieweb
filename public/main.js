const apiBase = "";

const el = {
  search: document.getElementById("searchInput"),
  category: document.getElementById("categoryFilter"),
  sort: document.getElementById("sortFilter"),
  filterBtn: document.getElementById("filterBtn"),
  grid: document.getElementById("recipesGrid"),
  empty: document.getElementById("emptyState"),
  count: document.getElementById("countBadge"),
  form: {
    title: document.getElementById("titleInput"),
    category: document.getElementById("categoryInput"),
    description: document.getElementById("descriptionInput"),
    ingredients: document.getElementById("ingredientsInput"),
    steps: document.getElementById("stepsInput"),
    image: document.getElementById("imageInput"),
    submit: document.getElementById("submitBtn"),
    message: document.getElementById("formMessage"),
  },
  modal: {
    root: document.getElementById("commentModal"),
    name: document.getElementById("commentName"),
    text: document.getElementById("commentText"),
    submit: document.getElementById("submitCommentBtn"),
    message: document.getElementById("commentMessage"),
  },
  template: document.getElementById("recipeCardTemplate"),
};

let currentCommentRecipeId = null;
const commentModal = new bootstrap.Modal(el.modal.root);

const showMessage = (target, text, isError = false) => {
  target.textContent = text || "";
  target.className = `small ${isError ? "text-danger" : "text-success"}`;
};

const parseList = (input) =>
  (input || "")
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter(Boolean);

const fetchRecipes = async () => {
  const params = new URLSearchParams({
    search: el.search.value.trim(),
    category: el.category.value.trim(),
    sort: el.sort.value,
  });

  const res = await fetch(`${apiBase}/api/recipes/all?${params.toString()}`);
  const data = await res.json();

  renderRecipes(data);
};

const renderRecipes = (recipes) => {
  el.grid.innerHTML = "";
  if (!recipes || recipes.length === 0) {
    el.empty.style.display = "block";
    el.count.textContent = "0 recipes";
    return;
  }
  el.empty.style.display = "none";
  el.count.textContent = `${recipes.length} recipes`;

  recipes.forEach((recipe) => {
    const recipeId = recipe._id || recipe.id;
    const node = el.template.content.cloneNode(true);
    const card = node.querySelector(".card");

    node.querySelector(".recipe-title").textContent = recipe.title;
    node.querySelector(".recipe-description").textContent = recipe.description || "";
    node.querySelector(".recipe-category").textContent = recipe.category || "General";
    node.querySelector(".recipe-meta").textContent = `Likes: ${recipe.likes || 0} • Created: ${new Date(
      recipe.createdAt
    ).toLocaleDateString()}`;

    const ingredientsList = node.querySelector(".recipe-ingredients");
    (recipe.ingredients || []).forEach((ing) => {
      const li = document.createElement("li");
      li.textContent = ing;
      ingredientsList.appendChild(li);
    });

    const stepsList = node.querySelector(".recipe-steps");
    (recipe.steps || []).forEach((step) => {
      const li = document.createElement("li");
      li.textContent = step;
      stepsList.appendChild(li);
    });

    const img = node.querySelector(".recipe-image");
    if (recipe.image) {
      img.src = recipe.image;
    } else {
      img.src = "https://via.placeholder.com/640x360?text=Recipe";
    }

    const likeBtn = node.querySelector(".like-btn");
    const likeCount = node.querySelector(".like-count");
    likeCount.textContent = recipe.likes || 0;
    likeBtn.addEventListener("click", async () => {
      likeBtn.disabled = true;
      try {
        const res = await fetch(`${apiBase}/api/recipes/like/${recipeId}`, { method: "POST" });
        const data = await res.json();
        likeCount.textContent = data.likes ?? recipe.likes;
      } catch (err) {
        console.error(err);
      } finally {
        likeBtn.disabled = false;
      }
    });

    const commentBtn = node.querySelector(".comment-btn");
    commentBtn.addEventListener("click", () => {
      currentCommentRecipeId = recipeId;
      el.modal.name.value = "";
      el.modal.text.value = "";
      showMessage(el.modal.message, "");
      commentModal.show();
    });

    el.grid.appendChild(node);
  });
};

const submitRecipe = async () => {
  el.form.submit.disabled = true;
  showMessage(el.form.message, "");
  try {
    const payload = {
      title: el.form.title.value.trim(),
      category: el.form.category.value.trim(),
      description: el.form.description.value.trim(),
      ingredients: parseList(el.form.ingredients.value),
      steps: parseList(el.form.steps.value),
      image: el.form.image.value.trim(),
    };

    const res = await fetch(`${apiBase}/api/recipes/add`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "Failed to add recipe");
    }

    showMessage(el.form.message, "Recipe added!");
    el.form.title.value = "";
    el.form.category.value = "";
    el.form.description.value = "";
    el.form.ingredients.value = "";
    el.form.steps.value = "";
    el.form.image.value = "";
    await fetchRecipes();
  } catch (err) {
    showMessage(el.form.message, err.message, true);
  } finally {
    el.form.submit.disabled = false;
  }
};

const submitComment = async () => {
  if (!currentCommentRecipeId) return;
  el.modal.submit.disabled = true;
  showMessage(el.modal.message, "");
  try {
    const payload = {
      name: el.modal.name.value.trim() || "Anonymous",
      text: el.modal.text.value.trim(),
    };
    if (!payload.text) throw new Error("Comment text is required");

    const res = await fetch(`${apiBase}/api/recipes/comment/${currentCommentRecipeId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "Failed to add comment");
    }
    showMessage(el.modal.message, "Comment added!");
    commentModal.hide();
  } catch (err) {
    showMessage(el.modal.message, err.message, true);
  } finally {
    el.modal.submit.disabled = false;
  }
};

// Events
el.filterBtn.addEventListener("click", fetchRecipes);
el.form.submit.addEventListener("click", submitRecipe);
el.modal.submit.addEventListener("click", submitComment);

// Initial load
fetchRecipes().catch((err) => console.error("Fetch recipes failed", err));

