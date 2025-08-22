// ======= Global State Management =======
const MAX_EDITS = 3; // per-task edit limit
let currentUser = "";
let currentBoard = null;
let currentFolder = null;
let currentView = "boards"; // boards, folders, tasks
let allUserData = {};
let isEditingTask = false;
let currentTaskId = null;

// Bootstrap Modal instance
let taskModal = null;

// ======= Initialization =======
document.addEventListener('DOMContentLoaded', function () {
  // Bootstrap modal
  const taskModalElement = document.getElementById('taskModal');
  if (taskModalElement) taskModal = new bootstrap.Modal(taskModalElement);

  // Restore login
  const savedUser = localStorage.getItem('currentUser');
  if (savedUser) {
    currentUser = savedUser;
    loadUserData();
    if (allUserData[currentUser]) showDashboard();
  }

  // Enter shortcuts
  const usernameEl = document.getElementById('username');
  usernameEl?.addEventListener('keypress', e => e.key === 'Enter' && login());

  const boardNameEl = document.getElementById('boardName');
  boardNameEl?.addEventListener('keypress', e => e.key === 'Enter' && addBoard());

  const folderNameEl = document.getElementById('folderName');
  folderNameEl?.addEventListener('keypress', e => e.key === 'Enter' && addFolder());

  // Wire Global Search UI
  wireGlobalSearchUI();
});

// ======= Data Loading =======
function loadUserData() {
  try {
    allUserData = JSON.parse(localStorage.getItem('usersData')) || {};
    if (!allUserData[currentUser]) {
      allUserData[currentUser] = { boards: [] };
      saveUserData();
    }
  } catch (e) {
    console.error('Error loading user data:', e);
    allUserData = {};
  }
}
function saveUserData() {
  localStorage.setItem('usersData', JSON.stringify(allUserData));
}

// ======= Toast Function (Pro) =======
function showToast(message, type = "success", opts = {}) {
  // opts: { title?: string, duration?: number }
  const { title, duration = 2600 } = opts;

  // Ensure container exists
  let container = document.getElementById("toastContainer");
  if (!container) {
    container = document.createElement("div");
    container.id = "toastContainer";
    document.body.appendChild(container);
  }

  // Map type -> classes/icons
  const map = {
    success: { cls: "is-success", icon: "fa-check-circle",   title: "Success" },
    info:    { cls: "is-info",    icon: "fa-info-circle",    title: "Info" },
    warning: { cls: "is-warning", icon: "fa-exclamation-triangle", title: "Warning" },
    error:   { cls: "is-error",   icon: "fa-exclamation-circle",   title: "Error" },
  };
  const meta = map[type] || map.success;

  // Create toast
  const toast = document.createElement("div");
  toast.className = `pro-toast ${meta.cls}`;
  toast.style.setProperty("--duration", `${duration}ms`);
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  toast.style.position = "relative";

  const heading = escapeHtml(title ?? meta.title);
  const body = escapeHtml(message);

  toast.innerHTML = `
    <i class="icon fas ${meta.icon}"></i>
    <div class="content">
      <div class="title">${heading}</div>
      <div class="message">${body}</div>
    </div>
    <button class="close-btn" aria-label="Close">&times;</button>
    <div class="progress"></div>
  `;

  // Close handler (with nice exit)
  const removeToast = () => {
    toast.style.animation = "toast-out 160ms ease-in forwards";
    setTimeout(() => toast.remove(), 170);
  };
  toast.querySelector(".close-btn").addEventListener("click", removeToast);

  // Auto-dismiss with pause on hover
  let timer = setTimeout(removeToast, duration);
  toast.addEventListener("mouseenter", () => clearTimeout(timer));
  toast.addEventListener("mouseleave", () => {
    clearTimeout(timer);
    timer = setTimeout(removeToast, 900);
  });

  // Add to DOM (top-middle stack)
  container.appendChild(toast);
}

