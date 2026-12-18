/* ==========================================================================
   ProjectManager — js/app.js

   GUIA RÁPIDO — COMO ENCONTRAR CADA PARTE:
   1. Configuração e estado .......... regras gerais, variáveis e dados iniciais
   2. Persistência e utilitários ...... salvar/carregar dados e funções auxiliares
   3. XP, níveis e moedas ............. recompensas por concluir tarefas
   4. Renderização .................... desenhar e atualizar as telas
   5. Semanas, dias e tarefas ......... exibir, editar, mover e concluir tarefas
   6. Modal de tarefa ................. abrir e fechar a janela de cadastro
   7. Modal de passos da tarefa ....... criar, editar e concluir etapas de uma tarefa
   8. Lojinha e inventário ............ cadastrar, resgatar e usar recompensas
   9. Pomodoro ........................ temporizador de foco e pausa
   10. Projetos e backup .............. criar projetos, semanas e exportar/importar dados
   11. Eventos da interface ........... conectar botões, campos e atalhos
   12. Inicialização ................. iniciar o app quando a página carregar

   IMPORTANTE:
   - Este arquivo controla o comportamento do site (JavaScript).
   - Os comentários explicam a responsabilidade de cada grupo.
   - A funcionalidade nova de passos por tarefa foi integrada ao código.
   ========================================================================== */

"use strict";

/* --------------------------------------------------------------------------
   1. CONFIGURAÇÃO E ESTADO
   -------------------------------------------------------------------------- */

const CONFIG = {
  STORAGE_KEY: "organizaplay_data_v1",
  XP_PER_LEVEL: 100,
  REWARDS_BY_PRIORITY: {
    baixa: { label: "Baixa", xp: 10, coins: 5 },
    media: { label: "Média", xp: 25, coins: 15 },
    alta:  { label: "Alta", xp: 50, coins: 30 }
  },
  POMODORO_FOCUS_SEC: 25 * 60,
  POMODORO_BREAK_SEC: 5 * 60,
  POMODORO_BONUS_COINS: 10,

  DAYS_OF_WEEK: [
    "Dia 1 - Segunda",
    "Dia 2 - Terça",
    "Dia 3 - Quarta",
    "Dia 4 - Quinta",
    "Dia 5 - Sexta",
    "Dia 6 - Sábado",
    "Dia 7 - Domingo"
  ]
};

function createSevenDays() {
  return CONFIG.DAYS_OF_WEEK.map(dayName => ({
    id: uid(),
    name: dayName,
    tasks: []
  }));
}

let state = loadState();
let draggedTaskInfo = null;
let stepsModalRef = null; // tarefa aberta no modal de passos

let pomoSeconds = CONFIG.POMODORO_FOCUS_SEC;
let pomoIsFocus = true;
let pomoInterval = null;

/* --------------------------------------------------------------------------
   2. PERSISTÊNCIA E UTILITÁRIOS
   -------------------------------------------------------------------------- */

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

function getDefaultState() {
  const projectId = uid();
  const weekId = uid();

  return {
    theme: "dark",
    xp: 0,
    coins: 20,
    activeProjectId: projectId,
    projects: [{
      id: projectId,
      name: "Projeto Game (Exemplo)",
      notes: "Ideias gerais:\n- Definir mecânica principal na Semana 1\n- Testar movimentação antes de decorar o mapa",
      weeks: [{
        id: weekId,
        name: "Semana 1 (Mapa e Base)",
        days: createSevenDays()
      }]
    }],
    shopItems: [
      {
        id: uid(),
        emoji: "🎮",
        name: "1 Hora de Jogo Livre",
        desc: "Jogar qualquer jogo sem culpa após cumprir as metas",
        cost: 30,
        type: "unlimited"
      },
      {
        id: uid(),
        emoji: "🍕",
        name: "Pedir um Lanche Especial",
        desc: "Vale uma pizza ou hambúrguer no fim de semana",
        cost: 150,
        type: "once"
      }
    ],
    inventory: []
  };
}

