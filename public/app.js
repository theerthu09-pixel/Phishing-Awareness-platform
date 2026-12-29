const pageTitles = {
  overview: "Overview",
  "url-checker": "Link checker",
  "email-checker": "Email analyzer",
  quiz: "Knowledge check",
  lessons: "Guided lessons",
  history: "Activity history",
  library: "Example library"
};

const state = {
  quiz: [],
  quizResult: null,
  lessons: [],
  lessonProgress: {},
  selectedLessonId: "",
  historyItems: [],
  historyRequestId: 0,
  historyDebounce: 0
};
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

async function api(path, options) {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options && options.headers) }
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Something went wrong. Please try again.");
  return payload;
}

function navigate(page) {
  if (!pageTitles[page]) return;
  document.querySelectorAll(".page-view").forEach((view) => view.classList.toggle("active", view.id === `page-${page}`));
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.page === page));
  document.getElementById("breadcrumb-current").textContent = pageTitles[page];
  document.getElementById("sidebar").classList.remove("mobile-open");
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (page === "quiz" && !state.quiz.length) loadQuiz();
  if (page === "lessons") loadLessons();
  if (page === "history") loadHistory();
  if (page === "library" && !document.querySelector(".example-card")) loadExamples();
}

document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-page]");
  if (target) {
    event.preventDefault();
    navigate(target.dataset.page);
  }
});

document.getElementById("mobile-menu").addEventListener("click", () => {
  document.getElementById("sidebar").classList.toggle("mobile-open");
});

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

async function loadDashboard() {
  const dashboard = await api("/api/dashboard");
  document.getElementById("stat-links").textContent = dashboard.stats.linksChecked;
  document.getElementById("stat-emails").textContent = dashboard.stats.emailsReviewed;
  document.getElementById("stat-quizzes").textContent = dashboard.stats.quizzesCompleted;
  document.getElementById("stat-score").textContent = dashboard.stats.bestScore;
  document.getElementById("quiz-best-score").innerHTML = dashboard.stats.quizzesCompleted
    ? `${dashboard.stats.bestScore}<small>/ 100</small>` : `—<small>/ 100</small>`;
  const activity = document.getElementById("activity-list");
  if (!dashboard.recentActivity.length) {
    activity.innerHTML = '<div class="empty-state"><span>⌁</span><p>Your checks will show up here.</p><small>Start with a suspicious link or email.</small></div>';
    return;
  }
  activity.innerHTML = dashboard.recentActivity.map((item) => `
    <div class="activity-row">
      <span class="activity-type">${item.kind === "url" ? "↗" : "✉"}</span>
      <span class="activity-description" title="${escapeHtml(item.label)}">${escapeHtml(item.label)}</span>
      <span class="activity-meta"><span class="activity-date">${formatDate(item.createdAt)}</span><span class="verdict-pill ${escapeHtml(item.verdict)}">${escapeHtml(item.verdict)}</span></span>
    </div>`).join("");
}

function showError(container, error) {
  container.innerHTML = `<p class="form-error" role="alert">${escapeHtml(error.message)}</p>`;
}

function renderAnalysis(result) {
  const verdictText = result.verdict === "lower-risk" ? "Lower risk" : result.verdict;
  return `<div class="result-card">
    <div class="result-top"><div class="result-verdict ${escapeHtml(result.verdict)}"><span class="verdict-dot"></span>${verdictText}</div><div class="result-score">Pattern score <strong>${result.score}</strong>/100</div></div>
    <div class="result-meter ${escapeHtml(result.verdict)}"><span style="width:${result.score}%"></span></div>
    <strong class="result-list-heading">What we noticed</strong>
    <ul>${result.indicators.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
    <p class="result-recommendation"><strong>Recommended next step:</strong> ${escapeHtml(result.recommendation)}</p>
    <p class="result-disclaimer">This is an educational pattern check, not a security verdict. A low score does not prove a link or message is safe.</p>
  </div>`;
}

async function submitAnalysis(event, endpoint, container, getBody) {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  const originalText = button.innerHTML;
  button.disabled = true;
  button.textContent = "Checking…";
  container.innerHTML = "";
  try {
    const result = await api(endpoint, { method: "POST", body: JSON.stringify(getBody()) });
    container.innerHTML = renderAnalysis(result);
    await loadDashboard();
  } catch (error) {
    showError(container, error);
  } finally {
    button.disabled = false;
    button.innerHTML = originalText;
  }
}

document.getElementById("url-form").addEventListener("submit", (event) => submitAnalysis(
  event,
  "/api/analyze/url",
  document.getElementById("url-result"),
  () => ({ url: document.getElementById("url-input").value })
));

