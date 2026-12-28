/* =========================================================
   TaskFlow — Application Logic & localStorage Persistence
   ========================================================= */

(() => {
  "use strict";

  const STORAGE_KEY = "taskflow_tasks_v1";
  const THEME_KEY = "taskflow_theme_v1";

  const PRIORITY_LABELS = {
    high: "High",
    medium: "Medium",
    low: "Low",
  };

  // DOM References
  const todayDateEl = document.getElementById("todayDate");
  const themeToggleBtn = document.getElementById("themeToggle");

  const statTotalEl = document.getElementById("statTotal");
  const statPendingEl = document.getElementById("statPending");
  const statCompletedEl = document.getElementById("statCompleted");
  const progressPercentEl = document.getElementById("progressPercent");
  const progressBarEl = document.getElementById("progressBar");
  const progressFillEl = document.getElementById("progressFill");

  const taskForm = document.getElementById("taskForm");
  const taskInput = document.getElementById("taskInput");
  const prioritySelect = document.getElementById("prioritySelect");
  const dueDateInput = document.getElementById("dueDateInput");
  const formError = document.getElementById("formError");

  const filterTabs = document.querySelectorAll(".filter-tab");
  const countAllEl = document.getElementById("countAll");
  const countPendingEl = document.getElementById("countPending");
  const countCompletedEl = document.getElementById("countCompleted");
  const searchInput = document.getElementById("searchInput");

  const taskListEl = document.getElementById("taskList");
  const emptyStateEl = document.getElementById("emptyState");
  const emptyTitleEl = document.getElementById("emptyTitle");
  const emptyDescriptionEl = document.getElementById("emptyDescription");
  const loadSampleBtn = document.getElementById("loadSampleBtn");

  const footerSummaryEl = document.getElementById("footerSummary");
  const clearCompletedBtn = document.getElementById("clearCompletedBtn");
  const toastContainer = document.getElementById("toastContainer");

  // Application State
  let tasks = loadTasks();
  let currentFilter = "all";
  let searchQuery = "";
  let editingId = null;

  // Initialize
  initTheme();
  renderDate();
  bindEvents();
  render();

  /* ---------------------------------------------------------
     Initialization Helpers
     --------------------------------------------------------- */
  function renderDate() {
    const now = new Date();
    const formatted = now.toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
    todayDateEl.textContent = formatted;
  }

  function initTheme() {
    let savedTheme = null;
    try {
      savedTheme = localStorage.getItem(THEME_KEY);
    } catch {
      savedTheme = null;
    }

    const prefersDark =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;

    const theme = savedTheme || (prefersDark ? "dark" : "light");
    applyTheme(theme);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    themeToggleBtn.setAttribute(
      "aria-label",
      theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
    );
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    applyTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Ignore storage errors (e.g., private mode restrictions)
    }
  }

  /* ---------------------------------------------------------
     Storage Helpers
     --------------------------------------------------------- */
  function loadTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item) => item && typeof item.text === "string" && item.id)
        .map((item) => ({
          id: String(item.id),
          text: item.text.trim(),
          completed: Boolean(item.completed),
          priority: ["high", "medium", "low"].includes(item.priority)
            ? item.priority
            : "medium",
          dueDate: typeof item.dueDate === "string" ? item.dueDate : "",
          createdAt: Number(item.createdAt) || Date.now(),
        }));
    } catch {
      return [];
    }
  }

  function saveTasks() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      showToast("Could not save tasks to local storage.");
    }
  }

  function generateId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `task_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  /* ---------------------------------------------------------
     Event Binding
     --------------------------------------------------------- */
  function bindEvents() {
    themeToggleBtn.addEventListener("click", toggleTheme);

    taskForm.addEventListener("submit", handleAddTask);
    taskInput.addEventListener("input", () => {
      if (formError.textContent) {
        formError.textContent = "";
        taskInput.classList.remove("invalid");
      }
    });

    filterTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const nextFilter = tab.dataset.filter;
        if (nextFilter === currentFilter) return;
        currentFilter = nextFilter;
        editingId = null;
        updateFilterTabUI();
        render();
      });
    });

    searchInput.addEventListener("input", (event) => {
      searchQuery = event.target.value.trim().toLowerCase();
      render();
    });

    clearCompletedBtn.addEventListener("click", handleClearCompleted);
    loadSampleBtn.addEventListener("click", handleLoadSampleTasks);

    // Event delegation for task list actions
    taskListEl.addEventListener("change", handleListChange);
    taskListEl.addEventListener("click", handleListClick);
  }

  function updateFilterTabUI() {
    filterTabs.forEach((tab) => {
      const isActive = tab.dataset.filter === currentFilter;
      tab.classList.toggle("active", isActive);
      tab.setAttribute("aria-selected", String(isActive));
    });
  }

  /* ---------------------------------------------------------
     CRUD Actions
     --------------------------------------------------------- */
  function handleAddTask(event) {
    event.preventDefault();
    const text = taskInput.value.trim();

    if (!text) {
      formError.textContent = "Please enter a task description before adding.";
      taskInput.classList.add("invalid");
      taskInput.focus();
      return;
    }

    const newTask = {
      id: generateId(),
      text,
      completed: false,
      priority: prioritySelect.value || "medium",
      dueDate: dueDateInput.value || "",
      createdAt: Date.now(),
    };

    tasks.unshift(newTask);
    saveTasks();

    // Reset form
    taskInput.value = "";
    dueDateInput.value = "";
    prioritySelect.value = "medium";
    formError.textContent = "";
    taskInput.classList.remove("invalid");

    // If user was on Completed tab, switch to All so the new task is immediately visible
    if (currentFilter === "completed") {
      currentFilter = "all";
      updateFilterTabUI();
    }

    editingId = null;
    render();
    taskInput.focus();
    showToast("Task added.");
  }

  function handleListChange(event) {
    if (!event.target.classList.contains("task-checkbox")) return;
    const itemEl = event.target.closest(".task-item");
    if (!itemEl) return;
    toggleTask(itemEl.dataset.id);
  }

  function handleListClick(event) {
    const editBtn = event.target.closest(".edit-btn");
    if (editBtn) {
      const itemEl = editBtn.closest(".task-item");
      if (itemEl) startEditing(itemEl.dataset.id);
      return;
    }

    const deleteBtn = event.target.closest(".delete-btn");
    if (deleteBtn) {
      const itemEl = deleteBtn.closest(".task-item");
      if (itemEl) deleteTask(itemEl.dataset.id, itemEl);
      return;
    }

    const cancelBtn = event.target.closest(".btn-cancel");
    if (cancelBtn) {
      cancelEditing();
    }
  }

  function toggleTask(id) {
    const task = tasks.find((t) => t.id === id);
    if (!task) return;
    task.completed = !task.completed;
    saveTasks();
    render();
  }

  function startEditing(id) {
    editingId = id;
    render();
    const editInput = taskListEl.querySelector(".edit-input");
    if (editInput) {
      editInput.focus();
      editInput.setSelectionRange(editInput.value.length, editInput.value.length);
    }
  }

  function cancelEditing() {
    editingId = null;
    render();
  }

  function saveEdit(id, newText, newPriority, newDueDate) {
    const trimmed = newText.trim();
    if (!trimmed) {
      const editInput = taskListEl.querySelector(".edit-input");
      if (editInput) {
        editInput.classList.add("invalid");
        editInput.focus();
      }
      showToast("Task text cannot be empty.");
      return;
    }

    const task = tasks.find((t) => t.id === id);
    if (task) {
      task.text = trimmed;
      task.priority = ["high", "medium", "low"].includes(newPriority)
        ? newPriority
        : task.priority;
      task.dueDate = newDueDate || "";
      saveTasks();
      showToast("Task updated.");
    }

    editingId = null;
    render();
  }

  function deleteTask(id, itemEl) {
    if (itemEl && itemEl.classList.contains("removing")) return;
    const index = tasks.findIndex((t) => t.id === id);
    if (index === -1) return;

    const removedTask = tasks[index];

    const finalizeDelete = () => {
      const currentIndex = tasks.findIndex((t) => t.id === id);
      if (currentIndex === -1) return;
      tasks.splice(currentIndex, 1);
      if (editingId === id) editingId = null;
      saveTasks();
      render();

      showToast("Task deleted.", {
        label: "Undo",
        onAction: () => {
          const restoreIndex = Math.min(currentIndex, tasks.length);
          tasks.splice(restoreIndex, 0, removedTask);
          saveTasks();
          render();
        },
      });
    };

    if (itemEl) {
      itemEl.classList.add("removing");
      setTimeout(finalizeDelete, 200);
    } else {
      finalizeDelete();
    }
  }

  function handleClearCompleted() {
    const completedTasks = tasks.filter((t) => t.completed);
    if (completedTasks.length === 0) return;

    const previousTasks = tasks.slice();
    tasks = tasks.filter((t) => !t.completed);
    if (editingId && !tasks.some((t) => t.id === editingId)) {
      editingId = null;
    }
    saveTasks();
    render();

    const noun = completedTasks.length === 1 ? "task" : "tasks";
    showToast(`Cleared ${completedTasks.length} completed ${noun}.`, {
      label: "Undo",
      onAction: () => {
        tasks = previousTasks;
        saveTasks();
        render();
      },
    });
  }

  function handleLoadSampleTasks() {
    const today = new Date();
    const formatDateOffset = (days) => {
      const d = new Date(today);
      d.setDate(d.getDate() + days);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    };

    const samples = [
      {
        id: generateId(),
        text: "Review weekly goals and set top priorities",
        completed: true,
        priority: "medium",
        dueDate: formatDateOffset(0),
        createdAt: Date.now() - 3600000,
      },
      {
        id: generateId(),
        text: "Finalize project presentation slides",
        completed: false,
        priority: "high",
        dueDate: formatDateOffset(1),
        createdAt: Date.now() - 2400000,
      },
      {
        id: generateId(),
        text: "Organize notes and reply to pending emails",
        completed: false,
        priority: "low",
        dueDate: formatDateOffset(3),
        createdAt: Date.now() - 1200000,
      },
    ];

    tasks = [...samples, ...tasks];
    saveTasks();
    render();
    showToast("Sample tasks added.");
  }

  /* ---------------------------------------------------------
     Filtering & Formatting Helpers
     --------------------------------------------------------- */
  function getFilteredTasks() {
    return tasks.filter((task) => {
      if (currentFilter === "pending" && task.completed) return false;
      if (currentFilter === "completed" && !task.completed) return false;
      if (searchQuery && !task.text.toLowerCase().includes(searchQuery)) {
        return false;
      }
      return true;
    });
  }

  function formatDueDate(dateStr) {
    if (!dateStr) return null;
    const [year, month, day] = dateStr.split("-").map(Number);
    if (!year || !month || !day) return null;

    const due = new Date(year, month - 1, day);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const diffDays = Math.round((due - today) / (1000 * 60 * 60 * 24));
    let label;

    if (diffDays === 0) {
      label = "Today";
    } else if (diffDays === 1) {
      label = "Tomorrow";
    } else if (diffDays === -1) {
      label = "Yesterday";
    } else {
      label = due.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: due.getFullYear() !== today.getFullYear() ? "numeric" : undefined,
      });
    }

    return { label, isOverdue: diffDays < 0 };
  }

  /* ---------------------------------------------------------
     SVG Icon Builders (safe static markup)
     --------------------------------------------------------- */
  function createSvgIcon(paths, viewBox = "0 0 24 24") {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", viewBox);
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    paths.forEach((d) => {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", d);
      svg.appendChild(path);
    });
    return svg;
  }

  /* ---------------------------------------------------------
     Rendering
     --------------------------------------------------------- */
  function render() {
    updateStats();
    const visibleTasks = getFilteredTasks();

    taskListEl.innerHTML = "";

    if (visibleTasks.length === 0) {
      renderEmptyState();
    } else {
      emptyStateEl.hidden = true;
      const fragment = document.createDocumentFragment();
      visibleTasks.forEach((task) => {
        fragment.appendChild(
          editingId === task.id ? createEditItem(task) : createTaskItem(task)
        );
      });
      taskListEl.appendChild(fragment);
    }
  }

  function updateStats() {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.completed).length;
    const pending = total - completed;
    const percent = total === 0 ? 0 : Math.round((completed / total) * 100);

    statTotalEl.textContent = String(total);
    statPendingEl.textContent = String(pending);
    statCompletedEl.textContent = String(completed);

    countAllEl.textContent = String(total);
    countPendingEl.textContent = String(pending);
    countCompletedEl.textContent = String(completed);

    progressPercentEl.textContent = `${percent}%`;
    progressFillEl.style.width = `${percent}%`;
    progressBarEl.setAttribute("aria-valuenow", String(percent));

    footerSummaryEl.textContent =
      pending === 1 ? "1 pending task" : `${pending} pending tasks`;

    clearCompletedBtn.disabled = completed === 0;
  }

  function renderEmptyState() {
    emptyStateEl.hidden = false;
    loadSampleBtn.hidden = true;

    if (tasks.length === 0) {
      emptyTitleEl.textContent = "No tasks yet";
      emptyDescriptionEl.textContent =
        "Add your first task above to start organizing your day.";
      loadSampleBtn.hidden = false;
      return;
    }

    if (searchQuery) {
      emptyTitleEl.textContent = "No matching tasks";
      emptyDescriptionEl.textContent = `No tasks match "${searchInput.value.trim()}". Try a different keyword.`;
      return;
    }

    if (currentFilter === "pending") {
      emptyTitleEl.textContent = "All caught up!";
      emptyDescriptionEl.textContent =
        "You have no pending tasks right now. Enjoy your momentum.";
      return;
    }

    if (currentFilter === "completed") {
      emptyTitleEl.textContent = "No completed tasks yet";
      emptyDescriptionEl.textContent =
        "Check off a task to see your completed items here.";
    }
  }

  function createTaskItem(task) {
    const li = document.createElement("li");
    li.className = `task-item${task.completed ? " completed" : ""}`;
    li.dataset.id = task.id;
    li.dataset.priority = task.priority;

    // Checkbox
    const checkWrap = document.createElement("label");
    checkWrap.className = "task-check-wrap";
    checkWrap.setAttribute(
      "aria-label",
      task.completed
        ? `Mark "${task.text}" as pending`
        : `Mark "${task.text}" as completed`
    );

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "task-checkbox";
    checkbox.checked = task.completed;

    const checkVisual = document.createElement("span");
    checkVisual.className = "check-visual";
    const checkSvg = createSvgIcon(["M20 6L9 17l-5-5"]);
    checkSvg.setAttribute("stroke-width", "3");
    checkVisual.appendChild(checkSvg);

    checkWrap.appendChild(checkbox);
    checkWrap.appendChild(checkVisual);

    // Content
    const content = document.createElement("div");
    content.className = "task-content";

    const textEl = document.createElement("p");
    textEl.className = "task-text";
    textEl.textContent = task.text;
    content.appendChild(textEl);

    const meta = document.createElement("div");
    meta.className = "task-meta";

    const priorityBadge = document.createElement("span");
    priorityBadge.className = `badge badge-${task.priority}`;
    priorityBadge.textContent = PRIORITY_LABELS[task.priority] || "Medium";
    meta.appendChild(priorityBadge);

    const dueInfo = formatDueDate(task.dueDate);
    if (dueInfo) {
      const dateBadge = document.createElement("span");
      const overdueClass = dueInfo.isOverdue && !task.completed ? " overdue" : "";
      dateBadge.className = `badge badge-date${overdueClass}`;
      dateBadge.appendChild(
        createSvgIcon([
          "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
        ])
      );
      const labelSpan = document.createElement("span");
      labelSpan.textContent =
        dueInfo.isOverdue && !task.completed
          ? `${dueInfo.label} (Overdue)`
          : dueInfo.label;
      dateBadge.appendChild(labelSpan);
      meta.appendChild(dateBadge);
    }

    content.appendChild(meta);

    // Action buttons
    const actions = document.createElement("div");
    actions.className = "task-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "action-btn edit-btn";
    editBtn.title = "Edit task";
    editBtn.setAttribute("aria-label", `Edit "${task.text}"`);
    editBtn.appendChild(
      createSvgIcon([
        "M12 20h9",
        "M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z",
      ])
    );

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "action-btn delete-btn";
    deleteBtn.title = "Delete task";
    deleteBtn.setAttribute("aria-label", `Delete "${task.text}"`);
    deleteBtn.appendChild(
      createSvgIcon([
        "M3 6h18",
        "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2",
        "M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6",
        "M10 11v6M14 11v6",
      ])
    );

    actions.appendChild(editBtn);
    actions.appendChild(deleteBtn);

    li.appendChild(checkWrap);
    li.appendChild(content);
    li.appendChild(actions);

    return li;
  }

  function createEditItem(task) {
    const li = document.createElement("li");
    li.className = "task-item editing";
    li.dataset.id = task.id;
    li.dataset.priority = task.priority;

    const form = document.createElement("form");
    form.className = "edit-form";

    const input = document.createElement("input");
    input.type = "text";
    input.className = "edit-input";
    input.value = task.text;
    input.maxLength = 200;
    input.setAttribute("aria-label", "Edit task description");

    const controls = document.createElement("div");
    controls.className = "edit-controls";

    const meta = document.createElement("div");
    meta.className = "edit-meta";

    const editPriority = document.createElement("select");
    editPriority.className = "meta-select";
    editPriority.setAttribute("aria-label", "Edit priority");
    ["low", "medium", "high"].forEach((level) => {
      const opt = document.createElement("option");
      opt.value = level;
      opt.textContent = PRIORITY_LABELS[level];
      if (task.priority === level) opt.selected = true;
      editPriority.appendChild(opt);
    });

    const editDue = document.createElement("input");
    editDue.type = "date";
    editDue.className = "meta-input";
    editDue.value = task.dueDate || "";
    editDue.setAttribute("aria-label", "Edit due date");

    meta.appendChild(editPriority);
    meta.appendChild(editDue);

    const buttons = document.createElement("div");
    buttons.className = "edit-buttons";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn-cancel";
    cancelBtn.textContent = "Cancel";

    const saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.className = "btn-save";
    saveBtn.textContent = "Save";

    buttons.appendChild(cancelBtn);
    buttons.appendChild(saveBtn);

    controls.appendChild(meta);
    controls.appendChild(buttons);

    form.appendChild(input);
    form.appendChild(controls);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      saveEdit(task.id, input.value, editPriority.value, editDue.value);
    });

    input.addEventListener("input", () => {
      input.classList.remove("invalid");
    });

    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        cancelEditing();
      }
    });

    li.appendChild(form);
    return li;
  }

  /* ---------------------------------------------------------
     Toast Notifications
     --------------------------------------------------------- */
  function showToast(message, action) {
    // Keep only the most recent toast for a clean experience
    toastContainer.innerHTML = "";

    const toast = document.createElement("div");
    toast.className = "toast";
    toast.setAttribute("role", "status");

    const text = document.createElement("span");
    text.textContent = message;
    toast.appendChild(text);

    let dismissTimer;
    const dismiss = () => {
      clearTimeout(dismissTimer);
      toast.classList.add("leaving");
      setTimeout(() => {
        if (toast.parentNode) toast.remove();
      }, 190);
    };

    if (action && typeof action.onAction === "function") {
      const actionBtn = document.createElement("button");
      actionBtn.type = "button";
      actionBtn.className = "toast-undo";
      actionBtn.textContent = action.label || "Undo";
      actionBtn.addEventListener("click", () => {
        action.onAction();
        dismiss();
      });
      toast.appendChild(actionBtn);
    }

    toastContainer.appendChild(toast);
    dismissTimer = setTimeout(dismiss, action ? 4500 : 2400);
  }
})();