// ======= LOGIN / LOGOUT =======
function login() {
  const username = document.getElementById("username").value.trim();
  if (!username) return showToast("Please enter a username", "error");

  currentUser = username;
  loadUserData();
  if (!allUserData[currentUser]) {
    allUserData[currentUser] = { boards: [] };
    saveUserData();
  }
  localStorage.setItem("currentUser", currentUser);
  showDashboard();
}
function logout() {
  currentUser = "";
  currentBoard = null;
  currentFolder = null;
  currentView = "boards";
  localStorage.removeItem("currentUser");

  document.getElementById("dashboardPage").classList.add("d-none");
  document.getElementById("loginPage").classList.remove("d-none");
  document.getElementById("username").value = "";

  showToast("Successfully logged out", "info");
}
function showDashboard() {
  document.getElementById("welcomeText").innerText = `Welcome, ${currentUser}`;
  document.getElementById("loginPage").classList.add("d-none");
  document.getElementById("dashboardPage").classList.remove("d-none");
  showToast(`Welcome back, ${currentUser}!`, "info");
  showBoardsView();
}

// ======= VIEW MANAGEMENT =======
function showBoardsView() {
  currentView = "boards";
  currentBoard = null;
  currentFolder = null;

  document.getElementById("currentViewCrumb").textContent = "All Boards";
  document.getElementById("currentBoardCrumb").style.display = "none";

  document.getElementById("boardsView").style.display = "block";
  document.getElementById("foldersView").style.display = "none";
  document.getElementById("tasksView").style.display = "none";

  renderBoards();
}
function showFoldersView(board) {
  currentView = "folders";
  currentBoard = board;
  currentFolder = null;

  document.getElementById("currentViewCrumb").textContent = "Folders";
  document.getElementById("currentBoardCrumb").style.display = "inline";
  document.getElementById("currentBoardLink").textContent = board.name;
  document.getElementById("currentBoardLink").onclick = () => showFoldersView(board);

  document.getElementById("boardsView").style.display = "none";
  document.getElementById("foldersView").style.display = "block";
  document.getElementById("tasksView").style.display = "none";

  renderFolders();
}
function showTasksView(folder) {
  currentView = "tasks";
  currentFolder = folder;

  document.getElementById("currentViewCrumb").textContent = folder.name;

  document.getElementById("boardsView").style.display = "none";
  document.getElementById("foldersView").style.display = "none";
  document.getElementById("tasksView").style.display = "block";

  renderTasks();
}

// ======= BOARD FUNCTIONS =======
function addBoard() {
  const name = document.getElementById("boardName").value.trim();
  if (!name) return showToast("Please enter a board name", "error");

  const newBoard = { id: Date.now(), name, folders: [], createdAt: new Date().toISOString() };
  allUserData[currentUser].boards.push(newBoard);
  saveUserData();
  document.getElementById("boardName").value = "";
  renderBoards();
  showToast(`Board "${name}" created successfully!`);
}
function deleteBoard(boardId) {
  const board = allUserData[currentUser].boards.find(b => b.id === boardId);
  if (!board) return;
  allUserData[currentUser].boards = allUserData[currentUser].boards.filter(b => b.id !== boardId);
  saveUserData();
  renderBoards();
  showToast(`Board "${board.name}" deleted successfully!`);
}
function renderBoards() {
  const container = document.getElementById("boardsContainer");

  if (!allUserData[currentUser] || allUserData[currentUser].boards.length === 0) {
    container.innerHTML = `
      <div class="col-12">
        <div class="empty-state">
          <i class="fas fa-clipboard-list"></i>
          <h5>No boards yet</h5>
          <p>Create your first board to get started with organizing your tasks</p>
        </div>
      </div>`;
    return;
  }

  container.innerHTML = "";
  allUserData[currentUser].boards.forEach(board => {
    const boardElement = document.createElement("div");
    boardElement.className = "board-container";
    boardElement.innerHTML = `
      <div class="board fade-in" onclick="showFoldersView(${JSON.stringify(board).replace(/"/g, '&quot;')})">
        <div class="board-header">
          <h5 class="board-title"><span><i class="fas fa-clipboard-list me-2"></i>${escapeHtml(board.name)}</span></h5>
        </div>
        <div class="board-body">
          <div class="board-stats">
            <div class="stat-item"><i class="fas fa-folder me-1"></i><span>${board.folders.length} folders</span></div>
            <div class="stat-item"><i class="fas fa-tasks me-1"></i><span>${getTotalTasks(board)} tasks</span></div>
          </div>
          <div class="board-action"><small class="text-muted">Click to view folders</small></div>
          <button class="delete-btn" onclick="event.stopPropagation(); deleteBoard(${board.id})" title="Delete Board">
            <i class="fas fa-trash me-1"></i>Delete
          </button>
        </div>
      </div>`;
    container.appendChild(boardElement);
  });
}
function getTotalTasks(board) {
  return board.folders.reduce((total, folder) => total + folder.tasks.length, 0);
}