document.getElementById("email-form").addEventListener("submit", (event) => submitAnalysis(
  event,
  "/api/analyze/email",
  document.getElementById("email-result"),
  () => ({
    sender: document.getElementById("sender-input").value,
    subject: document.getElementById("subject-input").value,
    body: document.getElementById("body-input").value
  })
));

async function loadQuiz() {
  const container = document.getElementById("quiz-questions");
  try {
    state.quiz = await api("/api/quiz");
    container.innerHTML = state.quiz.map((item, index) => `
      <section class="question-card">
        <div class="question-number">QUESTION ${String(index + 1).padStart(2, "0")}</div>
        <h3>${escapeHtml(item.question)}</h3>
        ${item.options.map((option, optionIndex) => `<label class="answer-option"><input type="radio" name="question-${index}" value="${optionIndex}" required><span>${escapeHtml(option)}</span></label>`).join("")}
      </section>`).join("");
    document.getElementById("quiz-count").textContent = `${state.quiz.length} questions`;
    container.querySelectorAll("input").forEach((input) => input.addEventListener("change", updateQuizProgress));
    updateQuizProgress();
  } catch (error) {
    container.innerHTML = `<p class="form-error" role="alert">${escapeHtml(error.message)}</p>`;
  }
}

function updateQuizProgress() {
  const answered = state.quiz.reduce((count, _, index) => count + (document.querySelector(`input[name="question-${index}"]:checked`) ? 1 : 0), 0);
  document.getElementById("quiz-progress-label").textContent = answered === state.quiz.length ? "READY TO SUBMIT" : "YOUR QUICK CHECK";
  document.getElementById("quiz-progress-bar").style.width = `${state.quiz.length ? answered / state.quiz.length * 100 : 0}%`;
}

document.getElementById("quiz-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!state.quiz.length) return;
  const answers = state.quiz.map((_, index) => {
    const selected = document.querySelector(`input[name="question-${index}"]:checked`);
    return selected ? Number(selected.value) : null;
  });
  const resultContainer = document.getElementById("quiz-result");
  try {
    const result = await api("/api/quiz/submit", { method: "POST", body: JSON.stringify({ answers }) });
    state.quizResult = result;
    const scoreMessage = result.score === 100 ? "Excellent instincts." : result.score >= 60 ? "Good work. Keep building the habit." : "Every check is a chance to learn.";
    resultContainer.innerHTML = `<div class="quiz-result-card"><p class="eyebrow">YOUR RESULTS</p><h3>${scoreMessage}</h3><div class="quiz-result-score">${result.score}<small style="font:500 12px 'DM Sans',sans-serif;color:#7b8c7c"> / 100</small></div><p class="page-subtitle">You got ${result.correct} out of ${result.total} correct. Take a look at the explanations below.</p><div class="quiz-review">${result.answers.map((answer, index) => `<div class="quiz-review-item"><strong>${answer.isCorrect ? "✓" : "↗"} ${answer.isCorrect ? "Correct" : "A safer choice"} · Question ${index + 1}</strong><p>${escapeHtml(answer.explanation)}</p></div>`).join("")}</div></div>`;
    await loadDashboard();
    resultContainer.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    resultContainer.innerHTML = `<p class="form-error" role="alert">${escapeHtml(error.message)}</p>`;
  }
});

async function loadExamples() {
  const container = document.getElementById("example-grid");
  try {
    const examples = await api("/api/examples");
    container.innerHTML = examples.map((example) => `
      <article class="example-card">
        <span class="example-category">${escapeHtml(example.category)} · FICTIONAL</span>
        <h3>${escapeHtml(example.label)}</h3>
        <p class="example-sender">From: ${escapeHtml(example.sender)}</p>
        <p class="example-subject">${escapeHtml(example.subject)}</p>
        <p class="example-body">${escapeHtml(example.body)}</p>
        <div class="example-cues">${example.cues.map((cue) => `<span class="cue-chip">${escapeHtml(cue)}</span>`).join("")}</div>
      </article>`).join("");
  } catch (error) {
    container.innerHTML = `<p class="form-error" role="alert">${escapeHtml(error.message)}</p>`;
  }
}

async function loadLessons() {
  const catalog = document.getElementById("lesson-catalog");
  try {
    const result = await api("/api/lessons");
    state.lessons = result.lessons;
    state.lessonProgress = result.progress;
    renderLessonCatalog();
    if (state.selectedLessonId && document.getElementById("lesson-player").hidden) {
      const selected = state.lessons.find((lesson) => lesson.id === state.selectedLessonId);
      if (selected) renderLessonPlayer(selected);
    }
  } catch (error) {
    catalog.innerHTML = `<p class="form-error" role="alert">${escapeHtml(error.message)}</p>`;
  }
}

