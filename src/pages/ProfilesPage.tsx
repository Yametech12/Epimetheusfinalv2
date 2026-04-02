import { useEffect, useState, useMemo } from 'react';
import { personalityTypes } from '../data/personalityTypes';
import { Link } from 'react-router-dom';
import { 
  ChevronRight, Zap, Shield, Flame, Target, 
  User, Plus, Clock, Search, 
  Edit3, Phone, Instagram, Twitter, Info, Share2, Award, Star, BookOpen
} from 'lucide-react';
import ProfilePhotoUpload from '../components/ProfilePhotoUpload';
import ProfileCardModal from '../components/ProfileCardModal';
import { useAuth } from '../context/AuthContext';
import { db } from '../lib/firebase';
import { collection, query, where, getDocs, orderBy } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../utils/errorHandling';
import { toast } from 'sonner';
import EditProfileModal from '../components/EditProfileModal';
import { cn } from '../lib/utils';

type Assessment = {
  typeId: string;
  date: string;
  name: string;
};

export default function ProfilesPage() {
  const { user, userData } = useAuth();
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [fieldReports, setFieldReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  const achievements = useMemo(() => {
    const list = [];
    if (assessments.length >= 1) {
      list.push({ id: 'first_blood', name: 'First Calibration', icon: Target, color: 'text-blue-400', bg: 'bg-blue-400/10' });
    }
    if (assessments.length >= 5) {
      list.push({ id: 'apprentice', name: 'Apprentice Profiler', icon: Star, color: 'text-yellow-400', bg: 'bg-yellow-400/10' });
    }
    if (assessments.length >= 10) {
      list.push({ id: 'master', name: 'Master Profiler', icon: Award, color: 'text-purple-400', bg: 'bg-purple-400/10' });
    }
    if (userData?.bio) {
      list.push({ id: 'identity', name: 'Identity Established', icon: User, color: 'text-emerald-400', bg: 'bg-emerald-400/10' });
    }
    if (fieldReports.length >= 1) {
      list.push({ id: 'first_report', name: 'Field Operative', icon: BookOpen, color: 'text-orange-400', bg: 'bg-orange-400/10' });
    }
    if (fieldReports.length >= 5) {
      list.push({ id: 'veteran_reporter', name: 'Veteran Reporter', icon: Flame, color: 'text-red-400', bg: 'bg-red-400/10' });
    }
    return list;
  }, [assessments.length, userData, fieldReports.length]);
  
  // Assessment filtering
  const [assessmentFilter, setAssessmentFilter] = useState<'all' | 'tester' | 'investor' | 'direct' | 'judicious'>('all');

  const filteredAssessments = useMemo(() => {
    return assessments.filter(assessment => {
      const profile = personalityTypes.find(p => p.id === assessment.typeId);
      if (!profile) return false;
      
      if (assessmentFilter === 'all') return true;
      if (assessmentFilter === 'tester') return profile.combination.includes('Tester');
      if (assessmentFilter === 'investor') return profile.combination.toLowerCase().includes('investor');
      if (assessmentFilter === 'direct') return profile.combination.includes('Denier');
      if (assessmentFilter === 'judicious') return profile.combination.includes('Justifier');
      
      return true;
    });
  }, [assessments, assessmentFilter]);

  // Archetypes filtering
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'tester' | 'investor' | 'direct' | 'judicious'>('all');

  const filteredArchetypes = useMemo(() => {
    return personalityTypes.filter(type => {
      const matchesSearch = 
        type.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        type.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        type.combination.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesFilter = 
        activeFilter === 'all' ||
        (activeFilter === 'tester' && type.combination.includes('Tester')) ||
        (activeFilter === 'investor' && type.combination.toLowerCase().includes('investor')) ||
        (activeFilter === 'direct' && type.combination.includes('Denier')) ||
        (activeFilter === 'judicious' && type.combination.includes('Justifier'));

      return matchesSearch && matchesFilter;
    });
  }, [searchQuery, activeFilter]);

  useEffect(() => {
    async function fetchData() {
      if (!user) return;
      try {
        const q = query(
          collection(db, 'calibrations'),
          where('userId', '==', user.uid),
          orderBy('timestamp', 'desc')
        );
        const querySnapshot = await getDocs(q);
        const fetchedAssessments: Assessment[] = [];
        querySnapshot.forEach((doc) => {
          const data = doc.data();
          const profile = personalityTypes.find(p => p.id === data.typeId);
          if (profile) {
            fetchedAssessments.push({
              typeId: data.typeId,
              date: data.timestamp?.toDate().toISOString() || new Date().toISOString(),
              name: profile.name
            });
          }
        });
        
        setAssessments(fetchedAssessments);

        // Fetch field reports
        const qReports = query(
          collection(db, 'field_reports'),
          where('userId', '==', user.uid),
          orderBy('timestamp', 'desc')
        );
        const reportsSnapshot = await getDocs(qReports);
        setFieldReports(reportsSnapshot.docs.map(doc => doc.data()));

      } catch (error) {
        if (error instanceof Error && error.message.includes('offline')) {
          console.warn("Firestore is offline. Could not fetch data.");
          toast.error("Unable to load data while offline.");
        } else {
          toast.error("Failed to load data.");
          handleFirestoreError(error, OperationType.LIST, 'calibrations');
        }
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [user]);

  return (
    <div className="space-y-16 pb-24">
      {/* User Profile Section */}
      <div className="glass-card p-8 md:p-12 flex flex-col lg:flex-row items-center lg:items-start gap-12 relative overflow-hidden">
        <div className="absolute top-[-20%] right-[-10%] w-[40%] h-[140%] bg-accent-primary/5 blur-[100px] rounded-full pointer-events-none" />
        
        <div className="relative z-10 shrink-0 mx-auto lg:mx-0">
          <ProfilePhotoUpload />
        </div>
        
        <div className="relative z-10 flex flex-col items-center lg:items-start space-y-6 flex-grow w-full">
          <div className="space-y-4 flex flex-col items-center lg:items-start w-full">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-primary/10 border border-accent-primary/20 text-accent-primary text-[10px] font-bold uppercase tracking-widest">
              Operative Profile
            </div>
            <div className="flex flex-col lg:flex-row items-center gap-4 w-full justify-center lg:justify-start">
              <h2 className="text-3xl md:text-5xl font-display font-bold text-white leading-tight text-center lg:text-left break-words">
                {userData?.displayName || user?.displayName || 'Operative'}
              </h2>
              <button 
                onClick={() => setIsEditModalOpen(true)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold hover:bg-white/10 transition-all shrink-0"
              >
                <Edit3 className="w-3 h-3" />
                Edit Profile
              </button>
              <button 
                onClick={() => setIsShareModalOpen(true)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-accent-primary/10 border border-accent-primary/20 text-accent-primary text-xs font-bold hover:bg-accent-primary/20 transition-all shrink-0"
              >
                <Share2 className="w-3 h-3" />
                Share Card
              </button>
            </div>
            <p className="text-slate-400 font-mono text-sm text-center lg:text-left break-all w-full">
              {user?.email}
            </p>
          </div>

          {userData?.bio && (
            <p className="text-slate-300 text-lg max-w-2xl leading-relaxed italic text-center lg:text-left">
              "{userData.bio}"
            </p>
          )}

          <div className="flex flex-wrap justify-center lg:justify-start gap-6 pt-2">
            {userData?.contactInfo?.phone && (
              <div className="flex items-center gap-2 text-slate-400 text-sm">
                <Phone className="w-4 h-4 text-accent-primary" />
                {userData.contactInfo.phone}
              </div>
            )}
            {userData?.contactInfo?.instagram && (
              <div className="flex items-center gap-2 text-slate-400 text-sm">
                <Instagram className="w-4 h-4 text-accent-primary" />
                {userData.contactInfo.instagram}
              </div>
            )}
            {userData?.contactInfo?.twitter && (
              <div className="flex items-center gap-2 text-slate-400 text-sm">
                <Twitter className="w-4 h-4 text-accent-primary" />
                {userData.contactInfo.twitter}
              </div>
            )}
          </div>
        </div>
        
        <div className="relative z-10 flex flex-row lg:flex-col gap-4 w-full lg:w-auto">
          <div className="flex-1 text-center px-8 py-6 rounded-3xl bg-white/5 border border-white/10 backdrop-blur-md">
            <div className="text-4xl font-black text-accent-primary">{assessments.length}</div>
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-2">Analyses</div>
          </div>
          <div className="flex-1 text-center px-8 py-6 rounded-3xl bg-white/5 border border-white/10 backdrop-blur-md">
            <div className="text-4xl font-black text-white">{achievements.length}</div>
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-2">Badges</div>
          </div>
        </div>
      </div>

      {/* Achievements Section */}
      {achievements.length > 0 && (
        <div className="space-y-6">
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Award className="w-6 h-6 text-accent-primary" />
            Achievements
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {achievements.map((achievement) => (
              <div key={achievement.id} className="glass-card p-4 flex flex-col items-center text-center space-y-3 hover:border-accent-primary/30 transition-colors">
                <div className={cn("w-12 h-12 rounded-full flex items-center justify-center", achievement.bg)}>
                  <achievement.icon className={cn("w-6 h-6", achievement.color)} />
                </div>
                <span className="text-sm font-bold text-white">{achievement.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Assessment History Section */}
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1">
            <h2 className="text-3xl font-bold text-white tracking-tight">Target Assessments</h2>
            <p className="text-slate-300">Your history of analyzed profiles and tactical calibrations.</p>
          </div>
          <Link
            to="/assessment"
            className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl accent-gradient text-white font-bold shadow-xl shadow-accent-primary/20 hover:scale-105 active:scale-95 transition-all shrink-0"
          >
            <Plus className="w-5 h-5" />
            New Assessment
          </Link>
        </div>

        {assessments.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: 'All', icon: Info },
              { id: 'tester', label: 'Testers', icon: Target },
              { id: 'investor', label: 'Investors', icon: Zap },
              { id: 'direct', label: 'Direct', icon: Flame },
              { id: 'judicious', label: 'Judicious', icon: Shield },
            ].map((filter) => (
              <button
                key={filter.id}
                onClick={() => setAssessmentFilter(filter.id as any)}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all border",
                  assessmentFilter === filter.id 
                    ? "bg-accent-primary border-accent-primary text-white shadow-lg shadow-accent-primary/20" 
                    : "bg-white/5 border-white/10 text-slate-400 hover:bg-white/10"
                )}
              >
                <filter.icon className="w-3 h-3" />
                {filter.label}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="glass-card p-24 flex justify-center">
            <div className="w-12 h-12 border-4 border-accent-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filteredAssessments.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredAssessments.map((assessment, index) => (
              <Link
                key={index}
                to={`/encyclopedia?type=${assessment.typeId}`}
                className="glass-card p-8 flex flex-col gap-6 hover:border-accent-primary/50 transition-all group relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 w-24 h-24 bg-accent-primary/5 blur-2xl rounded-full -mr-12 -mt-12 group-hover:bg-accent-primary/10 transition-colors" />
                
                <div className="flex justify-between items-start relative z-10">
                  <div className="w-14 h-14 rounded-2xl bg-accent-primary/10 flex items-center justify-center text-accent-primary font-mono font-black text-xl group-hover:scale-110 transition-transform shadow-inner">
                    {assessment.typeId}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-bold uppercase tracking-widest">
                    <Clock className="w-3 h-3" />
                    {new Date(assessment.date).toLocaleDateString()}
                  </div>
                </div>
                <div className="relative z-10">
                  <h3 className="text-2xl font-bold text-white group-hover:text-accent-primary transition-colors">
                    {assessment.name}
                  </h3>
                  <div className="text-xs text-slate-300 mt-2 flex items-center gap-1 font-medium">
                    View full profile <ChevronRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : assessments.length > 0 ? (
          <div className="glass-card p-12 text-center space-y-4">
            <Search className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-slate-300">No assessments match the selected filter.</p>
            <button 
              onClick={() => setAssessmentFilter('all')}
              className="text-accent-primary font-bold hover:underline"
            >
              Clear filter
            </button>
          </div>
        ) : (
          <div className="glass-card p-20 text-center space-y-6">
            <div className="w-20 h-20 rounded-3xl bg-white/5 flex items-center justify-center mx-auto rotate-12">
              <Target className="w-10 h-10 text-slate-600" />
            </div>
            <div className="space-y-2">
              <h3 className="text-2xl font-bold text-white">No Assessments Yet</h3>
              <p className="text-slate-300 max-w-md mx-auto">Run your first target assessment to start building your tactical database of personality profiles.</p>
            </div>
            <Link
              to="/assessment"
              className="inline-flex items-center gap-2 text-accent-primary font-bold hover:underline"
            >
              Start Calibration <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        )}
      </div>

      {/* Archetypes Section */}
      <div className="space-y-12">
        <div className="text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-accent-primary/10 border border-accent-primary/20 text-accent-primary text-sm font-medium">
            <User className="w-4 h-4" />
            The Archetypes
          </div>
          <h1 className="text-4xl md:text-7xl font-display font-bold tracking-tight">Encyclopedia</h1>
          <p className="text-slate-300 text-xl max-w-2xl mx-auto leading-relaxed">
            Explore the detailed blueprints of the core EPIMETHEUS personality types.
          </p>
        </div>

        {/* Search and Filter Bar */}
        <div className="flex flex-col md:flex-row gap-6 items-center justify-between glass-card p-4">
          <div className="relative w-full md:max-w-md">
            <label htmlFor="archetype-search" className="sr-only">Search archetypes</label>
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
            <input
              id="archetype-search"
              name="archetype-search"
              type="text"
              placeholder="Search by name, ID, or combination..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-12 pr-4 text-white focus:outline-none focus:border-accent-primary/50 transition-all"
            />
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            {[
              { id: 'all', label: 'All Types', icon: Info },
              { id: 'tester', label: 'Testers', icon: Target },
              { id: 'investor', label: 'Investors', icon: Zap },
              { id: 'direct', label: 'Direct', icon: Flame },
              { id: 'judicious', label: 'Judicious', icon: Shield },
            ].map((filter) => (
              <button
                key={filter.id}
                onClick={() => setActiveFilter(filter.id as any)}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all border",
                  activeFilter === filter.id 
                    ? "bg-accent-primary border-accent-primary text-white shadow-lg shadow-accent-primary/20" 
                    : "bg-white/5 border-white/10 text-slate-400 hover:bg-white/10"
                )}
              >
                <filter.icon className="w-3 h-3" />
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {filteredArchetypes.map((profile) => (
            <div
              key={profile.id}
              className="glass-card p-8 flex flex-col space-y-6 group hover:border-accent-primary/30 transition-all duration-500 relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-accent-primary/5 blur-3xl rounded-full -mr-16 -mt-16 group-hover:bg-accent-primary/10 transition-colors" />
              
              <div className="flex justify-between items-start relative z-10">
                <div className="w-14 h-14 rounded-2xl bg-accent-primary/10 flex items-center justify-center text-accent-primary group-hover:scale-110 transition-transform shadow-inner">
                  <span className="font-mono font-black text-xl">{profile.id}</span>
                </div>
                <div className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] bg-white/5 px-3 py-1.5 rounded-lg border border-white/10">
                  {profile.combination}
                </div>
              </div>
              
              <div className="space-y-2 relative z-10">
                <h3 className="text-2xl font-bold group-hover:text-accent-primary transition-colors tracking-tight">{profile.name}</h3>
                <p className="text-xs text-accent-primary/70 font-bold italic tracking-wide">{profile.tagline}</p>
              </div>

              <p className="text-slate-400 text-sm leading-relaxed line-clamp-3 flex-grow relative z-10">
                {profile.overview}
              </p>

              <div className="space-y-4 pt-6 border-t border-white/5 relative z-10">
                <div className="flex items-center gap-2 text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">
                  <Zap className="w-3 h-3 text-accent-primary" />
                  Key Traits
                </div>
                <div className="flex flex-wrap gap-2">
                  {profile.keyTraits.slice(0, 3).map((trait, j) => (
                    <span key={j} className="px-3 py-1 rounded-lg bg-white/5 border border-white/10 text-[10px] font-bold text-slate-400">
                      {trait}
                    </span>
                  ))}
                </div>
              </div>

              <Link
                to={`/encyclopedia?type=${profile.id}`}
                className="mt-6 flex items-center justify-center gap-2 py-4 rounded-2xl bg-white/5 border border-white/10 text-white text-sm font-bold hover:bg-accent-primary hover:border-accent-primary transition-all group/btn shadow-lg relative z-10"
              >
                Full Breakdown
                <ChevronRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
              </Link>
            </div>
          ))}
        </div>

        {filteredArchetypes.length === 0 && (
          <div className="glass-card p-24 text-center space-y-4">
            <Search className="w-12 h-12 text-slate-700 mx-auto" />
            <h3 className="text-xl font-bold text-white">No matches found</h3>
            <p className="text-slate-400">Try adjusting your search or filter criteria.</p>
            <button 
              onClick={() => { setSearchQuery(''); setActiveFilter('all'); }}
              className="text-accent-primary font-bold hover:underline"
            >
              Clear all filters
            </button>
          </div>
        )}
      </div>

      {/* Summary Section */}
      <div className="glass-card p-12 md:p-16 space-y-12 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-accent-primary via-accent-secondary to-accent-primary" />
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-16 relative z-10">
          <div className="space-y-6">
            <div className="w-12 h-12 rounded-2xl bg-accent-primary/10 flex items-center justify-center">
              <Target className="w-6 h-6 text-accent-primary" />
            </div>
            <h3 className="text-2xl font-bold tracking-tight">The Time Line</h3>
            <p className="text-slate-300 leading-relaxed">
              Determines how she invests her time and effort. <strong>Testers</strong> are hard to get but easy to keep, while <strong>Investors</strong> are easy to get but hard to keep.
            </p>
          </div>
          <div className="space-y-6">
            <div className="w-12 h-12 rounded-2xl bg-accent-secondary/10 flex items-center justify-center">
              <Flame className="w-6 h-6 text-accent-secondary" />
            </div>
            <h3 className="text-2xl font-bold tracking-tight">The Sex Line</h3>
            <p className="text-slate-300 leading-relaxed">
              Determines her approach to physical intimacy. <strong>Deniers</strong> need a reason TO have sex, while <strong>Justifiers</strong> need a reason NOT to.
            </p>
          </div>
          <div className="space-y-6">
            <div className="w-12 h-12 rounded-2xl bg-yellow-500/10 flex items-center justify-center">
              <Shield className="w-6 h-6 text-yellow-500" />
            </div>
            <h3 className="text-2xl font-bold tracking-tight">The Relationship Line</h3>
            <p className="text-slate-300 leading-relaxed">
              Determines her worldview and relationship values. <strong>Realists</strong> value practical stability, while <strong>Idealists</strong> value romantic connection.
            </p>
          </div>
        </div>
      </div>

      <EditProfileModal 
        isOpen={isEditModalOpen} 
        onClose={() => setIsEditModalOpen(false)} 
      />
      <ProfileCardModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        assessmentsCount={assessments.length}
        achievementsCount={achievements.length}
        fieldReportsCount={fieldReports.length}
      />
    </div>
  );
}
