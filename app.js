(() => {
  const STORAGE_KEY = "taskflow_todos_v1";

  // Centralized Application State
  let state = {
    todos: loadTodos(),
    filter: "all", // 'all' | 'active' | 'completed'
    search: "",
    editingId: null,
  };

  // Cached DOM References
  const els = {
    form: document.getElementById("todo-form"),
    input: document.getElementById("todo-input"),
    priority: document.getElementById("priority-select"),
    error: document.getElementById("form-error"),
    filterBar: document.getElementById("filter-buttons"),
    searchInput: document.getElementById("search-input"),
    taskList: document.getElementById("task-list"),
    itemsLeft: document.getElementById("items-left"),
    clearCompleted: document.getElementById("clear-completed"),
    toggleInspector: document.getElementById("toggle-inspector"),
    mainGrid: document.querySelector(".main-grid"),
    inspectorPanel: document.getElementById("inspector-panel"),
    statePreview: document.getElementById("state-preview"),
    storagePreview: document.getElementById("storage-preview"),
    storageBytes: document.getElementById("storage-bytes"),
  };

  // --- Persistence Helpers ---
  function loadTodos() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveTodos(todos) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
    } catch (err) {
      console.error("Failed to save to localStorage:", err);
    }
  }

  // --- Unidirectional State Updater ---
  function setState(updater) {
    const prevTodos = state.todos;
    const nextPartial = typeof updater === "function" ? updater(state) : updater;
    state = { ...state, ...nextPartial };

    if (state.todos !== prevTodos) {
      saveTodos(state.todos);
    }
    render();
  }

  // --- Derived Selectors ---
  function getVisibleTodos() {
    const query = state.search.trim().toLowerCase();
    return state.todos.filter((todo) => {
      const matchesFilter =
        state.filter === "all" ||
        (state.filter === "active" && !todo.completed) ||
        (state.filter === "completed" && todo.completed);

      const matchesSearch = !query || todo.text.toLowerCase().includes(query);
      return matchesFilter && matchesSearch;
    });
  }

  // --- CRUD Actions ---
  function addTodo(text, priority) {
    const cleanText = text.trim();
    if (!cleanText) {
      els.error.textContent = "Please enter a task description.";
      return false;
    }
    els.error.textContent = "";

    const newTodo = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      text: cleanText,
      priority,
      completed: false,
      createdAt: new Date().toISOString(),
    };

    setState((prev) => ({
      todos: [newTodo, ...prev.todos],
    }));
    return true;
  }

  function toggleTodo(id) {
    setState((prev) => ({
      todos: prev.todos.map((t) =>
        t.id === id ? { ...t, completed: !t.completed } : t
      ),
    }));
  }

  function deleteTodo(id) {
    setState((prev) => ({
      todos: prev.todos.filter((t) => t.id !== id),
      editingId: prev.editingId === id ? null : prev.editingId,
    }));
  }

  function startEdit(id) {
    setState({ editingId: id });
    const editField = els.taskList.querySelector(`.edit-input[data-id="${id}"]`);
    if (editField) {
      editField.focus();
      editField.setSelectionRange(editField.value.length, editField.value.length);
    }
  }

  function commitEdit(id, newText) {
    const trimmed = newText.trim();
    if (!trimmed) {
      deleteTodo(id);
      return;
    }
    setState((prev) => ({
      todos: prev.todos.map((t) => (t.id === id ? { ...t, text: trimmed } : t)),
      editingId: null,
    }));
  }

  function cancelEdit() {
    setState({ editingId: null });
  }

  // --- Dynamic DOM Rendering ---
  function render() {
    const visibleTodos = getVisibleTodos();
    els.taskList.innerHTML = "";

    if (visibleTodos.length === 0) {
      const empty = document.createElement("li");
      empty.className = "empty-state";
      empty.textContent =
        state.todos.length === 0
          ? "No tasks yet. Add your first task above!"
          : "No tasks match the current filter or search.";
      els.taskList.appendChild(empty);
    } else {
      const fragment = document.createDocumentFragment();

      visibleTodos.forEach((todo) => {
        const li = document.createElement("li");
        li.className = `task-item${todo.completed ? " completed" : ""}`;
        li.dataset.id = todo.id;

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "task-checkbox";
        checkbox.checked = todo.completed;
        checkbox.dataset.action = "toggle";
        checkbox.dataset.id = todo.id;
        checkbox.setAttribute("aria-label", `Mark "${todo.text}" as completed`);

        li.appendChild(checkbox);

        if (state.editingId === todo.id) {
          const editInput = document.createElement("input");
          editInput.type = "text";
          editInput.className = "edit-input";
          editInput.value = todo.text;
          editInput.dataset.id = todo.id;
          li.appendChild(editInput);
        } else {
          const span = document.createElement("span");
          span.className = "task-text";
          span.textContent = todo.text;
          span.dataset.action = "edit";
          span.dataset.id = todo.id;
          li.appendChild(span);
        }

        const badge = document.createElement("span");
        badge.className = `badge badge-${todo.priority}`;
        badge.textContent = todo.priority;
        li.appendChild(badge);

        const actions = document.createElement("div");
        actions.className = "task-actions";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "icon-btn";
        editBtn.textContent = "Edit";
        editBtn.dataset.action = "edit";
        editBtn.dataset.id = todo.id;

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "icon-btn delete";
        delBtn.textContent = "Delete";
        delBtn.dataset.action = "delete";
        delBtn.dataset.id = todo.id;

        actions.append(editBtn, delBtn);
        li.appendChild(actions);

        fragment.appendChild(li);
      });

      els.taskList.appendChild(fragment);
    }

    // Update filter buttons UI
    els.filterBar.querySelectorAll(".filter-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.filter === state.filter);
    });

    // Update footer count
    const activeCount = state.todos.filter((t) => !t.completed).length;
    els.itemsLeft.textContent = `${activeCount} item${activeCount === 1 ? "" : "s"} left`;

    // Update Inspector if visible
    if (!els.inspectorPanel.classList.contains("hidden")) {
      els.statePreview.textContent = JSON.stringify(state, null, 2);
      const rawStorage = window.localStorage.getItem(STORAGE_KEY) || "[]";
      els.storagePreview.textContent = rawStorage;
      els.storageBytes.textContent = `${new Blob([rawStorage]).size} B`;
    }
  }

  // --- Event Listeners & Delegation ---
  els.form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (addTodo(els.input.value, els.priority.value)) {
      els.input.value = "";
      els.input.focus();
    }
  });

  // Delegated Filter Buttons
  els.filterBar.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-filter]");
    if (!btn) return;
    setState({ filter: btn.dataset.filter });
  });

  els.searchInput.addEventListener("input", (e) => {
    setState({ search: e.target.value });
  });

  els.clearCompleted.addEventListener("click", () => {
    setState((prev) => ({
      todos: prev.todos.filter((t) => !t.completed),
    }));
  });

  // Delegated Task List Events (Toggle, Edit, Delete)
  els.taskList.addEventListener("click", (e) => {
    const target = e.target.closest("[data-action]");
    if (!target) return;
    const { action, id } = target.dataset;

    if (action === "toggle") toggleTodo(id);
    if (action === "delete") deleteTodo(id);
    if (action === "edit" && target.tagName === "BUTTON") startEdit(id);
  });

  els.taskList.addEventListener("dblclick", (e) => {
    const span = e.target.closest('.task-text[data-action="edit"]');
    if (!span) return;
    startEdit(span.dataset.id);
  });

  els.taskList.addEventListener("keydown", (e) => {
    if (!e.target.classList.contains("edit-input")) return;
    const id = e.target.dataset.id;
    if (e.key === "Enter") {
      e.preventDefault();
      commitEdit(id, e.target.value);
    } else if (e.key === "Escape") {
      cancelEdit();
    }
  });

  els.taskList.addEventListener("focusout", (e) => {
    if (!e.target.classList.contains("edit-input")) return;
    commitEdit(e.target.dataset.id, e.target.value);
  });

  // Inspector Toggle
  els.toggleInspector.addEventListener("click", () => {
    els.inspectorPanel.classList.toggle("hidden");
    els.mainGrid.classList.toggle("with-inspector");
    render();
  });

  // Initial Render
  render();
})();