function renderLessonCatalog() {
  const catalog = document.getElementById("lesson-catalog");
  catalog.innerHTML = state.lessons.map((lesson, index) => {
    const progress = state.lessonProgress[lesson.id];
    return `<article class="lesson-card">
      <div class="lesson-card-top"><span class="lesson-number">LESSON ${String(index + 1).padStart(2, "0")}</span><span class="lesson-duration">◷ ${escapeHtml(lesson.duration)}</span></div>
      <span class="lesson-card-icon ${index % 2 === 0 ? "lesson-icon-green" : "lesson-icon-lilac"}">${index === 0 ? "◎" : index === 1 ? "Ⅱ" : "↗"}</span>
      <h2>${escapeHtml(lesson.title)}</h2>
      <p>${escapeHtml(lesson.summary)}</p>
      <div class="lesson-card-foot">${progress
        ? `<span class="lesson-complete-badge">✓ Completed · Best ${progress.bestScore}%</span><span class="lesson-attempts">${progress.attempts} attempt${progress.attempts === 1 ? "" : "s"}</span>`
        : `<span class="lesson-not-started">Not started</span>`}
        <button class="text-button lesson-start" type="button" data-lesson-id="${escapeHtml(lesson.id)}">${progress ? "Review lesson" : "Start lesson"} <span>→</span></button>
      </div>
    </article>`;
  }).join("");
}

function renderLessonPlayer(lesson) {
  const catalog = document.getElementById("lesson-catalog");
  const player = document.getElementById("lesson-player");
  catalog.hidden = true;
  player.hidden = false;
  player.innerHTML = `<button class="text-button lesson-back" data-lesson-back type="button">← All lessons</button>
    <div class="lesson-detail-heading"><p class="eyebrow">GUIDED LESSON · ${escapeHtml(lesson.duration.toUpperCase())}</p><h2>${escapeHtml(lesson.title)}</h2><p>${escapeHtml(lesson.summary)}</p></div>
    <div class="lesson-content-grid"><article class="panel lesson-reading"><p class="eyebrow">THE KEY IDEAS</p>${lesson.sections.map((section, index) => `<section class="lesson-section"><span>${String(index + 1).padStart(2, "0")}</span><div><h3>${escapeHtml(section.heading)}</h3><p>${escapeHtml(section.body)}</p></div></section>`).join("")}<div class="lesson-takeaway"><strong>Remember</strong><p>When a message asks you to act, pause and verify it through a separate, trusted channel.</p></div></article>
      <form class="panel lesson-quiz" id="lesson-quiz" data-lesson-id="${escapeHtml(lesson.id)}"><p class="eyebrow">QUICK KNOWLEDGE CHECK</p><h3>Put it into practice</h3><p class="lesson-quiz-intro">Choose the safest response in each situation.</p>${lesson.questions.map((item, index) => `<fieldset class="lesson-question"><legend><span>QUESTION ${String(index + 1).padStart(2, "0")}</span>${escapeHtml(item.question)}</legend>${item.options.map((option, optionIndex) => `<label class="lesson-option"><input type="radio" name="lesson-question-${index}" value="${optionIndex}" required><span>${escapeHtml(option)}</span></label>`).join("")}</fieldset>`).join("")}<button class="button button-primary lesson-submit" type="submit">Finish lesson <span>→</span></button><div id="lesson-result" aria-live="polite"></div></form>
    </div>`;
  player.scrollIntoView({ behavior: "smooth", block: "start" });
}

document.getElementById("lesson-catalog").addEventListener("click", (event) => {
  const button = event.target.closest("[data-lesson-id]");
  if (!button) return;
  const lesson = state.lessons.find((item) => item.id === button.dataset.lessonId);
  if (!lesson) return;
  state.selectedLessonId = lesson.id;
  renderLessonPlayer(lesson);
});

document.getElementById("lesson-player").addEventListener("click", (event) => {
  if (event.target.closest("[data-lesson-back]")) {
    state.selectedLessonId = "";
    document.getElementById("lesson-player").hidden = true;
    document.getElementById("lesson-catalog").hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
});

document.getElementById("lesson-player").addEventListener("submit", async (event) => {
  if (event.target.id !== "lesson-quiz") return;
  event.preventDefault();
  const form = event.target;
  const answers = state.lessons.find((lesson) => lesson.id === form.dataset.lessonId).questions.map((_, index) => {
    const selected = form.querySelector(`input[name="lesson-question-${index}"]:checked`);
    return selected ? Number(selected.value) : null;
  });
  const button = form.querySelector('button[type="submit"]');
  const resultContainer = document.getElementById("lesson-result");
  button.disabled = true;
  try {
    const result = await api("/api/lessons/complete", {
      method: "POST",
      body: JSON.stringify({ lessonId: form.dataset.lessonId, answers })
    });
    const message = result.score === 100 ? "Excellent work." : result.score >= 67 ? "Good progress—review any missed clues." : "Take another look at the key ideas and try again.";
    resultContainer.innerHTML = `<div class="lesson-result-card"><p class="eyebrow">LESSON COMPLETE</p><h3>${message}</h3><div class="lesson-result-score">${result.score}<small>/ 100</small></div><p>You got ${result.correct} of ${result.total} correct.</p><div class="lesson-review">${result.answers.map((answer, index) => `<div><strong>${answer.isCorrect ? "✓ Correct" : "↗ Review"} · Question ${index + 1}</strong><p>${escapeHtml(answer.explanation)}</p></div>`).join("")}</div><button class="text-button lesson-back-result" data-lesson-back type="button">Back to all lessons <span>→</span></button></div>`;
    await Promise.all([loadDashboard(), loadLessons()]);
  } catch (error) {
    resultContainer.innerHTML = `<p class="form-error" role="alert">${escapeHtml(error.message)}</p>`;
    button.disabled = false;
  }
});

function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit"
  });
}