function normalizeState(data) {
  const fallback = getDefaultState();

  if (!data || !Array.isArray(data.projects)) {
    return fallback;
  }

  return {
    ...fallback,
    ...data,
    xp: Number.isFinite(Number(data.xp)) ? Math.max(0, Number(data.xp)) : 0,
    coins: Number.isFinite(Number(data.coins)) ? Math.max(0, Number(data.coins)) : 0,
    projects: data.projects.map(project => ({
      id: project.id || uid(),
      name: project.name || "Projeto sem nome",
      notes: project.notes || "",
      weeks: Array.isArray(project.weeks) ? project.weeks.map(week => ({
        id: week.id || uid(),
        name: week.name || "Semana sem nome",
        days: Array.isArray(week.days) && week.days.length
          ? week.days.map((day, index) => ({
              id: day && day.id || uid(),
              name: day && day.name || CONFIG.DAYS_OF_WEEK[index] || "Dia",
              tasks: day && Array.isArray(day.tasks) ? day.tasks : []
            }))
          : createSevenDays()
      })) : []
    })),
    shopItems: Array.isArray(data.shopItems) ? data.shopItems : fallback.shopItems,
    inventory: Array.isArray(data.inventory) ? data.inventory : []
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(CONFIG.STORAGE_KEY);
    return raw ? normalizeState(JSON.parse(raw)) : getDefaultState();
  } catch (error) {
    console.error("Erro ao carregar os dados salvos:", error);
    return getDefaultState();
  }
}

function saveState() {
  try {
    localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error("Não foi possível salvar os dados:", error);
    showToast("Não foi possível salvar os dados neste navegador.", "error");
  }
}

