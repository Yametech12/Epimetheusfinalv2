import { useState, useEffect } from 'react';
import { 
  Activity, Target, BookOpen, 
  TrendingUp, Shield, MessageSquare, Map,
  ChevronRight, Clock, Eye, CheckCircle2,
  PieChart as PieChartIcon, BarChart3, LineChart as LineChartIcon
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { db } from '../lib/firebase';
import { collection, query, where, getDocs, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import { personalityTypes } from '../data/personalityTypes';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip as RechartsTooltip, 
  Cell,
  AreaChart,
  Area,
  CartesianGrid,
  PieChart,
  Pie
} from 'recharts';

export default function DashboardPage() {
  const { user } = useAuth();
  const [recentAnalyses, setRecentAnalyses] = useState<any[]>([]);
  const [stats, setStats] = useState({
    totalAnalyses: 0,
    mostCommonType: 'N/A',
    practiceScore: 0,
    activeDossiers: 0,
    pendingTasks: 0,
    completedTasks: 0,
    profilesViewed: 0
  });
  const [analytics, setAnalytics] = useState<{
    scoreHistory: any[];
    typeDistribution: any[];
    taskCompletion: any[];
  }>({
    scoreHistory: [],
    typeDistribution: [],
    taskCompletion: []
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchDashboardData() {
      if (!user) return;
      try {
        // Fetch recent analyses (from oracle_analyses)
        const oracleQ = query(
          collection(db, 'oracle_analyses'),
          where('userId', '==', user.uid),
          orderBy('timestamp', 'desc'),
          limit(5)
        );
        const oracleSnapshot = await getDocs(oracleQ);
        const recentOracles = oracleSnapshot.docs.map(doc => ({ 
          id: doc.id, 
          ...doc.data(),
          type: 'oracle'
        }));
        setRecentAnalyses(recentOracles);

        // Fetch all calibrations (quiz results)
        const calibQ = query(collection(db, 'calibrations'), where('userId', '==', user.uid));
        const calibSnapshot = await getDocs(calibQ);
        const allCalibs = calibSnapshot.docs.map(doc => doc.data());

        // Fetch all oracle analyses for analytics
        const allOracleQ = query(collection(db, 'oracle_analyses'), where('userId', '==', user.uid), orderBy('timestamp', 'asc'));
        const allOracleSnapshot = await getDocs(allOracleQ);
        const allOracles = allOracleSnapshot.docs.map(doc => ({
          ...doc.data(),
          timestamp: doc.data().timestamp?.toDate() || new Date()
        }));
        
        // 1. Calculate Score History (Average Confidence over time)
        const scoreByDate: Record<string, { total: number, count: number }> = {};
        allOracles.forEach((o: any) => {
          const date = o.timestamp.toLocaleDateString('default', { month: 'short', day: 'numeric' });
          const confidence = o.result?.confidence || 0;
          if (!scoreByDate[date]) {
            scoreByDate[date] = { total: 0, count: 0 };
          }
          scoreByDate[date].total += confidence;
          scoreByDate[date].count += 1;
        });

        const scoreHistory = Object.entries(scoreByDate).map(([date, data]) => ({
          date,
          score: Math.round(data.total / data.count)
        })).slice(-7); // Last 7 days of activity

        // 2. Calculate Type Distribution (Combined)
        const typeCounts: Record<string, number> = {};
        [...allCalibs, ...allOracles].forEach((a: any) => {
          if (a.typeId) {
            typeCounts[a.typeId] = (typeCounts[a.typeId] || 0) + 1;
          }
        });
        
        const typeDistribution = Object.entries(typeCounts)
          .map(([name, value]) => ({ name, value }))
          .sort((a, b) => b.value - a.value)
          .slice(0, 5); // Top 5 types

        let mostCommon = 'N/A';
        if (typeDistribution.length > 0) {
          mostCommon = typeDistribution[0].name;
        }

        // 3. Task Completion by Category
        const taskQ = query(collection(db, 'tasks'), where('userId', '==', user.uid));
        const taskSnapshot = await getDocs(taskQ);
        const allTasks = taskSnapshot.docs.map(doc => doc.data());

        const taskByCategory: Record<string, { total: number, completed: number }> = {};
        allTasks.forEach((t: any) => {
          const cat = t.category || 'other';
          if (!taskByCategory[cat]) {
            taskByCategory[cat] = { total: 0, completed: 0 };
          }
          taskByCategory[cat].total += 1;
          if (t.completed) {
            taskByCategory[cat].completed += 1;
          }
        });

        const taskCompletion = Object.entries(taskByCategory).map(([name, data]) => ({
          name: name.charAt(0).toUpperCase() + name.slice(1),
          rate: Math.round((data.completed / data.total) * 100),
          total: data.total
        }));

        // Fetch Dossiers count
        const dossierQ = query(collection(db, 'dossiers'), where('userId', '==', user.uid));
        const dossierSnapshot = await getDocs(dossierQ);
        const activeDossiers = dossierSnapshot.size;

        // Get practice stats from Firestore
        let practiceScore = 0;
        let profilesViewed = 0;
        try {
          const statsRef = doc(db, 'user_stats', user.uid);
          const statsSnap = await getDoc(statsRef);
          if (statsSnap.exists()) {
            const data = statsSnap.data();
            practiceScore = data.practice?.score || 0;
            profilesViewed = data.profilesViewed || 0;
          }
        } catch (err) {
          console.error("Error fetching user stats:", err);
        }

        setStats({
          totalAnalyses: allCalibs.length + allOracles.length,
          mostCommonType: mostCommon,
          practiceScore,
          activeDossiers,
          pendingTasks: allTasks.filter((t: any) => !t.completed).length,
          completedTasks: allTasks.filter((t: any) => t.completed).length,
          profilesViewed
        });

        setAnalytics({
          scoreHistory,
          typeDistribution,
          taskCompletion
        });

      } catch (error) {
        console.error("Error fetching dashboard data:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchDashboardData();
  }, [user]);

  const COLORS = ['#F27D26', '#3b82f6', '#10b981', '#8b5cf6', '#f59e0b'];

  const quickActions = [
    { title: 'New Analysis', icon: Target, path: '/calibration', color: 'text-accent-primary', bg: 'bg-accent-primary/10' },
    { title: 'Live Wingman', icon: MessageSquare, path: '/wingman', color: 'text-emerald-400', bg: 'bg-emerald-400/10' },
    { title: 'Field Reports', icon: Map, path: '/field-guide', color: 'text-amber-400', bg: 'bg-amber-400/10' },
    { title: 'Encyclopedia', icon: BookOpen, path: '/encyclopedia', color: 'text-blue-400', bg: 'bg-blue-400/10' },
    { title: 'Identify Type', icon: Eye, path: '/profiler', color: 'text-purple-400', bg: 'bg-purple-400/10' },
    { title: 'New Dossier', icon: Shield, path: '/dossiers?action=new', color: 'text-rose-400', bg: 'bg-rose-400/10' },
    { title: 'Decrypt Text', icon: MessageSquare, path: '/decryptor', color: 'text-cyan-400', bg: 'bg-cyan-400/10' },
    { title: 'Knowledge Quiz', icon: Target, path: '/quiz', color: 'text-indigo-400', bg: 'bg-indigo-400/10' },
  ];

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Command Center</h1>
          <p className="text-slate-400 mt-1">Welcome back, Operative.</p>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="glass-card p-6 flex flex-col justify-center gap-2 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-accent-primary/5 blur-2xl rounded-full pointer-events-none" />
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400 font-medium uppercase tracking-widest font-mono">Operative Level</p>
            <div className="p-2 rounded-lg bg-accent-primary/10 text-accent-primary">
              <Shield className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-end gap-2">
            <p className="text-4xl font-black text-white font-mono">
              {loading ? '-' : Math.floor((stats.totalAnalyses * 50 + stats.practiceScore + stats.profilesViewed * 10 + stats.completedTasks * 20) / 500) + 1}
            </p>
            <p className="text-sm text-slate-500 font-medium mb-1 font-mono">
              {loading ? '' : `${(stats.totalAnalyses * 50 + stats.practiceScore + stats.profilesViewed * 10 + stats.completedTasks * 20) % 500} / 500 XP`}
            </p>
          </div>
          <div className="w-full h-1.5 bg-white/5 rounded-full mt-2 overflow-hidden">
            <div 
              className="h-full bg-accent-primary transition-all duration-1000 ease-out"
              style={{ width: `${loading ? 0 : (((stats.totalAnalyses * 50 + stats.practiceScore + stats.profilesViewed * 10 + stats.completedTasks * 20) % 500) / 500) * 100}%` }}
            />
          </div>
        </div>
        <div className="glass-card p-6 flex items-center gap-4">
          <div className="p-4 rounded-xl bg-accent-primary/10 text-accent-primary">
            <Activity className="w-8 h-8" />
          </div>
          <div>
            <p className="text-sm text-slate-400 font-medium font-mono uppercase tracking-widest">Calibrations</p>
            <p className="text-3xl font-bold font-mono">{loading ? '-' : stats.totalAnalyses}</p>
          </div>
        </div>
        <div className="glass-card p-6 flex items-center gap-4">
          <div className="p-4 rounded-xl bg-blue-500/10 text-blue-400">
            <Eye className="w-8 h-8" />
          </div>
          <div>
            <p className="text-sm text-slate-400 font-medium font-mono uppercase tracking-widest">Profiles Viewed</p>
            <p className="text-3xl font-bold font-mono">{loading ? '-' : stats.profilesViewed}</p>
          </div>
        </div>
        <div className="glass-card p-6 flex items-center gap-4">
          <div className="p-4 rounded-xl bg-emerald-500/10 text-emerald-400">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div>
            <p className="text-sm text-slate-400 font-medium font-mono uppercase tracking-widest">Tasks Completed</p>
            <p className="text-3xl font-bold font-mono">{loading ? '-' : stats.completedTasks}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Content Area */}
        <div className="lg:col-span-2 space-y-8">
          {/* Quick Actions */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {quickActions.map((action, i) => (
              <Link 
                key={i} 
                to={action.path}
                className="glass-card p-4 flex flex-col items-center justify-center gap-3 hover:bg-white/5 transition-colors text-center group"
              >
                <div className={`p-3 rounded-xl ${action.bg} ${action.color} group-hover:scale-110 transition-transform`}>
                  <action.icon className="w-6 h-6" />
                </div>
                <span className="text-sm font-medium text-slate-300">{action.title}</span>
              </Link>
            ))}
          </div>

          {/* Recent Activity */}
          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <Clock className="w-5 h-5 text-accent-primary" />
                Recent Calibrations
              </h2>
              <Link to="/calibration" className="text-sm text-accent-primary hover:underline flex items-center gap-1">
                View All <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
            
            {loading ? (
              <div className="flex justify-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-accent-primary"></div>
              </div>
            ) : recentAnalyses.length > 0 ? (
              <div className="space-y-4">
                {recentAnalyses.map((analysis) => {
                  const profile = personalityTypes.find(p => p.id === analysis.typeId);
                  return (
                    <div key={analysis.id} className="p-4 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-lg bg-accent-primary/20 flex items-center justify-center font-bold text-accent-primary">
                          {analysis.typeId || '?'}
                        </div>
                        <div>
                          <h3 className="font-bold text-slate-200">{profile?.name || 'Unknown Type'}</h3>
                          <p className="text-sm text-slate-300 line-clamp-1">{analysis.scenarioSummary || 'Manual Calibration'}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-slate-400">
                          {analysis.timestamp ? new Date(analysis.timestamp.toDate()).toLocaleDateString() : 'Recent'}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-8 text-slate-400">
                <Target className="w-12 h-12 mx-auto mb-3 opacity-20" />
                <p>No recent calibrations found.</p>
                <Link to="/calibration" className="text-accent-primary hover:underline mt-2 inline-block">
                  Start your first scan
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-8">
          {/* Daily Intel */}
          <div className="glass-card p-6">
            <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
              <Shield className="w-5 h-5 text-emerald-400" />
              Daily Intel
            </h2>
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                <h3 className="font-bold text-emerald-400 text-sm mb-1">Tip of the Day</h3>
                <p className="text-sm text-slate-300">
                  When dealing with an Idealist (NDI/NSI), focus on painting a picture of the future before trying to build deep comfort.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20">
                <h3 className="font-bold text-blue-400 text-sm mb-1">System Update</h3>
                <p className="text-sm text-slate-300">
                  New Field Reports have been added. Check the Field Guide to learn from other operatives.
                </p>
              </div>
            </div>
          </div>

          {/* Progress Tracker & Analytics */}
          <div className="glass-card p-6">
            <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-amber-400" />
              Your Progress & Analytics
            </h2>
            
            <div className="space-y-10">
              {/* 1. Calibration Scores Over Time */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-300 uppercase tracking-widest flex items-center gap-2">
                    <LineChartIcon className="w-4 h-4 text-blue-400" />
                    Average Calibration Confidence
                  </h3>
                  <span className="text-xs text-slate-400">Last 7 Days</span>
                </div>
                <div className="h-48 w-full">
                  {analytics.scoreHistory.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={analytics.scoreHistory} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                        <XAxis 
                          dataKey="date" 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fill: '#64748b', fontSize: 10 }}
                        />
                        <YAxis 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fill: '#64748b', fontSize: 10 }}
                          domain={[0, 100]}
                        />
                        <RechartsTooltip 
                          contentStyle={{ 
                            backgroundColor: '#0f172a', 
                            border: '1px solid rgba(255,255,255,0.1)',
                            borderRadius: '8px',
                            fontSize: '12px'
                          }}
                        />
                        <Area 
                          type="monotone" 
                          dataKey="score" 
                          stroke="#3b82f6" 
                          strokeWidth={2}
                          fillOpacity={1} 
                          fill="url(#colorScore)" 
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center border border-dashed border-white/10 rounded-xl">
                      <p className="text-xs text-slate-400 italic">Insufficient data for trend analysis</p>
                    </div>
                  )}
                </div>
              </div>

              {/* 2. Archetype Distribution */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-slate-300 uppercase tracking-widest flex items-center gap-2">
                    <PieChartIcon className="w-4 h-4 text-accent-primary" />
                    Top Archetypes
                  </h3>
                  <div className="h-48 w-full">
                    {analytics.typeDistribution.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={analytics.typeDistribution}
                            cx="50%"
                            cy="50%"
                            innerRadius={40}
                            outerRadius={70}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {analytics.typeDistribution.map((_, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <RechartsTooltip 
                            contentStyle={{ 
                              backgroundColor: '#0f172a', 
                              border: '1px solid rgba(255,255,255,0.1)',
                              borderRadius: '8px',
                              fontSize: '12px'
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center border border-dashed border-white/10 rounded-xl">
                        <p className="text-xs text-slate-400 italic">No calibrations yet</p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-slate-300 uppercase tracking-widest flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-emerald-400" />
                    Task Completion Rate
                  </h3>
                  <div className="h-48 w-full">
                    {analytics.taskCompletion.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analytics.taskCompletion} layout="vertical" margin={{ left: -10, right: 20 }}>
                          <XAxis type="number" hide domain={[0, 100]} />
                          <YAxis 
                            dataKey="name" 
                            type="category" 
                            axisLine={false} 
                            tickLine={false} 
                            tick={{ fill: '#94a3b8', fontSize: 10 }}
                            width={80}
                          />
                          <RechartsTooltip 
                            cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                            contentStyle={{ 
                              backgroundColor: '#0f172a', 
                              border: '1px solid rgba(255,255,255,0.1)',
                              borderRadius: '8px',
                              fontSize: '12px'
                            }}
                          />
                          <Bar dataKey="rate" radius={[0, 4, 4, 0]}>
                            {analytics.taskCompletion.map((_, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[(index + 2) % COLORS.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center border border-dashed border-white/10 rounded-xl">
                        <p className="text-xs text-slate-500 italic">No tasks assigned</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Mastery Bars */}
              <div className="space-y-4 pt-6 border-t border-white/5">
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-slate-400">Calibration Mastery</span>
                    <span className="text-accent-primary font-bold">
                      {Math.min(100, Math.floor((stats.totalAnalyses / 20) * 100))}%
                    </span>
                  </div>
                  <div className="w-full bg-white/10 rounded-full h-2">
                    <div 
                      className="bg-accent-primary h-2 rounded-full transition-all duration-1000" 
                      style={{ width: `${Math.min(100, (stats.totalAnalyses / 20) * 100)}%` }}
                    ></div>
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-slate-400">Field Experience</span>
                    <span className="text-emerald-400 font-bold">
                      {Math.min(100, Math.floor((stats.completedTasks / 10) * 100))}%
                    </span>
                  </div>
                  <div className="w-full bg-white/10 rounded-full h-2">
                    <div 
                      className="bg-emerald-400 h-2 rounded-full transition-all duration-1000" 
                      style={{ width: `${Math.min(100, (stats.completedTasks / 10) * 100)}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