// ======= FOLDER FUNCTIONS =======
function addFolder() {
  if (!currentBoard) return;

  const name = document.getElementById("folderName").value.trim();
  if (!name) return showToast("Please enter a folder name", "error");

  const newFolder = { id: Date.now(), name, tasks: [], createdAt: new Date().toISOString() };
  const bIdx = allUserData[currentUser].boards.findIndex(b => b.id === currentBoard.id);
  allUserData[currentUser].boards[bIdx].folders.push(newFolder);
  saveUserData();

  currentBoard = allUserData[currentUser].boards.find(b => b.id === currentBoard.id);
  document.getElementById("folderName").value = "";
  renderFolders();
  showToast(`Folder "${name}" added successfully!`);
}
function deleteFolder(folderId) {
  if (!currentBoard) return;

  const folder = currentBoard.folders.find(f => f.id === folderId);
  if (!folder) return;

  const bIdx = allUserData[currentUser].boards.findIndex(b => b.id === currentBoard.id);
  allUserData[currentUser].boards[bIdx].folders =
    allUserData[currentUser].boards[bIdx].folders.filter(f => f.id !== folderId);
  saveUserData();

  currentBoard = allUserData[currentUser].boards.find(b => b.id === currentBoard.id);
  renderFolders();
  showToast(`Folder "${folder.name}" deleted successfully!`);
}
function renderFolders() {
  const container = document.getElementById("foldersContainer");

  if (!currentBoard || currentBoard.folders.length === 0) {
    container.innerHTML = `
      <div class="col-12">
        <div class="empty-state">
          <i class="fas fa-folder-open"></i>
          <h5>No folders yet</h5>
          <p>Add a folder to organize your tasks</p>
        </div>
      </div>`;
    return;
  }

  container.innerHTML = "";
  currentBoard.folders.forEach(folder => {
    const folderElement = document.createElement("div");
    folderElement.className = "board-container";
    folderElement.innerHTML = `
      <div class="board fade-in" onclick="showTasksView(${JSON.stringify(folder).replace(/"/g, '&quot;')})">
        <div class="board-header" style="background: linear-gradient(135deg, #00c2e0 0%, #0099b3 100%);">
          <h5 class="board-title"><span><i class="fas fa-folder me-2"></i>${escapeHtml(folder.name)}</span></h5>
        </div>
        <div class="board-body">
          <div class="board-stats">
            <div class="stat-item"><i class="fas fa-tasks me-1"></i><span>${folder.tasks.length} tasks</span></div>
            <div class="stat-item"><i class="fas fa-check-circle me-1"></i><span>${getCompletedTasks(folder)} completed</span></div>
          </div>
          <div class="board-action"><small class="text-muted">Click to view tasks</small></div>
          <button class="delete-btn" onclick="event.stopPropagation(); deleteFolder(${folder.id})" title="Delete Folder">
            <i class="fas fa-trash me-1"></i>Delete
          </button>
        </div>
      </div>`;
    container.appendChild(folderElement);
  });
}
function getCompletedTasks(folder) {
  return folder.tasks.filter(t => t.status === 'completed').length;
}

