/* ═══════════════════════════════════════════════════════════
   每日古典浅读 — 前端交互逻辑
   ═══════════════════════════════════════════════════════════ */

const API = "/api";

// ── 工具函数 ──

function $(sel) { return document.querySelector(sel); }
function $$(sel) { return document.querySelectorAll(sel); }

async function get(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
}

async function post(url, data = {}) {
    const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
}

async function del(url, data = {}) {
    const r = await fetch(url, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
}

function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
}

// ── 标签切换 ──

let currentTab = "today";

$$(".nav-tab").forEach(tab => {
    tab.addEventListener("click", () => {
        const tabName = tab.dataset.tab;
        switchTab(tabName);
    });
});

function switchTab(name) {
    currentTab = name;
    $$(".nav-tab").forEach(t => t.classList.remove("active"));
    $(`.nav-tab[data-tab="${name}"]`).classList.add("active");
    $$(".tab-content").forEach(c => c.classList.remove("active"));
    $(`#tab-${name}`).classList.add("active");

    if (name === "today") loadToday();
    else if (name === "path") loadPath();
    else if (name === "favorites") loadFavorites();
}

// ── 今日课程 ──

async function loadToday() {
    const container = $("#todayContent");
    container.innerHTML = '<div class="loading">正在加载今日课程...</div>';
    try {
        const data = await get(`${API}/today`);
        const lesson = data.lesson;
        const progress = data.progress;
        renderLesson(container, lesson, true);
        updateProgress(progress);
    } catch (e) {
        container.innerHTML = `<div class="empty-state">加载失败: ${e.message}</div>`;
    }
}

function renderLesson(container, lesson, showCompleteBtn) {
    let html = "";

    html += `<div class="lesson-header">
        <div class="lesson-volume">${escapeHtml(lesson.volume)}</div>
        <h2 class="lesson-title">${escapeHtml(lesson.title)}</h2>
        <div class="lesson-source">${escapeHtml(lesson.source || "")}</div>
    </div>`;

    if (lesson.original && lesson.original !== "(待补充)") {
        html += `<div class="lesson-section">
            <h3>原文</h3>
            <div class="original-text">${escapeHtml(lesson.original)}</div>
        </div>`;
    }

    if (lesson.translation && lesson.translation !== "(待补充)") {
        html += `<div class="lesson-section">
            <h3>译文</h3>
            <p>${escapeHtml(lesson.translation)}</p>
        </div>`;
    }

    if (lesson.explanation && lesson.explanation !== "(待补充)") {
        html += `<div class="lesson-section">
            <h3>讲解</h3>
            <p>${escapeHtml(lesson.explanation)}</p>
        </div>`;
    }

    if (lesson.historical_context && lesson.historical_context !== "(待补充)") {
        html += `<div class="lesson-section">
            <h3>历史背景</h3>
            <p>${escapeHtml(lesson.historical_context)}</p>
        </div>`;
    }

    if (lesson.story && lesson.story !== "(待补充)") {
        html += `<div class="story-box">
            <h4>典故与故事</h4>
            <p>${escapeHtml(lesson.story)}</p>
        </div>`;
    }

    if (lesson.reflection) {
        html += `<div class="reflection-box">
            <h4>今日思考</h4>
            <p>${escapeHtml(lesson.reflection)}</p>
        </div>`;
    }

    html += `<div style="text-align:center;margin-top:24px;">
        <button class="fav-btn" id="favBtn" data-id="${lesson.id}">
            ☆ 收藏
        </button>`;

    if (showCompleteBtn) {
        html += `<button class="complete-btn" id="completeBtn" data-id="${lesson.id}">
            完成今日课程 ✓
        </button>`;
    }

    html += "</div>";

    container.innerHTML = html;

    const favBtn = $("#favBtn");
    const completeBtn = $("#completeBtn");

    if (favBtn) {
        favBtn.addEventListener("click", () => toggleFavorite(lesson.id, favBtn));
        checkFavStatus(lesson.id, favBtn);
    }

    if (completeBtn) {
        completeBtn.addEventListener("click", () => completeLesson(lesson.id));
    }
}

async function checkFavStatus(lessonId, btn) {
    try {
        const favs = await get(`${API}/favorites`);
        const isFav = favs.some(f => f.id === lessonId);
        if (isFav) {
            btn.textContent = "★ 已收藏";
            btn.classList.add("favorited");
        }
    } catch (e) { /* ignore */ }
}

async function toggleFavorite(lessonId, btn) {
    const isFav = btn.classList.contains("favorited");
    try {
        if (isFav) {
            await del(`${API}/favorites`, { lesson_id: lessonId });
            btn.textContent = "☆ 收藏";
            btn.classList.remove("favorited");
        } else {
            await post(`${API}/favorites`, { lesson_id: lessonId });
            btn.textContent = "★ 已收藏";
            btn.classList.add("favorited");
        }
    } catch (e) {
        alert("操作失败: " + e.message);
    }
}

async function completeLesson(lessonId) {
    const btn = $("#completeBtn");
    btn.disabled = true;
    btn.textContent = "正在保存...";
    try {
        const result = await post(`${API}/complete/${lessonId}`);
        btn.textContent = "已完成 ✓ 正在加载下一课...";
        setTimeout(() => loadToday(), 800);
    } catch (e) {
        btn.disabled = false;
        btn.textContent = "完成今日课程 ✓";
        alert("保存失败: " + e.message);
    }
}

async function updateProgress(progress) {
    const pct = progress ? Math.round(progress.current / progress.total * 100) : 0;
    $("#progressBar").style.width = pct + "%";
    if (progress) {
        $("#progressText").textContent = `进度: ${progress.current}/${progress.total} (${pct}%)`;
    }
}

