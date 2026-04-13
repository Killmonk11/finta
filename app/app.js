const STORAGE_KEY = "pulsehabits.v1";

const state = {
  habits: [],
  chart: null,
};

const habitForm = document.getElementById("habitForm");
const habitName = document.getElementById("habitName");
const habitCategory = document.getElementById("habitCategory");
const habitFrequency = document.getElementById("habitFrequency");
const habitList = document.getElementById("habitList");
const habitCount = document.getElementById("habitCount");
const metrics = document.getElementById("metrics");
const reportType = document.getElementById("reportType");
const reportDate = document.getElementById("reportDate");
const reportOutput = document.getElementById("reportOutput");
const generateReportBtn = document.getElementById("generateReportBtn");
const exportBtn = document.getElementById("exportBtn");
const seedDataBtn = document.getElementById("seedDataBtn");

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;

  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.habits)) {
      state.habits = parsed.habits;
    }
  } catch {
    state.habits = [];
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ habits: state.habits }));
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function todayISO() {
  return formatDate(new Date());
}

function addHabit(name, category, frequency) {
  state.habits.push({
    id: crypto.randomUUID(),
    name,
    category,
    frequency,
    createdAt: todayISO(),
    logs: [],
  });
  saveState();
  render();
}

function logToday(habitId) {
  const habit = state.habits.find((h) => h.id === habitId);
  if (!habit) return;

  const day = todayISO();
  if (!habit.logs.includes(day)) {
    habit.logs.push(day);
    habit.logs.sort();
    saveState();
    render();
  }
}

function deleteHabit(habitId) {
  state.habits = state.habits.filter((h) => h.id !== habitId);
  saveState();
  render();
}

function dateRange(reference, mode) {
  const date = new Date(reference);
  const start = new Date(date);
  const end = new Date(date);

  if (mode === "weekly") {
    const day = (date.getDay() + 6) % 7;
    start.setDate(date.getDate() - day);
    end.setDate(start.getDate() + 6);
  } else {
    start.setDate(1);
    end.setMonth(start.getMonth() + 1);
    end.setDate(0);
  }

  return { start: formatDate(start), end: formatDate(end) };
}

function isInRange(day, range) {
  return day >= range.start && day <= range.end;
}

function completionRate(habit, range) {
  const hits = habit.logs.filter((day) => isInRange(day, range)).length;
  const start = new Date(range.start);
  const end = new Date(range.end);
  const totalDays = Math.floor((end - start) / 86400000) + 1;
  const target = habit.frequency === "daily" ? totalDays : Math.ceil(totalDays / 7);
  return {
    hits,
    target,
    percent: target ? Math.min(100, Math.round((hits / target) * 100)) : 0,
  };
}

function currentStreak(habit) {
  const set = new Set(habit.logs);
  let streak = 0;
  const date = new Date();

  while (true) {
    const day = formatDate(date);
    if (set.has(day)) {
      streak += 1;
      date.setDate(date.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
}

function computeMetrics() {
  const weeklyRange = dateRange(todayISO(), "weekly");
  const monthlyRange = dateRange(todayISO(), "monthly");
  let weekDone = 0;
  let monthDone = 0;

  state.habits.forEach((habit) => {
    weekDone += completionRate(habit, weeklyRange).hits;
    monthDone += completionRate(habit, monthlyRange).hits;
  });

  const bestStreak = state.habits.reduce(
    (max, habit) => Math.max(max, currentStreak(habit)),
    0,
  );

  return {
    habitCount: state.habits.length,
    weekDone,
    monthDone,
    bestStreak,
  };
}

function renderMetrics() {
  const data = computeMetrics();

  metrics.innerHTML = "";
  const items = [
    { label: "Habits", value: data.habitCount },
    { label: "Weekly Completions", value: data.weekDone },
    { label: "Monthly Completions", value: data.monthDone },
    { label: "Best Current Streak", value: `${data.bestStreak} days` },
  ];

  items.forEach((item) => {
    const card = document.createElement("div");
    card.className = "metric";
    card.innerHTML = `<div class="value">${item.value}</div><div class="label">${item.label}</div>`;
    metrics.appendChild(card);
  });
}

function renderChart() {
  const ctx = document.getElementById("completionChart");
  const labels = state.habits.map((h) => h.name);
  const weeklyRange = dateRange(todayISO(), "weekly");
  const values = state.habits.map((h) => completionRate(h, weeklyRange).percent);

  if (state.chart) {
    state.chart.destroy();
  }

  state.chart = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "Weekly Completion %",
          data: values,
          borderRadius: 8,
          backgroundColor: ["#6C7DFF", "#22D3EE", "#34D399", "#A78BFA", "#F59E0B"],
        },
      ],
    },
    options: {
      plugins: {
        legend: {
          labels: { color: "#EEF3FF" },
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          max: 100,
          ticks: { color: "#EEF3FF" },
          grid: { color: "rgba(255, 255, 255, 0.08)" },
        },
        x: {
          ticks: { color: "#EEF3FF" },
          grid: { display: false },
        },
      },
    },
  });
}