function renderHistory(items) {
  const container = document.getElementById("history-list");
  const exportButton = document.getElementById("history-export");
  state.historyItems = items;
  exportButton.disabled = items.length === 0;
  if (!items.length) {
    container.innerHTML = '<div class="empty-state history-empty"><span>⌁</span><p>No matching activity.</p><small>Try another search or activity type.</small></div>';
    return;
  }

  container.innerHTML = `<div class="history-table-wrap"><table class="history-table">
    <thead><tr><th scope="col">DATE</th><th scope="col">TYPE</th><th scope="col">ACTIVITY</th><th scope="col">RESULT</th><th scope="col">SCORE</th><th scope="col">DETAILS</th></tr></thead>
    <tbody>${items.map((item) => `<tr>
      <td><time datetime="${escapeHtml(item.createdAt)}">${escapeHtml(formatDateTime(item.createdAt))}</time></td>
      <td><span class="history-kind ${escapeHtml(item.kind)}">${item.kind === "url" ? "Link" : item.kind === "email" ? "Email" : item.kind === "lesson" ? "Lesson" : "Quiz"}</span></td>
      <td class="history-item"><strong>${escapeHtml(item.label)}</strong>${item.sender ? `<small>${escapeHtml(item.sender)}</small>` : ""}</td>
      <td>${item.kind === "quiz" || item.kind === "lesson"
        ? `<span class="history-result">${escapeHtml(item.result)}</span>`
        : `<span class="verdict-pill ${escapeHtml(item.result)}">${escapeHtml(item.result)}</span>`}</td>
      <td><span class="history-score">${item.score}<small>/ 100</small></span></td>
      <td><details class="history-details"><summary>${item.kind === "quiz" || item.kind === "lesson" ? "Review" : `${item.details.length} clue${item.details.length === 1 ? "" : "s"}`}</summary><ul>${item.details.map((detail) => `<li>${escapeHtml(detail)}</li>`).join("")}</ul></details></td>
    </tr>`).join("")}</tbody>
  </table></div>`;
}

async function loadHistory() {
  const requestId = ++state.historyRequestId;
  const status = document.getElementById("history-status");
  const query = document.getElementById("history-search").value.trim();
  const type = document.getElementById("history-type").value;
  status.textContent = "Loading activity…";
  try {
    const params = new URLSearchParams({ type, q: query });
    const result = await api(`/api/history?${params.toString()}`);
    if (requestId !== state.historyRequestId) return;
    status.textContent = `${result.total} ${result.total === 1 ? "activity" : "activities"}`;
    renderHistory(result.items);
  } catch (error) {
    if (requestId !== state.historyRequestId) return;
    state.historyItems = [];
    document.getElementById("history-export").disabled = true;
    status.textContent = "Could not load activity.";
    document.getElementById("history-list").innerHTML = `<p class="form-error" role="alert">${escapeHtml(error.message)}</p>`;
  }
}

document.getElementById("history-filters").addEventListener("submit", (event) => {
  event.preventDefault();
  loadHistory();
});

document.getElementById("history-search").addEventListener("input", () => {
  window.clearTimeout(state.historyDebounce);
  state.historyDebounce = window.setTimeout(loadHistory, 180);
});

document.getElementById("history-type").addEventListener("change", loadHistory);

document.getElementById("history-export").addEventListener("click", () => {
  if (!state.historyItems.length) return;
  const params = new URLSearchParams({
    type: document.getElementById("history-type").value,
    q: document.getElementById("history-search").value.trim()
  });
  const link = document.createElement("a");
  link.href = `/api/history.csv?${params.toString()}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
});

document.getElementById("today-label").textContent = new Date().toLocaleDateString(undefined, {
  weekday: "short", month: "short", day: "numeric"
});

loadDashboard().catch((error) => {
  document.getElementById("activity-list").innerHTML = `<p class="form-error" role="alert">${escapeHtml(error.message)}</p>`;
});