// ── 学习路径 ──

async function loadPath() {
    const container = $("#pathContent");
    container.innerHTML = '<div class="loading">正在加载学习路径...</div>';
    try {
        const data = await get(`${API}/curriculum`);
        updateProgress({ current: data.total_completed, total: data.total_lessons });
        renderPath(container, data);
    } catch (e) {
        container.innerHTML = `<div class="empty-state">加载失败: ${e.message}</div>`;
    }
}

function renderPath(container, data) {
    let html = `<div class="path-header">
        <h2>学习路径</h2>
    </div>`;

    for (const vol of data.volumes) {
        const pct = vol.total > 0 ? Math.round(vol.completed / vol.total * 100) : 0;
        const allDone = vol.completed === vol.total && vol.total > 0;
        html += `<div class="volume-card ${allDone ? 'open' : ''}">
            <div class="volume-header" data-vol="${vol.name}">
                <span class="volume-name">${escapeHtml(vol.name)}</span>
                <span class="volume-progress">${vol.completed}/${vol.total} (${pct}%)</span>
            </div>
            <div class="volume-lessons">`;

        for (const l of vol.lessons) {
            let statusClass = "";
            if (l.completed) statusClass = "completed";
            if (l.is_current) statusClass = "current";
            html += `<div class="lesson-item ${l.is_current ? 'current' : ''}" data-id="${l.id}">
                <div class="lesson-status ${statusClass}"></div>
                <span>${escapeHtml(l.title)}</span>
            </div>`;
        }

        html += `</div></div>`;
    }

    container.innerHTML = html;

    // 事件: 展开/折叠
    $$(".volume-header").forEach(h => {
        h.addEventListener("click", () => {
            h.parentElement.classList.toggle("open");
        });
    });

    // 事件: 点击课程
    $$(".lesson-item").forEach(item => {
        item.addEventListener("click", async () => {
            const id = item.dataset.id;
            try {
                await post(`${API}/goto/${id}`);
                switchTab("today");
            } catch (e) { alert("跳转失败"); }
        });
    });
}

// ── 收藏 ──

async function loadFavorites() {
    const container = $("#favContent");
    container.innerHTML = '<div class="loading">正在加载收藏...</div>';
    try {
        const favs = await get(`${API}/favorites`);
        if (favs.length === 0) {
            container.innerHTML = '<div class="empty-state">你还没有收藏任何课程<br><br>在阅读时点击 ☆ 收藏按钮即可添加</div>';
            return;
        }
        let html = "";
        for (const f of favs) {
            html += `<div class="fav-item" data-id="${f.id}">
                <div class="fav-title">${escapeHtml(f.title)}</div>
                <div class="fav-meta">${escapeHtml(f.volume)} · ${escapeHtml(f.source || "")}</div>
                ${f.original ? `<div class="fav-meta" style="margin-top:8px;color:var(--ink)">${escapeHtml(f.original.substring(0, 120))}...</div>` : ''}
            </div>`;
        }
        container.innerHTML = html;

        $$("#favContent .fav-item").forEach(item => {
            item.addEventListener("click", () => viewLesson(item.dataset.id));
        });
    } catch (e) {
        container.innerHTML = `<div class="empty-state">加载失败: ${e.message}</div>`;
    }
}

// ── 搜索 ──

$("#searchBtn").addEventListener("click", doSearch);
$("#searchInput").addEventListener("keydown", e => {
    if (e.key === "Enter") doSearch();
});

async function doSearch() {
    const q = $("#searchInput").value.trim();
    const container = $("#searchResults");
    if (!q) { container.innerHTML = ""; return; }
    container.innerHTML = '<div class="loading">搜索中...</div>';
    try {
        const results = await get(`${API}/search?q=${encodeURIComponent(q)}`);
        if (results.length === 0) {
            container.innerHTML = '<div class="empty-state">没有找到相关内容</div>';
            return;
        }
        let html = "";
        for (const r of results) {
            html += `<div class="search-result-item" data-id="${r.id}">
                <div class="result-title">${escapeHtml(r.title)}</div>
                <div class="result-meta">${escapeHtml(r.volume)} · ${escapeHtml(r.source || "")}</div>
                <div class="result-snippet">${escapeHtml(r.snippet)}</div>
            </div>`;
        }
        container.innerHTML = html;

        $$("#searchResults .search-result-item").forEach(item => {
            item.addEventListener("click", () => viewLesson(item.dataset.id));
        });
    } catch (e) {
        container.innerHTML = `<div class="empty-state">搜索失败: ${e.message}</div>`;
    }
}

// ── 查看指定课程（不改变进度） ──

async function viewLesson(lessonId) {
    const container = $("#tab-today");
    $$(".tab-content").forEach(c => c.classList.remove("active"));
    container.classList.add("active");
    $$(".nav-tab").forEach(t => t.classList.remove("active"));

    $("#todayContent").innerHTML = '<div class="loading">加载中...</div>';
    try {
        const data = await get(`${API}/lesson/${lessonId}`);
        renderLesson($("#todayContent"), data.lesson, false);
    } catch (e) {
        $("#todayContent").innerHTML = `<div class="empty-state">加载失败: ${e.message}</div>`;
    }
}

// ── 初始化 ──

loadToday();
loadProgress();

async function loadProgress() {
    try {
        const p = await get(`${API}/progress`);
        updateProgress({ current: p.completed_count, total: p.total });
    } catch (e) { /* ignore */ }
}