function renderHabits() {
  habitList.innerHTML = "";
  habitCount.textContent = `${state.habits.length} habit${state.habits.length === 1 ? "" : "s"}`;

  const template = document.getElementById("habitItemTemplate");

  state.habits.forEach((habit) => {
    const node = template.content.cloneNode(true);
    node.querySelector(".habit-title").textContent = habit.name;
    node.querySelector(".habit-meta").textContent = `${habit.category} • ${habit.frequency} • ${habit.logs.length} completions`;

    node.querySelector(".mark-btn").addEventListener("click", () => logToday(habit.id));
    node.querySelector(".delete-btn").addEventListener("click", () => deleteHabit(habit.id));

    habitList.appendChild(node);
  });
}

function renderReport() {
  const mode = reportType.value;
  const dateValue = reportDate.value || todayISO();
  const range = dateRange(dateValue, mode);

  if (!state.habits.length) {
    reportOutput.innerHTML = "<p>No habits yet. Add habits to generate your report.</p>";
    return;
  }

  const lines = state.habits.map((habit) => {
    const stats = completionRate(habit, range);
    return {
      name: habit.name,
      stats,
      streak: currentStreak(habit),
      insight:
        stats.percent >= 80
          ? "Excellent consistency. Keep the momentum!"
          : stats.percent >= 50
            ? "Good progress. Try adding a fixed cue/time."
            : "Low consistency. Reduce friction and set smaller starter goals.",
    };
  });

  const avg = Math.round(
    lines.reduce((sum, line) => sum + line.stats.percent, 0) / lines.length,
  );

  const best = lines.reduce((acc, line) => (line.stats.percent > acc.stats.percent ? line : acc), lines[0]);

  reportOutput.innerHTML = `
    <h3>${mode === "weekly" ? "Weekly" : "Monthly"} Report</h3>
    <p><strong>Range:</strong> ${range.start} → ${range.end}</p>
    <p><strong>Average completion:</strong> ${avg}%</p>
    <p><strong>Top habit:</strong> ${best.name} (${best.stats.percent}%)</p>
    <ul>
      ${lines
        .map(
          (line) =>
            `<li><strong>${line.name}:</strong> ${line.stats.hits}/${line.stats.target} (${line.stats.percent}%) · Streak ${line.streak} · ${line.insight}</li>`,
        )
        .join("")}
    </ul>
  `;
}

function exportData() {
  const payload = JSON.stringify({ habits: state.habits }, null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "pulsehabits-export.json";
  anchor.click();
  URL.revokeObjectURL(url);
}

function seedDemoData() {
  const sample = [
    { name: "Drink Water", category: "Health", frequency: "daily" },
    { name: "Read 20 min", category: "Learning", frequency: "daily" },
    { name: "Workout", category: "Fitness", frequency: "weekly" },
  ];

  sample.forEach((habit) => addHabit(habit.name, habit.category, habit.frequency));

  const today = new Date();
  state.habits.forEach((habit, index) => {
    for (let i = 0; i < 18; i += 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      if (habit.frequency === "daily") {
        if ((i + index) % 3 !== 0) habit.logs.push(formatDate(d));
      } else if (i % 5 === 0) {
        habit.logs.push(formatDate(d));
      }
    }
    habit.logs = [...new Set(habit.logs)].sort();
  });

  saveState();
  render();
}

function render() {
  renderHabits();
  renderMetrics();
  renderChart();
  renderReport();
}

habitForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const name = habitName.value.trim();
  if (!name) return;

  addHabit(name, habitCategory.value, habitFrequency.value);
  habitForm.reset();
});

generateReportBtn.addEventListener("click", renderReport);
reportType.addEventListener("change", renderReport);
reportDate.addEventListener("change", renderReport);
exportBtn.addEventListener("click", exportData);
seedDataBtn.addEventListener("click", seedDemoData);

reportDate.value = todayISO();
loadState();
render();