// ======= TASK FUNCTIONS =======
function openTaskModal(taskId = null) {
  if (!currentFolder) return;

  isEditingTask = taskId !== null;
  currentTaskId = taskId;

  // block if edit limit reached
  if (isEditingTask) {
    const existing = currentFolder.tasks.find(t => t.id === taskId);
    const edits = existing?.editCount || 0;
    if (edits >= MAX_EDITS) {
      showToast(`Edit limit reached (${MAX_EDITS}).`, "warning");
      return;
    }
  }

  document.getElementById('taskModalTitle').innerHTML = `
    <i class="fas fa-tasks me-2"></i>${isEditingTask ? 'Edit Task' : 'Add Task'}
  `;

  let task = { name: "", desc: "", priority: "Low", start: "", end: "", status: "pending" };
  if (isEditingTask) task = currentFolder.tasks.find(t => t.id === taskId) || task;

  document.getElementById('taskNameModal').value = task.name || "";
  document.getElementById('taskDescModal').value = task.desc || "";
  document.getElementById('taskPriorityModal').value = task.priority || "Low";
  document.getElementById('taskStartModal').value = task.start || "";
  document.getElementById('taskEndModal').value = task.end || "";

  taskModal.show();
}

function saveTaskFromModal() {
  if (!currentFolder || !currentBoard) return;

  const name = document.getElementById('taskNameModal').value.trim();
  const desc = document.getElementById('taskDescModal').value.trim();
  const priority = document.getElementById('taskPriorityModal').value;
  const start = document.getElementById('taskStartModal').value;
  const end = document.getElementById('taskEndModal').value;

  if (!name) return showToast("Task name is required", "error");
  if (!start || !end) return showToast("Both start and end dates are required", "error");
  if (new Date(start) > new Date(end)) return showToast("Start date cannot be later than end date", "error");

  const taskData = { name, desc, priority, start, end, status: "pending" };

  const bIdx = allUserData[currentUser].boards.findIndex(b => b.id === currentBoard.id);
  const fIdx = allUserData[currentUser].boards[bIdx].folders.findIndex(f => f.id === currentFolder.id);

  if (isEditingTask) {
    const tIdx = allUserData[currentUser].boards[bIdx].folders[fIdx].tasks.findIndex(t => t.id === currentTaskId);
    const oldTask = allUserData[currentUser].boards[bIdx].folders[fIdx].tasks[tIdx];
    const newCount = (oldTask.editCount || 0) + 1;

    allUserData[currentUser].boards[bIdx].folders[fIdx].tasks[tIdx] = {
      ...oldTask, ...taskData, editCount: newCount
    };

    const left = Math.max(0, MAX_EDITS - newCount);
    showToast(
      left > 0 ? `Task "${name}" updated! (${left} edits left)` :
                 `Task "${name}" updated! Edit limit reached`,
      left ? "success" : "warning"
    );
  } else {
    const newTask = {
      id: Date.now(),
      ...taskData,
      editCount: 0,
      createdAt: new Date().toISOString()
    };
    allUserData[currentUser].boards[bIdx].folders[fIdx].tasks.push(newTask);
    showToast(`Task "${name}" created successfully!`);
  }

  saveUserData();
  currentBoard = allUserData[currentUser].boards.find(b => b.id === currentBoard.id);
  currentFolder = currentBoard.folders.find(f => f.id === currentFolder.id);

  taskModal.hide();
  renderTasks();
}

