import { useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";

interface Task {
  id: string;
  title: string;
  done: boolean;
}

const INITIAL_TASKS: Task[] = [
  { id: "1", title: "Revisar arquitetura de componentes", done: true },
  { id: "2", title: "Implementar filtro por status", done: false },
  { id: "3", title: "Testar responsividade mobile", done: false },
];

export default function App() {
  const [tasks, setTasks] = useState<Task[]>(INITIAL_TASKS);
  const [input, setInput] = useState("");

  function addTask(e: React.FormEvent) {
    e.preventDefault();
    const title = input.trim();
    if (!title) return;
    setTasks((prev) => [
      { id: String(Date.now()), title, done: false },
      ...prev,
    ]);
    setInput("");
  }

  function toggleTask(id: string) {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t))
    );
  }

  function removeTask(id: string) {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }

  const remaining = tasks.filter((t) => !t.done).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10">
      <div className="max-w-xl mx-auto">
        <header className="flex items-baseline justify-between border-b border-slate-800 pb-4 mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Sprint Atual</h1>
          <span className="text-sm text-slate-400 tabular-nums">
            {remaining} pendentes · {tasks.length} total
          </span>
        </header>

        <form onSubmit={addTask} className="flex gap-2 mb-6">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Adicionar nova tarefa..."
            className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            Adicionar
          </button>
        </form>

        <ul className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl bg-slate-900/50">
          {tasks.length === 0 ? (
            <li className="p-8 text-center text-sm text-slate-500">
              Nenhuma tarefa na lista.
            </li>
          ) : (
            tasks.map((task) => (
              <li
                key={task.id}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-900 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => toggleTask(task.id)}
                  className="flex items-center gap-3 text-left flex-1 min-w-0"
                >
                  <span
                    className={
                      "w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors " +
                      (task.done
                        ? "bg-blue-600 border-blue-600 text-white"
                        : "border-slate-700 bg-slate-950")
                    }
                  >
                    {task.done && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <span
                    className={
                      "text-sm truncate " +
                      (task.done ? "line-through text-slate-500" : "text-slate-100")
                    }
                  >
                    {task.title}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => removeTask(task.id)}
                  aria-label="Remover tarefa"
                  className="p-1.5 text-slate-500 hover:text-red-400 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}