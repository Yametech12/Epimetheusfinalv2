import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { CheckSquare, Square, Calendar, Plus, X, Trash2, Edit3 } from 'lucide-react';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot, addDoc, updateDoc, deleteDoc, doc, orderBy } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { handleFirestoreError, OperationType } from '../utils/errorHandling';
import { toast } from 'sonner';
import { cn } from '../lib/utils';
import ConfirmModal from '../components/ConfirmModal';

interface Task {
  id: string;
  userId: string;
  dossierId?: string;
  text: string;
  priority: 'low' | 'medium' | 'high';
  dueDate?: string;
  category: 'communication' | 'physical' | 'logistics' | 'psychology';
  completed: boolean;
  createdAt: string;
}

import { sanitizeInput, isValidLength } from '../utils/security';

export default function TasksPage() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form State
  const [text, setText] = useState('');
  const [priority, setPriority] = useState<Task['priority']>('medium');
  const [dueDate, setDueDate] = useState('');
  const [category, setCategory] = useState<Task['category']>('communication');

  // Filter State
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('pending');
  const [sort, setSort] = useState<'dueDate' | 'priority'>('dueDate');

  useEffect(() => {
    if (!user) {
      setTasks([]);
      setIsLoading(false);
      return;
    }

    const q = query(
      collection(db, 'tasks'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Task[];
      setTasks(data);
      setIsLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'tasks');
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !user) return;

    // Sanitize inputs
    const sanitizedText = sanitizeInput(text);
    const sanitizedDueDate = sanitizeInput(dueDate);

    // Validate lengths
    if (!isValidLength(sanitizedText, 1, 1000)) {
      toast.error('Task description must be between 1 and 1000 characters');
      return;
    }

    if (editingId) {
      const docRef = doc(db, 'tasks', editingId);
      updateDoc(docRef, {
        text: sanitizedText,
        priority,
        dueDate: sanitizedDueDate,
        category
      }).then(() => {
        toast.success('Task updated');
      }).catch(error => {
        handleFirestoreError(error, OperationType.UPDATE, 'tasks');
        toast.error('Failed to update task');
      });
    } else {
      addDoc(collection(db, 'tasks'), {
        userId: user.uid,
        text: sanitizedText,
        priority,
        dueDate: sanitizedDueDate,
        category,
        completed: false,
        createdAt: new Date().toISOString()
      }).then(() => {
        toast.success('Task created');
      }).catch(error => {
        handleFirestoreError(error, OperationType.CREATE, 'tasks');
        toast.error('Failed to create task');
      });
    }
    closeModal();
  };

  const toggleTask = (task: Task) => {
    updateDoc(doc(db, 'tasks', task.id), {
      completed: !task.completed
    }).catch(error => {
      handleFirestoreError(error, OperationType.UPDATE, 'tasks');
      toast.error('Failed to update task');
    });
  };

  const handleDelete = (id: string) => {
    deleteDoc(doc(db, 'tasks', id)).then(() => {
      toast.success('Task deleted');
    }).catch(error => {
      handleFirestoreError(error, OperationType.DELETE, 'tasks');
      toast.error('Failed to delete task');
    });
  };

  const handleEdit = (task: Task) => {
    setEditingId(task.id);
    setText(task.text);
    setPriority(task.priority);
    setDueDate(task.dueDate || '');
    setCategory(task.category);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
    setText('');
    setPriority('medium');
    setDueDate('');
    setCategory('communication');
  };

  const filteredTasks = tasks
    .filter(t => filter === 'all' ? true : filter === 'completed' ? t.completed : !t.completed)
    .sort((a, b) => {
      if (sort === 'priority') {
        const pMap = { high: 3, medium: 2, low: 1 };
        return pMap[b.priority] - pMap[a.priority];
      } else {
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      }
    });

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-4xl mx-auto space-y-8"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between border-b border-white/10 pb-6 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-2 h-2 bg-accent-primary rounded-full animate-pulse" />
            <span className="text-xs font-mono text-accent-primary tracking-widest uppercase">Task Engine</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-black tracking-tighter text-white uppercase">
            Strategic Tasks
          </h1>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="mt-4 md:mt-0 px-6 py-3 rounded-xl accent-gradient text-white font-bold shadow-lg shadow-accent-primary/20 hover:scale-[1.02] transition-all flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          New Task
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <div className="flex bg-mystic-900 p-1 rounded-xl border border-white/5">
          {(['all', 'pending', 'completed'] as const).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-bold capitalize transition-all",
                filter === f ? "bg-accent-primary/20 text-accent-primary shadow-sm" : "text-slate-400 hover:text-slate-200"
              )}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="flex bg-mystic-900 p-1 rounded-xl border border-white/5">
          {(['dueDate', 'priority'] as const).map(s => (
            <button
              key={s}
              onClick={() => setSort(s)}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-bold capitalize transition-all",
                sort === s ? "bg-white/10 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
              )}
            >
              Sort by {s === 'dueDate' ? 'Date' : 'Priority'}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="text-center py-12 text-slate-500">Loading tasks...</div>
      ) : filteredTasks.length === 0 ? (
        <div className="glass-card p-12 text-center space-y-4">
          <CheckSquare className="w-12 h-12 text-slate-600 mx-auto" />
          <h3 className="text-xl font-bold text-white">No Tasks Found</h3>
          <p className="text-slate-400">You have no tasks matching the current filters.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredTasks.map(task => (
            <div 
              key={task.id} 
              className={cn(
                "glass-card p-5 grid grid-cols-[auto_1fr_auto] items-center gap-6 transition-all duration-300",
                task.completed ? "opacity-50" : "hover:border-accent-primary/30"
              )}
            >
              <button 
                onClick={() => toggleTask(task)}
                className="text-slate-400 hover:text-accent-primary transition-colors shrink-0"
              >
                {task.completed ? (
                  <CheckSquare className="w-7 h-7 text-accent-primary" />
                ) : (
                  <Square className="w-7 h-7" />
                )}
              </button>
              
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <span className={cn(
                    "text-[10px] font-black uppercase tracking-[0.2em] px-2 py-1 rounded-md",
                    task.priority === 'high' ? "bg-red-500/20 text-red-400" :
                    task.priority === 'medium' ? "bg-yellow-500/20 text-yellow-400" :
                    "bg-green-500/20 text-green-400"
                  )}>
                    {task.priority}
                  </span>
                  <span className="text-[10px] font-black uppercase tracking-[0.2em] px-2 py-1 rounded-md bg-white/5 text-slate-500">
                    {task.category}
                  </span>
                  {task.dueDate && (
                    <span className="text-[10px] font-black uppercase tracking-[0.2em] px-2 py-1 rounded-md bg-accent-primary/10 text-accent-primary flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {new Date(task.dueDate).toLocaleDateString()}
                    </span>
                  )}
                </div>
                <p className={cn(
                  "text-lg font-medium leading-relaxed",
                  task.completed ? "line-through text-slate-500" : "text-slate-200"
                )}>
                  {task.text}
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => handleEdit(task)}
                  className="p-2.5 text-slate-600 hover:text-white hover:bg-white/5 rounded-lg transition-all"
                  title="Edit Task"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setConfirmDeleteId(task.id)}
                  className="p-2.5 text-slate-600 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                  title="Delete Task"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Task Modal */}
      <ConfirmModal
        isOpen={!!confirmDeleteId}
        onClose={() => setConfirmDeleteId(null)}
        onConfirm={() => confirmDeleteId && handleDelete(confirmDeleteId)}
        title="Delete Task"
        message="Are you sure you want to delete this task? This action cannot be undone."
        confirmText="Delete"
        variant="danger"
      />

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-lg bg-mystic-950 border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="p-6 border-b border-white/10 flex items-center justify-between">
              <h2 className="text-xl font-bold text-white">
                {editingId ? 'Edit Task' : 'New Task'}
              </h2>
              <button onClick={closeModal} className="text-slate-500 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              <div className="space-y-2">
                <label htmlFor="task-text" className="text-xs font-bold text-slate-500 uppercase tracking-widest">Task Description</label>
                <textarea
                  id="task-text"
                  name="text"
                  required
                  value={text}
                  onChange={e => setText(e.target.value)}
                  className="w-full bg-mystic-900 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-accent-primary/50 transition-colors resize-none h-24"
                  placeholder="e.g., Wait 24 hours before responding to her last message."
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label htmlFor="task-priority" className="text-xs font-bold text-slate-500 uppercase tracking-widest">Priority</label>
                  <select
                    id="task-priority"
                    name="priority"
                    value={priority}
                    onChange={e => setPriority(e.target.value as any)}
                    className="w-full bg-mystic-900 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-accent-primary/50 transition-colors"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label htmlFor="task-category" className="text-xs font-bold text-slate-500 uppercase tracking-widest">Category</label>
                  <select
                    id="task-category"
                    name="category"
                    value={category}
                    onChange={e => setCategory(e.target.value as any)}
                    className="w-full bg-mystic-900 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-accent-primary/50 transition-colors"
                  >
                    <option value="communication">Communication</option>
                    <option value="physical">Physical</option>
                    <option value="logistics">Logistics</option>
                    <option value="psychology">Psychology</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="task-dueDate" className="text-xs font-bold text-slate-500 uppercase tracking-widest">Due Date (Optional)</label>
                <input
                  id="task-dueDate"
                  name="dueDate"
                  type="date"
                  value={dueDate}
                  onChange={e => setDueDate(e.target.value)}
                  className="w-full bg-mystic-900 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-accent-primary/50 transition-colors"
                />
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-6 py-3 rounded-xl font-bold text-slate-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-3 rounded-xl accent-gradient text-white font-bold shadow-lg shadow-accent-primary/20 hover:scale-[1.02] transition-all"
                >
                  {editingId ? 'Save Changes' : 'Create Task'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
}