function deleteTask(taskId) {
  if (!currentFolder || !currentBoard) return;

  const task = currentFolder.tasks.find(t => t.id === taskId);
  if (!task) return;

  const bIdx = allUserData[currentUser].boards.findIndex(b => b.id === currentBoard.id);
  const fIdx = allUserData[currentUser].boards[bIdx].folders.findIndex(f => f.id === currentFolder.id);

  allUserData[currentUser].boards[bIdx].folders[fIdx].tasks =
    allUserData[currentUser].boards[bIdx].folders[fIdx].tasks.filter(t => t.id !== taskId);
  saveUserData();

  currentBoard = allUserData[currentUser].boards.find(b => b.id === currentBoard.id);
  currentFolder = currentBoard.folders.find(f => f.id === currentFolder.id);

  renderTasks();
  showToast(`Task "${task.name}" deleted successfully!`);
}

// ✅ Done = completed: countdown remove + chip show
function changeTaskStatus(taskId, status) {
  if (!currentFolder || !currentBoard) return;

  const bIdx = allUserData[currentUser].boards.findIndex(b => b.id === currentBoard.id);
  const fIdx = allUserData[currentUser].boards[bIdx].folders.findIndex(f => f.id === currentFolder.id);
  const tIdx = allUserData[currentUser].boards[bIdx].folders[fIdx].tasks.findIndex(t => t.id === taskId);

  const task = allUserData[currentUser].boards[bIdx].folders[fIdx].tasks[tIdx];
  if (!task) return;

  if (status === 'completed') {
    task.status = 'completed';
    task.completedAt = new Date().toISOString(); // for display/tooltip
  } else {
    task.status = status;
  }

  saveUserData();

  currentBoard  = allUserData[currentUser].boards.find(b => b.id === currentBoard.id);
  currentFolder = currentBoard.folders.find(f => f.id === currentFolder.id);

  renderTasks();
  showToast(`Task "${task.name}" status changed to ${status}`);
}

