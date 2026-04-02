import { useState, useEffect } from 'react';
import { Shield, Users, User, FileText, Trash2, Search, MessageSquare } from 'lucide-react';
import { db } from '../lib/firebase';
import { collection, getDocs, doc, updateDoc, deleteDoc, query, orderBy } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

interface UserData {
  id: string;
  email: string;
  displayName: string;
  role: string;
  photoURL?: string;
  createdAt?: any;
}

interface FieldReport {
  id: string;
  userId: string;
  author: string;
  type: string;
  scenario: string;
  action: string;
  result: string;
  timestamp: any;
  likes: number;
  commentCount?: number;
}

interface Feedback {
  id: string;
  userId?: string;
  userName?: string;
  email?: string;
  type: string;
  message: string;
  createdAt: any;
  url?: string;
  userAgent?: string;
}

export default function AdminDashboard() {
  const { userData } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'users' | 'reports' | 'feedback' | 'system'>('users');
  const [users, setUsers] = useState<UserData[]>([]);
  const [reports, setReports] = useState<FieldReport[]>([]);
  const [feedbacks, setFeedbacks] = useState<Feedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (userData && userData.role !== 'admin') {
      toast.error("Unauthorized access.");
      navigate('/');
      return;
    }
    fetchData();
  }, [activeTab, userData, navigate]);

  const fetchData = async () => {
    setLoading(true);
    try {
      if (activeTab === 'users') {
        const usersSnapshot = await getDocs(collection(db, 'users'));
        const usersData = usersSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as UserData[];
        setUsers(usersData);
      } else if (activeTab === 'reports') {
        const reportsQuery = query(collection(db, 'field_reports'), orderBy('timestamp', 'desc'));
        const reportsSnapshot = await getDocs(reportsQuery);
        const reportsData = reportsSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as FieldReport[];
        setReports(reportsData);
      } else if (activeTab === 'feedback') {
        const feedbackQuery = query(collection(db, 'feedback'), orderBy('createdAt', 'desc'));
        const feedbackSnapshot = await getDocs(feedbackQuery);
        const feedbackData = feedbackSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as Feedback[];
        setFeedbacks(feedbackData);
      }
    } catch (error: any) {
      console.error("Error fetching admin data:", error);
      toast.error("Failed to load data. Check permissions.");
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = (userId: string, newRole: string) => {
    updateDoc(doc(db, 'users', userId), { role: newRole }).then(() => {
      setUsers(users.map(u => u.id === userId ? { ...u, role: newRole } : u));
      toast.success("User role updated successfully.");
    }).catch(error => {
      console.error("Error updating role:", error);
      toast.error("Failed to update role.");
    });
  };

  const handleDeleteReport = (reportId: string) => {
    if (!window.confirm("Are you sure you want to delete this report?")) return;
    deleteDoc(doc(db, 'field_reports', reportId)).then(() => {
      setReports(reports.filter(r => r.id !== reportId));
      toast.success("Report deleted successfully.");
    }).catch(error => {
      console.error("Error deleting report:", error);
      toast.error("Failed to delete report.");
    });
  };

  const handleDeleteFeedback = (feedbackId: string) => {
    if (!window.confirm("Are you sure you want to delete this feedback?")) return;
    deleteDoc(doc(db, 'feedback', feedbackId)).then(() => {
      setFeedbacks(feedbacks.filter(f => f.id !== feedbackId));
      toast.success("Feedback deleted successfully.");
    }).catch(error => {
      console.error("Error deleting feedback:", error);
      toast.error("Failed to delete feedback.");
    });
  };

  const filteredUsers = users.filter(u => 
    u.email?.toLowerCase().includes(searchQuery.toLowerCase()) || 
    u.displayName?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredReports = reports.filter(r => 
    r.scenario?.toLowerCase().includes(searchQuery.toLowerCase()) || 
    r.action?.toLowerCase().includes(searchQuery.toLowerCase()) || 
    r.result?.toLowerCase().includes(searchQuery.toLowerCase()) || 
    r.author?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    r.type?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredFeedbacks = feedbacks.filter(f => 
    f.message?.toLowerCase().includes(searchQuery.toLowerCase()) || 
    f.userName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    f.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    f.type?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const renderContent = () => {
    if (loading) {
      return (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-accent-primary"></div>
        </div>
      );
    }

    switch (activeTab) {
      case 'users':
        return (
          <div className="glass-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 bg-white/5">
                    <th className="p-4 text-sm font-bold text-slate-400 uppercase tracking-wider">User</th>
                    <th className="p-4 text-sm font-bold text-slate-400 uppercase tracking-wider">Email</th>
                    <th className="p-4 text-sm font-bold text-slate-400 uppercase tracking-wider">ID & Joined</th>
                    <th className="p-4 text-sm font-bold text-slate-400 uppercase tracking-wider">Role</th>
                    <th className="p-4 text-sm font-bold text-slate-400 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-white/5 transition-colors">
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-mystic-800 flex items-center justify-center overflow-hidden">
                            {u.photoURL ? (
                              <img src={u.photoURL} alt={u.displayName} className="w-full h-full object-cover" />
                            ) : (
                              <User className="w-4 h-4 text-slate-500" />
                            )}
                          </div>
                          <span className="font-medium text-white">{u.displayName || 'Unknown User'}</span>
                        </div>
                      </td>
                      <td className="p-4 text-slate-300">{u.email}</td>
                      <td className="p-4">
                        <div className="flex flex-col">
                          <span className="text-xs text-slate-400 font-mono">{u.id}</span>
                          <span className="text-xs text-slate-500">
                            {u.createdAt?.toDate ? u.createdAt.toDate().toLocaleDateString() : 'Unknown'}
                          </span>
                        </div>
                      </td>
                      <td className="p-4">
                        <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                          u.role === 'admin' ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                        }`}>
                          {u.role || 'user'}
                        </span>
                      </td>
                      <td className="p-4">
                        <label htmlFor={`user-role-${u.id}`} className="sr-only">Change role for {u.displayName}</label>
                        <select
                          id={`user-role-${u.id}`}
                          name={`user-role-${u.id}`}
                          value={u.role || 'user'}
                          onChange={(e) => handleRoleChange(u.id, e.target.value)}
                          className="bg-mystic-900 border border-white/10 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-accent-primary"
                        >
                          <option value="user">User</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-500">No users found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      case 'reports':
        return (
          <div className="space-y-4">
            {filteredReports.map((report) => (
              <div key={report.id} className="glass-card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-mystic-800 flex items-center justify-center">
                      <User className="w-5 h-5 text-slate-500" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-white">{report.author || 'Anonymous'}</h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-accent-primary/20 text-accent-primary border border-accent-primary/30">
                          {report.type}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {report.timestamp?.toDate ? report.timestamp.toDate().toLocaleString() : 'Unknown date'} • ID: {report.id} • User ID: {report.userId}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteReport(report.id)}
                    className="p-2 text-slate-400 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
                    title="Delete Report"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
                
                <div className="space-y-3">
                  <div className="bg-white/5 p-4 rounded-xl border border-white/10">
                    <h4 className="text-sm font-semibold text-accent-primary mb-1">Scenario</h4>
                    <p className="text-slate-300 whitespace-pre-wrap">{report.scenario}</p>
                  </div>
                  <div className="bg-white/5 p-4 rounded-xl border border-white/10">
                    <h4 className="text-sm font-semibold text-accent-primary mb-1">Action</h4>
                    <p className="text-slate-300 whitespace-pre-wrap">{report.action}</p>
                  </div>
                  <div className="bg-white/5 p-4 rounded-xl border border-white/10">
                    <h4 className="text-sm font-semibold text-accent-primary mb-1">Result</h4>
                    <p className="text-slate-300 whitespace-pre-wrap">{report.result}</p>
                  </div>
                </div>
                
                <div className="flex items-center gap-4 text-xs text-slate-500 pt-2">
                  <span>Likes: {report.likes || 0}</span>
                  <span>Comments: {report.commentCount || 0}</span>
                </div>
              </div>
            ))}
            {filteredReports.length === 0 && (
              <div className="glass-card p-12 text-center text-slate-500">
                No field reports found.
              </div>
            )}
          </div>
        );
      case 'feedback':
        return (
          <div className="space-y-4">
            {filteredFeedbacks.map((feedback) => (
              <div key={feedback.id} className="glass-card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-mystic-800 flex items-center justify-center">
                      <MessageSquare className="w-5 h-5 text-slate-500" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-white">{feedback.userName || 'Anonymous'}</h3>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          feedback.type === 'bug' ? 'bg-red-500/20 text-red-400 border border-red-500/30' :
                          feedback.type === 'feature' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' :
                          feedback.type === 'praise' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                          'bg-slate-500/20 text-slate-400 border border-slate-500/30'
                        }`}>
                          {feedback.type}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">
                        {feedback.email || 'No email provided'} • {feedback.createdAt?.toDate ? feedback.createdAt.toDate().toLocaleString() : 'Unknown date'}
                      </p>
                      <p className="text-[10px] text-slate-500 font-mono mt-1">
                        ID: {feedback.id} {feedback.userId ? `• User ID: ${feedback.userId}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteFeedback(feedback.id)}
                    className="p-2 text-slate-400 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
                    title="Delete Feedback"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
                <div className="bg-white/5 p-4 rounded-xl border border-white/10">
                  <p className="text-slate-300 whitespace-pre-wrap">{feedback.message}</p>
                </div>
                <div className="flex flex-col gap-1">
                  {feedback.url && (
                    <p className="text-xs text-slate-500 break-all">
                      <span className="font-semibold">URL:</span> {feedback.url}
                    </p>
                  )}
                  {feedback.userAgent && (
                    <p className="text-xs text-slate-500 break-all">
                      <span className="font-semibold">User Agent:</span> {feedback.userAgent}
                    </p>
                  )}
                </div>
              </div>
            ))}
            {filteredFeedbacks.length === 0 && (
              <div className="glass-card p-12 text-center text-slate-500">
                No feedback found.
              </div>
            )}
          </div>
        );
      case 'system':
        return (
          <div className="space-y-6">
            <div className="glass-card p-8 space-y-6">
              <h2 className="text-2xl font-bold text-white flex items-center gap-3">
                <Shield className="w-6 h-6 text-accent-primary" />
                Firebase Configuration
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Project ID</p>
                  <div className="p-4 rounded-xl bg-white/5 border border-white/10 font-mono text-slate-300">
                    project-0072b519-b9bc-4a17-885
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Firestore Database ID</p>
                  <div className="p-4 rounded-xl bg-white/5 border border-white/10 font-mono text-slate-300">
                    ai-studio-fd80fc2b-07c2-4a1c-9ff3-91862d8bef76
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Auth Domain</p>
                  <div className="p-4 rounded-xl bg-white/5 border border-white/10 font-mono text-slate-300">
                    project-0072b519-b9bc-4a17-885.firebaseapp.com
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Storage Bucket</p>
                  <div className="p-4 rounded-xl bg-white/5 border border-white/10 font-mono text-slate-300">
                    project-0072b519-b9bc-4a17-885.firebasestorage.app
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex items-center gap-4 border-b border-white/10 pb-6">
        <div className="w-12 h-12 rounded-xl accent-gradient flex items-center justify-center">
          <Shield className="w-6 h-6 text-white" />
        </div>
        <div>
          <h1 className="text-3xl font-bold text-white">Admin Dashboard</h1>
          <p className="text-slate-400">Manage users and moderate community content.</p>
        </div>
      </div>

      <div className="flex gap-2 sm:gap-4 border-b border-white/10 pb-4 overflow-x-auto">
        <button
          onClick={() => setActiveTab('users')}
          className={`whitespace-nowrap shrink-0 px-4 sm:px-6 py-2 rounded-lg font-medium transition-all ${
            activeTab === 'users' 
              ? 'bg-accent-primary/20 text-accent-primary border border-accent-primary/30' 
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4" />
            User Management
          </div>
        </button>
        <button
          onClick={() => setActiveTab('reports')}
          className={`whitespace-nowrap shrink-0 px-4 sm:px-6 py-2 rounded-lg font-medium transition-all ${
            activeTab === 'reports' 
              ? 'bg-accent-primary/20 text-accent-primary border border-accent-primary/30' 
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4" />
            Content Moderation
          </div>
        </button>
        <button
          onClick={() => setActiveTab('feedback')}
          className={`whitespace-nowrap shrink-0 px-4 sm:px-6 py-2 rounded-lg font-medium transition-all ${
            activeTab === 'feedback' 
              ? 'bg-accent-primary/20 text-accent-primary border border-accent-primary/30' 
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4" />
            User Feedback
          </div>
        </button>
        <button
          onClick={() => setActiveTab('system')}
          className={`whitespace-nowrap shrink-0 px-4 sm:px-6 py-2 rounded-lg font-medium transition-all ${
            activeTab === 'system' 
              ? 'bg-accent-primary/20 text-accent-primary border border-accent-primary/30' 
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4" />
            System Info
          </div>
        </button>
      </div>

      <div className="relative">
        <label htmlFor="admin-search" className="sr-only">Search {activeTab}</label>
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
        <input
          id="admin-search"
          name="admin-search"
          type="text"
          placeholder={`Search ${activeTab === 'users' ? 'users' : activeTab === 'reports' ? 'reports' : 'feedback'}...`}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 text-white focus:outline-none focus:border-accent-primary/50 transition-colors"
        />
      </div>

      {renderContent()}
    </div>
  );
}