function $(id) {
  return document.getElementById(id);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function getActiveProject() {
  return state.projects.find(project => project.id === state.activeProjectId) || null;
}

function showToast(message, type = "") {
  const container = $("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast ${type}`.trim();
  toast.textContent = message;
  container.appendChild(toast);

  window.setTimeout(() => {
    toast.classList.add("hide");
    window.setTimeout(() => toast.remove(), 220);
  }, 3000);
}

/* --------------------------------------------------------------------------
   3. XP, NÍVEIS, MOEDAS E RECOMPENSAS
   -------------------------------------------------------------------------- */

function getLevelInfo() {
  const xp = Math.max(0, Number(state.xp) || 0);
  const level = Math.floor(xp / CONFIG.XP_PER_LEVEL) + 1;
  const currentLevelXp = xp % CONFIG.XP_PER_LEVEL;

  return {
    level,
    currentLevelXp,
    percent: Math.round((currentLevelXp / CONFIG.XP_PER_LEVEL) * 100)
  };
}

function applyTaskReward(priority, isCompleting) {
  const reward = CONFIG.REWARDS_BY_PRIORITY[priority] || CONFIG.REWARDS_BY_PRIORITY.media;
  const previousLevel = getLevelInfo().level;

  if (isCompleting) {
    state.xp += reward.xp;
    state.coins += reward.coins;
    showToast(`+${reward.xp} XP e +${reward.coins} moedas ganhas!`);

    const currentLevel = getLevelInfo().level;
    if (currentLevel > previousLevel) {
      showToast(`SUBIU DE NÍVEL! Agora você é Nível ${currentLevel}!`, "levelup");
    }
  } else {
    state.xp = Math.max(0, state.xp - reward.xp);
    state.coins = Math.max(0, state.coins - reward.coins);
    showToast(`Tarefa desmarcada: -${reward.xp} XP e -${reward.coins} moedas estornadas.`);
  }
}

function buyReward(rewardId) {
  const itemIndex = state.shopItems.findIndex(item => item.id === rewardId);
  if (itemIndex === -1) return;

  const item = state.shopItems[itemIndex];

  if (state.coins < item.cost) {
    showToast("Moedas insuficientes para resgatar esta recompensa!", "error");
    return;
  }

  state.coins -= item.cost;
  state.inventory.unshift({
    id: uid(),
    emoji: item.emoji,
    name: item.name,
    date: new Date().toLocaleDateString("pt-BR")
  });

  if (item.type === "once") {
    state.shopItems.splice(itemIndex, 1);
  }

  saveState();
  renderAll();
  showToast(`Resgatado: ${item.emoji} ${item.name}!`);
}

/* --------------------------------------------------------------------------
   4. RENDERIZAÇÃO DO CABEÇALHO E DA APLICAÇÃO
   -------------------------------------------------------------------------- */

function renderHeaderStats() {
  const { level, currentLevelXp, percent } = getLevelInfo();

  if ($("user-level")) $("user-level").textContent = level;
  if ($("xp-bar-fill")) $("xp-bar-fill").style.width = `${percent}%`;
  if ($("xp-text")) $("xp-text").textContent = `${currentLevelXp} / ${CONFIG.XP_PER_LEVEL} XP`;
  if ($("user-coins")) $("user-coins").textContent = state.coins;
  if ($("shop-coins-display")) $("shop-coins-display").textContent = state.coins;
}

function renderAll() {
  document.documentElement.setAttribute("data-theme", state.theme);

  const themeButton = $("btn-theme");
  if (themeButton) {
    themeButton.textContent = state.theme === "dark" ? "☀️" : "🌙";
  }

  renderHeaderStats();
  renderSidebar();
  renderWorkspace();
  renderShop();
  updatePomodoroDisplay();
}

function renderSidebar() {
  const list = $("project-list");
  if (!list) return;

  list.innerHTML = "";

  state.projects.forEach(project => {
    const item = document.createElement("li");
    item.className = `project-item${project.id === state.activeProjectId ? " active" : ""}`;
    item.textContent = `📁 ${project.name}`;
    item.title = project.name;

    item.addEventListener("click", () => {
      state.activeProjectId = project.id;
      saveState();
      renderAll();
    });

    list.appendChild(item);
  });
}

function renderWorkspace() {
  const project = getActiveProject();
  const emptyState = $("project-empty-state");
  const workspace = $("project-workspace");
  const weeksContainer = $("weeks-container");

  if (!project) {
    emptyState?.classList.remove("hidden");
    workspace?.classList.add("hidden");
    if (weeksContainer) weeksContainer.innerHTML = "";
    return;
  }

  emptyState?.classList.add("hidden");
  workspace?.classList.remove("hidden");

  const title = $("project-title");
  title.textContent = project.name;
  title.ondblclick = () => makeInlineEditable(title, project.name, newName => {
    project.name = newName;
    saveState();
    renderAll();
  });

  const notes = $("scratchpad-text");
  if (notes && document.activeElement !== notes) {
    notes.value = project.notes || "";
  }

  let totalTasks = 0;
  let completedTasks = 0;

  project.weeks.forEach(week => {
    week.days.forEach(day => {
      day.tasks.forEach(task => {
        totalTasks++;
        if (task.done) completedTasks++;
      });
    });
  });

  const projectPercent = totalTasks
    ? Math.round((completedTasks / totalTasks) * 100)
    : 0;

  $("project-progress-fill").style.width = `${projectPercent}%`;
  $("project-progress-text").textContent =
    `${projectPercent}% concluído (${completedTasks}/${totalTasks})`;

  renderWeeks(project, weeksContainer);
}

/* --------------------------------------------------------------------------
   5. SEMANAS, DIAS E TAREFAS
   -------------------------------------------------------------------------- */

function renderWeeks(project, container) {
  container.innerHTML = "";

  if (project.weeks.length === 0) {
    container.innerHTML = '<p class="empty-hint">Nenhuma semana/pasta criada ainda. Clique em “+ Nova Semana / Pasta” acima!</p>';
    return;
  }

  const searchQuery = $("search-input").value.toLowerCase().trim();
  const priorityFilter = $("filter-priority").value;
  const hideDone = $("filter-hide-done").checked;

  project.weeks.forEach(week => {
    const weekPanel = document.createElement("section");
    weekPanel.className = "week-panel";

    const weekTaskList = week.days.flatMap(day => day.tasks);
    const weekDone = weekTaskList.filter(task => task.done).length;
    const weekPercent = weekTaskList.length
      ? Math.round((weekDone / weekTaskList.length) * 100)
      : 0;

    weekPanel.innerHTML = `
      <header class="week-header">
        <input class="week-name-input" type="text" maxlength="60"
          value="${escapeHtml(week.name)}"
          placeholder="Dê um nome a esta semana..."
          aria-label="Nome da semana">
        <div class="week-actions">
          <span class="stat-sub">${weekPercent}% (${weekDone}/${weekTaskList.length})</span>
          <button class="btn btn-secondary btn-sm btn-dup-week" type="button">Duplicar</button>
          <button class="btn btn-danger btn-sm btn-del-week" type="button">Excluir</button>
        </div>
      </header>
      <div class="week-body"><div class="days-grid"></div></div>
    `;

    // Campo de nome da semana: salva ao sair do campo ou apertar Enter
    const weekNameInput = weekPanel.querySelector(".week-name-input");

    weekNameInput.addEventListener("change", () => {
      const newName = weekNameInput.value.trim();

      if (newName) {
        week.name = newName;
        weekNameInput.value = newName;
        saveState();
      } else {
        weekNameInput.value = week.name;
      }
    });

    weekNameInput.addEventListener("keydown", event => {
      if (event.key === "Enter") weekNameInput.blur();

      if (event.key === "Escape") {
        weekNameInput.value = week.name;
        weekNameInput.blur();
      }
    });

    weekPanel.querySelector(".btn-dup-week").addEventListener("click", () => {
      const copy = JSON.parse(JSON.stringify(week));
      copy.id = uid();
      copy.name = `${week.name} (Cópia)`;
      copy.days.forEach(day => {
        day.id = uid();
        day.tasks.forEach(task => {
          task.id = uid();
          task.done = false;

          if (Array.isArray(task.steps)) {
            task.steps.forEach(step => {
              step.id = uid();
              step.done = false;
            });
          }
        });
      });

      project.weeks.push(copy);
      saveState();
      renderWorkspace();
      showToast("Semana duplicada com sucesso!");
    });

    weekPanel.querySelector(".btn-del-week").addEventListener("click", () => {
      if (!confirm(`Excluir "${week.name}" e todas as suas tarefas?`)) return;

      project.weeks = project.weeks.filter(item => item.id !== week.id);
      saveState();
      renderWorkspace();
    });

    const daysGrid = weekPanel.querySelector(".days-grid");
    week.days.forEach(day => {
      daysGrid.appendChild(renderDay(project, week, day, searchQuery, priorityFilter, hideDone));
    });

    container.appendChild(weekPanel);
  });
}

function renderDay(project, week, day, searchQuery, priorityFilter, hideDone) {
  const card = document.createElement("article");
  card.className = "day-card";

  card.addEventListener("dragover", event => {
    event.preventDefault();
    card.classList.add("drag-over");
  });

  card.addEventListener("dragleave", () => card.classList.remove("drag-over"));

  card.addEventListener("drop", event => {
    event.preventDefault();
    card.classList.remove("drag-over");
    if (!draggedTaskInfo) return;

    moveTask(
      draggedTaskInfo.weekId,
      draggedTaskInfo.dayId,
      draggedTaskInfo.taskId,
      week.id,
      day.id
    );
    draggedTaskInfo = null;
  });

  const completed = day.tasks.filter(task => task.done).length;

  card.innerHTML = `
    <header class="day-header">
      <span class="day-name">${escapeHtml(day.name)}</span>
      <span class="stat-sub">${completed}/${day.tasks.length}</span>
    </header>
    <div class="task-list"></div>
    <button class="btn-add-task" type="button">+ Adicionar Tarefa</button>
  `;

  const dayName = card.querySelector(".day-name");
  dayName.ondblclick = () => makeInlineEditable(dayName, day.name, newName => {
    day.name = newName;
    saveState();
    renderWorkspace();
  });

  card.querySelector(".btn-add-task").addEventListener("click", () => {
    openTaskModal(week.id, day.id);
  });

  const taskList = card.querySelector(".task-list");

  day.tasks.forEach(task => {
    if (hideDone && task.done) return;
    if (priorityFilter !== "all" && task.priority !== priorityFilter) return;

    const matchesSearch =
      !searchQuery ||
      task.title.toLowerCase().includes(searchQuery) ||
      (task.tag || "").toLowerCase().includes(searchQuery) ||
      (task.notes || "").toLowerCase().includes(searchQuery) ||
      (Array.isArray(task.steps) &&
        task.steps.some(step =>
          step && typeof step.text === "string" &&
          step.text.toLowerCase().includes(searchQuery)
        ));

    if (!matchesSearch) return;

    taskList.appendChild(renderTask(task, week, day));
  });

  return card;
}


function renderTask(task, week, day) {
  const priority = CONFIG.REWARDS_BY_PRIORITY[task.priority] || CONFIG.REWARDS_BY_PRIORITY.media;
  const element = document.createElement("div");
  const steps = Array.isArray(task.steps) ? task.steps : [];
  const stepsDone = steps.filter(step => step.done).length;

  element.className = `task-item prio-${task.priority}${task.done ? " done" : ""}`;
  element.draggable = true;

  element.addEventListener("dragstart", () => {
    draggedTaskInfo = { weekId: week.id, dayId: day.id, taskId: task.id };
    element.classList.add("dragging");
  });

  element.addEventListener("dragend", () => {
    element.classList.remove("dragging");
  });

  element.innerHTML = `
    <input class="task-checkbox" type="checkbox" ${task.done ? "checked" : ""} aria-label="Concluir tarefa">
    <div class="task-content">
      <span class="task-title">${escapeHtml(task.title)}</span>
      ${task.notes ? `<p class="task-notes">${escapeHtml(task.notes)}</p>` : ""}
      <div class="task-meta">
        <span class="badge badge-${task.priority}">${priority.label} (+${priority.coins}🪙)</span>
        ${task.tag ? `<span class="tag">#${escapeHtml(task.tag)}</span>` : ""}
        ${steps.length ? `<span class="steps-count${stepsDone === steps.length ? " complete" : ""}" title="Passos concluídos">📋 ${stepsDone}/${steps.length}</span>` : ""}
      </div>
    </div>
    <div class="task-actions">
      <button class="btn-icon btn-del-task" type="button" title="Excluir tarefa">✖</button>
    </div>
  `;

  element.querySelector(".task-checkbox").addEventListener("change", event => {
    task.done = event.target.checked;
    applyTaskReward(task.priority, task.done);
    saveState();
    renderHeaderStats();
    renderWorkspace();
  });

  // Clicar na tarefa abre os passos (o título também é editável lá dentro)
  element.title = "Clique para abrir os passos desta tarefa";
  element.addEventListener("click", event => {
    if (event.target.closest(".task-checkbox, .task-actions")) return;
    openStepsModal(week.id, day.id, task.id);
  });

  element.querySelector(".btn-del-task").addEventListener("click", () => {
    if (task.done) {
      const reward = CONFIG.REWARDS_BY_PRIORITY[task.priority] || CONFIG.REWARDS_BY_PRIORITY.media;
      state.xp = Math.max(0, state.xp - reward.xp);
      state.coins = Math.max(0, state.coins - reward.coins);
    }

    day.tasks = day.tasks.filter(item => item.id !== task.id);
    saveState();
    renderAll();
  });

  return element;
}

function moveTask(fromWeekId, fromDayId, taskId, toWeekId, toDayId) {
  const project = getActiveProject();
  if (!project) return;

  const fromWeek = project.weeks.find(week => week.id === fromWeekId);
  const fromDay = fromWeek?.days.find(day => day.id === fromDayId);
  const taskIndex = fromDay ? fromDay.tasks.findIndex(task => task.id === taskId) : -1;

  if (taskIndex < 0) return;

  const toWeek = project.weeks.find(week => week.id === toWeekId);
  const toDay = toWeek?.days.find(day => day.id === toDayId);
  if (!toDay) return;

  const [task] = fromDay.tasks.splice(taskIndex, 1);
  toDay.tasks.push(task);

  saveState();
  renderWorkspace();
}

function makeInlineEditable(element, currentValue, onSave) {
  const input = document.createElement("input");
  input.type = "text";
  input.value = currentValue;
  input.className = "inline-edit";

  let finished = false;

  const finish = shouldSave => {
    if (finished) return;
    finished = true;
    const value = input.value.trim();
    onSave(shouldSave && value ? value : currentValue);
  };

  element.replaceWith(input);
  input.focus();
  input.select();

  input.addEventListener("blur", () => finish(true));
  input.addEventListener("keydown", event => {
    if (event.key === "Enter") finish(true);
    if (event.key === "Escape") finish(false);
  });
}

/* --------------------------------------------------------------------------
   6. MODAL DE TAREFA
   -------------------------------------------------------------------------- */

function openTaskModal(weekId, dayId) {
  $("modal-week-id").value = weekId;
  $("modal-day-id").value = dayId;
  $("task-title-input").value = "";
  $("task-tag-input").value = "";
  $("task-notes-input").value = "";
  $("task-priority-input").value = "media";
  $("task-modal").classList.remove("hidden");
  $("task-title-input").focus();
}

function closeTaskModal() {
  $("task-modal").classList.add("hidden");
}

/* --------------------------------------------------------------------------
   MODAL DE PASSOS DA TAREFA
   Cada tarefa pode ter uma lista de passos: task.steps = [{ id, text, done }]
   -------------------------------------------------------------------------- */

function getStepsTask() {
  if (!stepsModalRef) return null;

  const project = getActiveProject();
  const week = project?.weeks.find(item => item.id === stepsModalRef.weekId);
  const day = week?.days.find(item => item.id === stepsModalRef.dayId);
  const task = day?.tasks.find(item => item.id === stepsModalRef.taskId);

  if (task && !Array.isArray(task.steps)) task.steps = [];
  return task || null;
}

function openStepsModal(weekId, dayId, taskId) {
  stepsModalRef = { weekId, dayId, taskId };

  const task = getStepsTask();
  if (!task) {
    stepsModalRef = null;
    return;
  }

  const priority = CONFIG.REWARDS_BY_PRIORITY[task.priority] || CONFIG.REWARDS_BY_PRIORITY.media;

  $("steps-task-title").value = task.title;
  $("steps-task-meta").innerHTML = `
    <span class="badge badge-${task.priority}">${priority.label} (+${priority.coins}🪙)</span>
    ${task.tag ? `<span class="tag">#${escapeHtml(task.tag)}</span>` : ""}
  `;

  const notes = $("steps-task-notes");
  notes.textContent = task.notes || "";
  notes.classList.toggle("hidden", !task.notes);

  $("step-input").value = "";
  renderSteps();
  $("steps-modal").classList.remove("hidden");
  $("step-input").focus();
}

// Salva o título da tarefa editado dentro do modal
function commitStepsTitle() {
  const task = getStepsTask();
  if (!task) return;

  const input = $("steps-task-title");
  const newTitle = input.value.trim();

  if (newTitle && newTitle !== task.title) {
    task.title = newTitle;
    saveState();
    renderWorkspace();
  } else {
    input.value = task.title;
  }
}

function closeStepsModal() {
  commitStepsTitle();
  $("steps-modal").classList.add("hidden");
  stepsModalRef = null;
}

function renderSteps() {
  const task = getStepsTask();
  if (!task) return;

  const list = $("steps-list");
  list.innerHTML = "";

  if (task.steps.length === 0) {
    list.innerHTML = '<li class="empty-hint">Nenhum passo ainda. Escreva abaixo o primeiro passo para realizar esta tarefa.</li>';
  }

  task.steps.forEach(step => {
    const item = document.createElement("li");
    item.className = `step-item${step.done ? " done" : ""}`;

    item.innerHTML = `
      <input class="step-checkbox" type="checkbox" ${step.done ? "checked" : ""} aria-label="Concluir passo">
      <span class="step-text" title="Duplo clique para editar">${escapeHtml(step.text)}</span>
      <button class="btn-icon btn-del-step" type="button" title="Remover passo">✖</button>
    `;

    item.querySelector(".step-checkbox").addEventListener("change", event => {
      step.done = event.target.checked;
      saveState();
      renderSteps();
      renderWorkspace();
    });

    const stepText = item.querySelector(".step-text");
    stepText.ondblclick = () => makeInlineEditable(stepText, step.text, newText => {
      step.text = newText;
      saveState();
      renderSteps();
      renderWorkspace();
    });

    item.querySelector(".btn-del-step").addEventListener("click", () => {
      task.steps = task.steps.filter(item => item.id !== step.id);
      saveState();
      renderSteps();
      renderWorkspace();
    });

    list.appendChild(item);
  });

  const total = task.steps.length;
  const done = task.steps.filter(step => step.done).length;
  const percent = total ? Math.round((done / total) * 100) : 0;

  $("steps-progress-fill").style.width = `${percent}%`;
  $("steps-progress-text").textContent = `${done}/${total} passos`;
}

function handleNewStepSubmit(event) {
  event.preventDefault();

  const task = getStepsTask();
  if (!task) return;

  const input = $("step-input");
  const text = input.value.trim();
  if (!text) return;

  task.steps.push({ id: uid(), text, done: false });
  input.value = "";

  saveState();
  renderSteps();
  renderWorkspace();
  input.focus();
}

/* --------------------------------------------------------------------------
   7. LOJINHA E INVENTÁRIO
   -------------------------------------------------------------------------- */

function renderShop() {
  const grid = $("shop-items-grid");
  const inventoryList = $("inventory-list");
  if (!grid || !inventoryList) return;

  grid.innerHTML = "";

  if (state.shopItems.length === 0) {
    grid.innerHTML = '<p class="empty-hint">Nenhuma recompensa cadastrada. Crie uma acima!</p>';
  } else {
    state.shopItems.forEach(item => {
      const canAfford = state.coins >= item.cost;
      const card = document.createElement("article");
      card.className = `reward-card${canAfford ? "" : " locked"}`;

      card.innerHTML = `
        <span class="badge">${item.type === "once" ? "Uso Único" : "Ilimitada"}</span>
        <span class="reward-emoji">${escapeHtml(item.emoji)}</span>
        <strong class="reward-name">${escapeHtml(item.name)}</strong>
        <p class="reward-desc">${escapeHtml(item.desc || "")}</p>
        <span class="reward-cost">🪙 ${item.cost}</span>
        <button class="btn ${canAfford ? "btn-primary" : "btn-secondary"} btn-buy"
          type="button" ${canAfford ? "" : "disabled"}>Resgatar</button>
        <button class="btn-icon btn-del-reward" type="button" title="Excluir recompensa">✖</button>
      `;

      card.querySelector(".btn-buy").addEventListener("click", () => buyReward(item.id));
      card.querySelector(".btn-del-reward").addEventListener("click", () => {
        if (!confirm(`Excluir a recompensa "${item.name}"?`)) return;
        state.shopItems = state.shopItems.filter(reward => reward.id !== item.id);
        saveState();
        renderShop();
      });

      grid.appendChild(card);
    });
  }

  inventoryList.innerHTML = "";

  if (state.inventory.length === 0) {
    inventoryList.innerHTML = '<p class="empty-hint">Você ainda não resgatou nenhuma recompensa.</p>';
  } else {
    state.inventory.forEach(item => {
      const row = document.createElement("div");
      row.className = "inventory-item";
      row.innerHTML = `
        <span>${escapeHtml(item.emoji)}</span>
        <span class="inventory-name">${escapeHtml(item.name)}</span>
        <span class="inventory-date">${escapeHtml(item.date)}</span>
        <button class="btn btn-secondary btn-sm btn-use-inv" type="button">Usar</button>
      `;

      row.querySelector(".btn-use-inv").addEventListener("click", () => {
        state.inventory = state.inventory.filter(entry => entry.id !== item.id);
        saveState();
        renderShop();
        showToast("Recompensa marcada como utilizada!");
      });

      inventoryList.appendChild(row);
    });
  }

  renderHeaderStats();
}


/* --------------------------------------------------------------------------
   8. POMODORO — TEMPORIZADOR DE FOCO
   -------------------------------------------------------------------------- */

function updatePomodoroDisplay() {
  const minutes = String(Math.floor(pomoSeconds / 60)).padStart(2, "0");
  const seconds = String(pomoSeconds % 60).padStart(2, "0");

  if ($("pomo-timer")) {
    $("pomo-timer").textContent = `${minutes}:${seconds}`;
  }

  if ($("pomo-mode")) {
    $("pomo-mode").textContent = pomoIsFocus ? "Foco" : "Pausa";
  }

  const box = document.querySelector(".pomodoro-box");

  if (box) {
    box.classList.toggle("running", Boolean(pomoInterval));
    box.classList.toggle("break", !pomoIsFocus);
  }
}

function togglePomodoro() {
  const button = $("pomo-toggle");
  if (!button) return;

  if (pomoInterval) {
    clearInterval(pomoInterval);
    pomoInterval = null;
    button.textContent = "▶️";
    updatePomodoroDisplay();
    return;
  }

  button.textContent = "⏸️";

  pomoInterval = window.setInterval(() => {
    pomoSeconds--;

    if (pomoSeconds <= 0) {
      clearInterval(pomoInterval);
      pomoInterval = null;
      button.textContent = "▶️";

      if (pomoIsFocus) {
        state.coins += CONFIG.POMODORO_BONUS_COINS;
        saveState();
        renderHeaderStats();

        showToast(
          `Ciclo de foco concluído! +${CONFIG.POMODORO_BONUS_COINS} moedas de bônus!`
        );

        pomoIsFocus = false;
        pomoSeconds = CONFIG.POMODORO_BREAK_SEC;
      } else {
        showToast("Pausa encerrada! Hora de voltar ao foco.");
        pomoIsFocus = true;
        pomoSeconds = CONFIG.POMODORO_FOCUS_SEC;
      }
    }

    updatePomodoroDisplay();
  }, 1000);

  updatePomodoroDisplay();
}

function resetPomodoro() {
  clearInterval(pomoInterval);
  pomoInterval = null;
  pomoIsFocus = true;
  pomoSeconds = CONFIG.POMODORO_FOCUS_SEC;

  if ($("pomo-toggle")) {
    $("pomo-toggle").textContent = "▶️";
  }

  updatePomodoroDisplay();
}

/* --------------------------------------------------------------------------
   9. PROJETOS, SEMANAS E BACKUP
   -------------------------------------------------------------------------- */

function createProject() {
  const name = prompt("Nome do novo projeto (ex: Meu Jogo Roblox):");
  if (!name?.trim()) return;

  const project = {
    id: uid(),
    name: name.trim(),
    notes: "",
    weeks: []
  };

  state.projects.push(project);
  state.activeProjectId = project.id;

  saveState();
  renderAll();
}

function deleteActiveProject() {
  const project = getActiveProject();
  if (!project) return;

  if (!confirm(`Tem certeza que deseja excluir o projeto "${project.name}"?`)) {
    return;
  }

  state.projects = state.projects.filter(item => item.id !== project.id);
  state.activeProjectId = state.projects[0]?.id || null;

  saveState();
  renderAll();
}

function createWeek() {
  const project = getActiveProject();
  if (!project) return;

  project.weeks.push({
    id: uid(),
    name: `Semana ${project.weeks.length + 1}`,
    days: createSevenDays()
  });

  saveState();
  renderWorkspace();

  // Leva direto para o campo de nome da semana recém-criada
  const inputs = document.querySelectorAll(".week-name-input");
  const lastInput = inputs[inputs.length - 1];

  if (lastInput) {
    lastInput.scrollIntoView({ behavior: "smooth", block: "center" });
    lastInput.focus();
    lastInput.select();
  }
}

function handleNewTaskSubmit(event) {
  event.preventDefault();

  const project = getActiveProject();
  if (!project) return;

  const weekId = $("modal-week-id").value;
  const dayId = $("modal-day-id").value;
  const title = $("task-title-input").value.trim();

  const week = project.weeks.find(item => item.id === weekId);
  const day = week?.days.find(item => item.id === dayId);

  if (!day || !title) return;

  day.tasks.push({
    id: uid(),
    title,
    notes: $("task-notes-input").value.trim(),
    priority: $("task-priority-input").value,
    tag: $("task-tag-input").value.trim(),
    done: false
  });

  saveState();
  closeTaskModal();
  renderWorkspace();
}

function handleNewRewardSubmit(event) {
  event.preventDefault();

  const name = $("reward-name").value.trim();
  if (!name) return;

  state.shopItems.push({
    id: uid(),
    emoji: $("reward-emoji").value.trim() || "🎁",
    name,
    cost: Math.max(1, parseInt($("reward-cost").value, 10) || 10),
    type: $("reward-type").value,
    desc: $("reward-desc").value.trim()
  });

  saveState();
  renderShop();

  $("reward-name").value = "";
  $("reward-desc").value = "";

  showToast("Recompensa adicionada à lojinha!");
}

function exportBackup() {
  const blob = new Blob(
    [JSON.stringify(state, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `backup-organizaplay-${new Date().toISOString().slice(0, 10)}.json`;

  link.click();
  URL.revokeObjectURL(url);

  showToast("Backup exportado!");
}

function importBackup(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();

  reader.onload = loadEvent => {
    try {
      const imported = JSON.parse(loadEvent.target.result);

      if (!imported || !Array.isArray(imported.projects)) {
        throw new Error("Formato de backup inválido.");
      }

      state = normalizeState(imported);

      if (!state.projects.some(project => project.id === state.activeProjectId)) {
        state.activeProjectId = state.projects[0]?.id || null;
      }

      saveState();
      renderAll();

      showToast("Backup restaurado com sucesso!");
    } catch (error) {
      console.error("Erro ao importar backup:", error);
      showToast("Arquivo JSON inválido ou incompatível.", "error");
    } finally {
      event.target.value = "";
    }
  };

  reader.readAsText(file);
}

/* --------------------------------------------------------------------------
   10. EVENTOS DA INTERFACE
   -------------------------------------------------------------------------- */

function bindEvents() {
  document.querySelectorAll(".tab-btn").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach(tab => {
        tab.classList.remove("active");
      });

      button.classList.add("active");

      const tab = button.dataset.tab;

      $("view-planner").classList.toggle("hidden", tab !== "planner");
      $("view-shop").classList.toggle("hidden", tab !== "shop");
    });
  });

  $("btn-theme").addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    saveState();
    renderAll();
  });

  $("btn-new-project").addEventListener("click", createProject);
  $("btn-delete-project").addEventListener("click", deleteActiveProject);
  $("btn-new-week").addEventListener("click", createWeek);

  $("form-new-task").addEventListener("submit", handleNewTaskSubmit);
  $("btn-close-task-modal").addEventListener("click", closeTaskModal);
  $("btn-cancel-task").addEventListener("click", closeTaskModal);

  $("search-input").addEventListener("input", renderWorkspace);
  $("filter-priority").addEventListener("change", renderWorkspace);
  $("filter-hide-done").addEventListener("change", renderWorkspace);

  $("btn-toggle-notes").addEventListener("click", () => {
    $("scratchpad-drawer").classList.toggle("hidden");
  });

  $("btn-close-notes").addEventListener("click", () => {
    $("scratchpad-drawer").classList.add("hidden");
  });

  $("scratchpad-text").addEventListener("input", event => {
    const project = getActiveProject();
    if (!project) return;

    project.notes = event.target.value;
    saveState();
  });

  $("form-new-reward").addEventListener("submit", handleNewRewardSubmit);
  $("btn-export").addEventListener("click", exportBackup);
  $("input-import").addEventListener("change", importBackup);

  $("pomo-toggle").addEventListener("click", togglePomodoro);
  $("pomo-reset").addEventListener("click", resetPomodoro);

  $("task-modal").addEventListener("click", event => {
    if (event.target === $("task-modal")) {
      closeTaskModal();
    }
  });

  // Modal de passos da tarefa
  $("form-new-step").addEventListener("submit", handleNewStepSubmit);
  $("btn-close-steps-modal").addEventListener("click", closeStepsModal);
  $("steps-task-title").addEventListener("change", commitStepsTitle);

  $("steps-task-title").addEventListener("keydown", event => {
    if (event.key === "Enter") event.target.blur();
  });

  $("steps-modal").addEventListener("click", event => {
    if (event.target === $("steps-modal")) {
      closeStepsModal();
    }
  });

  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;

    // Esc dentro de uma edição de texto só cancela a edição
    if (event.target.classList && event.target.classList.contains("inline-edit")) return;

    if (!$("task-modal").classList.contains("hidden")) closeTaskModal();
    if (!$("steps-modal").classList.contains("hidden")) closeStepsModal();
  });
}

/* --------------------------------------------------------------------------
   11. INICIALIZAÇÃO
   -------------------------------------------------------------------------- */

document.addEventListener("DOMContentLoaded", () => {
  bindEvents();
  renderAll();
});