function renderTasks() {
  const container = document.getElementById("tasksContainer");

  if (!currentFolder || currentFolder.tasks.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <i class="fas fa-tasks"></i>
        <h5>No tasks yet</h5>
        <p>Add your first task to get started</p>
      </div>`;
    return;
  }

  container.innerHTML = "";

  currentFolder.tasks.forEach(task => {
    const taskEl = document.createElement("div");
    taskEl.className = `task status-${task.status} fade-in`;
    taskEl.id = `task-${task.id}`; // for scroll/highlight from search

    const edits = task.editCount || 0;
    const canEdit = edits < MAX_EDITS;

    const isCompleted = task.status === 'completed';
    const isOverdue = !isCompleted && new Date() > new Date(task.end || 0);

    // dates section (completed hides deadline, shows completed chip)
    const completedTooltip = task.completedAt
      ? `Completed on ${formatDate(task.completedAt)} • Took ${formatDuration(task.start || task.createdAt, task.completedAt)}`
      : `Completed`;

    const countdownId = `countdown${task.id}`;
    const datesHtml = isCompleted
      ? `
        <div class="task-dates">
          <span><i class="fas fa-calendar-plus me-1"></i>Start: ${formatDate(task.start)}</span>
          <span class="task-countdown done" data-bs-toggle="tooltip" title="${completedTooltip}">
            <i class="fas fa-check me-1"></i>Completed
          </span>
        </div>`
      : `
        <div class="task-dates">
          <span><i class="fas fa-calendar-plus me-1"></i>Start: ${formatDate(task.start)}</span>
          <span><i class="fas fa-calendar-times me-1"></i>End: ${formatDate(task.end)}</span>
          <span id="${countdownId}" class="task-countdown ${isOverdue ? 'overdue' : ''}"
                data-bs-toggle="tooltip"
                title="Due ${formatDate(task.end)} • ${timeLeftHuman(task.end)} remaining"></span>
        </div>`;

    taskEl.innerHTML = `
      <div class="task-header">
        <h6 class="task-title">
          ${escapeHtml(task.name)}
          <span class="badge bg-light text-dark ms-2" title="Edits used">${edits}/${MAX_EDITS}</span>
        </h6>
        <span class="priority-badge priority-${task.priority.toLowerCase()}">${task.priority}</span>
      </div>

      ${task.desc ? `<div class="task-description">${escapeHtml(task.desc)}</div>` : ''}

      ${datesHtml}

      <div class="task-actions">
        <button class="btn btn-outline-primary btn-sm"
                onclick="openTaskModal(${task.id})"
                title="${canEdit ? `Edit Task (${edits}/${MAX_EDITS})` : 'Edit disabled: limit reached'}"
                ${canEdit ? '' : 'disabled'}>
          <i class="fas fa-edit me-1"></i>Edit
        </button>
        <button class="btn btn-outline-danger btn-sm" onclick="deleteTask(${task.id})" title="Delete Task">
          <i class="fas fa-trash me-1"></i>Delete
        </button>
      </div>

      <div class="task-status-controls">
        <button class="btn-status status-pending" onclick="changeTaskStatus(${task.id}, 'pending')" title="Mark as Pending">
          <i class="fas fa-clock me-1"></i>Pending
        </button>
        <button class="btn-status status-active" onclick="changeTaskStatus(${task.id}, 'active')" title="Mark as Active">
          <i class="fas fa-play me-1"></i>Active
        </button>
        <button class="btn-status status-completed" onclick="changeTaskStatus(${task.id}, 'completed')"
                title="Mark as Completed" ${isCompleted ? 'disabled' : ''}>
          <i class="fas fa-check me-1"></i>Done
        </button>
        <button class="btn-status status-updated" onclick="changeTaskStatus(${task.id}, 'updated')" title="Mark as Updated">
          <i class="fas fa-sync me-1"></i>Updated
        </button>
      </div>
    `;

    container.appendChild(taskEl);

    // start countdown only if not completed
    if (!isCompleted && task.end) startCountdown(task.end, countdownId);
  });

  // activate Bootstrap tooltips after DOM insert
  enableTooltips();
}

// ======= GLOBAL SEARCH (All / Boards / Folders / Tasks) =======
function wireGlobalSearchUI() {
  const typeEl   = document.getElementById('globalSearchType');
  const inputEl  = document.getElementById('globalSearchInput');
  const resultEl = document.getElementById('globalSearchResults');
  if (!typeEl || !inputEl || !resultEl) return; // HTML not present

  const run = debounce(() => {
    const term = inputEl.value.trim().toLowerCase();
    const type = (typeEl.value || 'all').toLowerCase(); // all | boards | folders | tasks
    const results = searchData(term, type);
    renderGlobalSearchResults(results, resultEl, term);
  }, 150);

  inputEl.addEventListener('input', run);
  typeEl.addEventListener('change', run);
}

function searchData(term, type) {
  const out = [];
  const user = allUserData[currentUser];
  if (!user) return out;

  const match = (txt) => !term || (txt || '').toLowerCase().includes(term);

  for (const board of user.boards) {
    const bHit = match(board.name);
    if (type === 'all' || type === 'boards') {
      if (bHit) out.push({
        kind:'board',
        boardId: board.id,
        title: board.name,
        subtitle: `${board.folders.length} folder(s) • ${getTotalTasks(board)} task(s)`,
        board
      });
    }

    if (type === 'all' || type === 'folders' || type === 'tasks') {
      for (const folder of board.folders) {
        const fHit = match(folder.name);
        if (type === 'all' || type === 'folders') {
          if (fHit) out.push({
            kind:'folder',
            boardId: board.id,
            folderId: folder.id,
            title: folder.name,
            subtitle: `in ${board.name} • ${folder.tasks.length} task(s)`,
            board, folder
          });
        }

        if (type === 'all' || type === 'tasks') {
          for (const task of folder.tasks) {
            const tHit = match(task.name) || match(task.desc);
            if (tHit) out.push({
              kind:'task',
              boardId: board.id,
              folderId: folder.id,
              taskId: task.id,
              title: task.name,
              subtitle: `in ${board.name} › ${folder.name} • ${task.priority} • ${task.status}`,
              desc: task.desc || '',
              task, folder, board
            });
          }
        }
      }
    }
  }

  return out;
}

function renderGlobalSearchResults(results, container, term) {
  container.innerHTML = "";
  if (!results.length) {
    container.innerHTML = `
      <div class="col-12">
        <div class="empty-state">No results found</div>
      </div>`;
    return;
  }

  results.forEach((r) => {
    const col = document.createElement('div');
    col.className = "col-12 col-lg-6";
    const icon = r.kind === 'board' ? 'fa-clipboard-list'
               : r.kind === 'folder' ? 'fa-folder'
               : 'fa-square-check';

    const dueText = r.kind === 'task'
      ? (r.task.status === 'completed'
          ? `<span class="badge bg-success ms-2" title="Completed">
                <i class="fas fa-check"></i> Done
             </span>`
          : (r.task.end ? `<span class="badge bg-warning text-dark ms-2" title="Deadline">
                <i class="fas fa-clock"></i> ${formatDate(r.task.end)}
             </span>` : '')
        )
      : '';

    const desc = r.kind === 'task' && r.desc
      ? `<div class="small text-muted mt-1">${escapeAndHighlight(r.desc, term)}</div>`
      : '';

    col.innerHTML = `
      <div class="card hover-lift shadow-sm" data-kind="${r.kind}"
           data-board="${r.boardId}" data-folder="${r.folderId ?? ''}" data-task="${r.taskId ?? ''}">
        <div class="card-body">
          <div class="d-flex align-items-start">
            <div class="me-3"><i class="fas ${icon}"></i></div>
            <div class="flex-grow-1">
              <div class="fw-semibold">${escapeAndHighlight(r.title, term)} ${dueText}</div>
              <div class="text-muted small">${escapeHtml(r.subtitle)}</div>
              ${desc}
            </div>
            <button class="btn btn-sm btn-primary ms-2" type="button">Open</button>
          </div>
        </div>
      </div>
    `;
    container.appendChild(col);
  });

  // Click navigation
  container.querySelectorAll('.card').forEach(card => {
    card.addEventListener('click', (e) => {
      // allow button or anywhere on card
      const kind   = card.getAttribute('data-kind');
      const bId    = Number(card.getAttribute('data-board'));
      const fIdRaw = card.getAttribute('data-folder');
      const tIdRaw = card.getAttribute('data-task');
      const fId    = fIdRaw ? Number(fIdRaw) : null;
      const tId    = tIdRaw ? Number(tIdRaw) : null;
      navigateToResult(kind, bId, fId, tId);
    });
  });
}

function navigateToResult(kind, boardId, folderId, taskId) {
  const board = getBoardById(boardId);
  if (!board) return;

  if (kind === 'board') {
    showFoldersView(board);
    return;
  }

  const folder = folderId != null ? getFolderById(boardId, folderId) : null;

  if (kind === 'folder' && folder) {
    // Directly open folder -> tasks view
    showFoldersView(board);
    showTasksView(folder);
    return;
  }

  if (kind === 'task' && folder) {
    showFoldersView(board);
    showTasksView(folder);
    // after render, scroll to the task
    setTimeout(() => {
      const el = document.getElementById(`task-${taskId}`);
      if (el) {
        el.classList.add('search-highlight');
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => el.classList.remove('search-highlight'), 1600);
      }
    }, 60);
  }
}

function getBoardById(boardId) {
  return allUserData[currentUser]?.boards.find(b => b.id === boardId) || null;
}
function getFolderById(boardId, folderId) {
  const b = getBoardById(boardId);
  return b?.folders.find(f => f.id === folderId) || null;
}

// ======= (Old per-view search) Safe stubs so no errors =======
function filterBoards(){ /* deprecated – global search in header */ }
function filterFolders(){ /* deprecated – global search in header */ }
function filterTasks(){  /* deprecated – global search in header */ }

// ======= HELPER FUNCTIONS =======
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text ?? "";
  return div.innerHTML;
}
function escapeRegex(str) {
  return (str ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function escapeAndHighlight(text, query) {
  if (!query) return escapeHtml(text ?? '');
  const safe = escapeRegex(query);
  const re = new RegExp(`(${safe})`, 'ig');
  const parts = (text ?? '').split(re);
  return parts.map(part =>
    part.toLowerCase() === query.toLowerCase()
      ? `<span class="search-highlight">${escapeHtml(part)}</span>`
      : escapeHtml(part)
  ).join('');
}

function formatDate(dateString) {
  if (!dateString) return '—';
  const d = new Date(dateString);
  return isNaN(d) ? '—' : d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}
function formatDuration(startISO, endISO) {
  const start = startISO ? new Date(startISO) : null;
  const end = endISO ? new Date(endISO) : null;
  if (!start || !end || isNaN(start) || isNaN(end)) return '—';
  const ms = Math.max(0, end - start);
  const d = Math.floor(ms / (1000 * 60 * 60 * 24));
  const h = Math.floor((ms % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const m = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
  const parts = [];
  if (d) parts.push(`${d}d`);
  if (h) parts.push(`${h}h`);
  if (m || (!d && !h)) parts.push(`${m}m`);
  return parts.join(' ');
}
function timeLeftHuman(endISO) {
  if (!endISO) return '—';
  const now = new Date(), end = new Date(endISO);
  let ms = end - now;
  if (ms <= 0) return '0s';
  const d = Math.floor(ms / (1000 * 60 * 60 * 24));
  ms %= (1000 * 60 * 60 * 24);
  const h = Math.floor(ms / (1000 * 60 * 60));
  ms %= (1000 * 60 * 60);
  const m = Math.floor(ms / (1000 * 60));
  ms %= (1000 * 60);
  const s = Math.floor(ms / 1000);
  const arr = [];
  if (d) arr.push(`${d}d`);
  if (h) arr.push(`${h}h`);
  if (m) arr.push(`${m}m`);
  arr.push(`${s}s`);
  return arr.join(' ');
}

function debounce(fn, wait = 200) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn.apply(null, args), wait);
  };
}

// Countdown
function startCountdown(endDate, elementId) {
  const element = document.getElementById(elementId);
  if (!element) return;

  function tick() {
    const now = new Date();
    const end = new Date(endDate);
    const diff = end - now;

    if (diff <= 0) {
      element.innerHTML = '<i class="fas fa-exclamation-triangle me-1"></i>Deadline passed';
      element.classList.add('overdue');
      clearInterval(timer);
      return;
    }

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);

    let ts = '';
    if (days > 0) ts += `${days}d `;
    if (hours > 0) ts += `${hours}h `;
    if (minutes > 0) ts += `${minutes}m `;
    ts += `${seconds}s`;

    element.innerHTML = `<i class="fas fa-hourglass-half me-1"></i>${ts}`;
    if (diff < 24 * 60 * 60 * 1000) element.classList.add('overdue');
  }

  tick();
  const timer = setInterval(tick, 1000);
}

// Enable Bootstrap tooltips after each render
function enableTooltips() {
  const els = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
  els.forEach(el => new bootstrap.Tooltip(el, { trigger: 'hover' }));
}

// ======= KEYBOARD SHORTCUTS =======
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && taskModal && taskModal._isShown) taskModal.hide();
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && taskModal && taskModal._isShown) saveTaskFromModal();
});
