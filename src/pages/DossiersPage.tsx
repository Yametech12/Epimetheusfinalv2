import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FileText, Plus, Search, User, Calendar, Trash2, Edit3, X, Image as ImageIcon } from 'lucide-react';
import imageCompression from 'browser-image-compression';
import { personalityTypes } from '../data/personalityTypes';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot, addDoc, updateDoc, deleteDoc, doc, orderBy } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { handleFirestoreError, OperationType } from '../utils/errorHandling';
import { toast } from 'sonner';
import ConfirmModal from '../components/ConfirmModal';

interface Dossier {
  id: string;
  name: string;
  typeId: string;
  phase: 'Intrigue' | 'Arousal' | 'Comfort' | 'Devotion';
  notes: string;
  lastInteraction: string;
  createdAt: string;
  images?: string[];
}

import { sanitizeInput, isValidLength } from '../utils/security';

export default function DossiersPage() {
  const { user } = useAuth();
  const [dossiers, setDossiers] = useState<Dossier[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [typeId, setTypeId] = useState(personalityTypes[0].id);
  const [phase, setPhase] = useState<Dossier['phase']>('Intrigue');
  const [notes, setNotes] = useState('');
  const [lastInteraction, setLastInteraction] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('action') === 'new') {
      setIsModalOpen(true);
      // Clean up the URL
      navigate(location.pathname, { replace: true });
    }
  }, [location, navigate]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const options = {
      maxSizeMB: 0.5,
      maxWidthOrHeight: 1024,
      useWebWorker: true,
    };

    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) {
        toast.error(`Skipped ${file.name}: Not an image file.`);
        continue;
      }

      if (file.size > 5 * 1024 * 1024) {
        toast.error(`Skipped ${file.name}: Image must be smaller than 5MB.`);
        continue;
      }

      try {
        const compressedFile = await imageCompression(file, options);
        const reader = new FileReader();
        reader.onload = (event) => {
          const result = event.target?.result as string;
          if (result) {
            setImages(prev => [...prev, result]);
          }
        };
        reader.readAsDataURL(compressedFile);
      } catch (error) {
        console.error("Error compressing image:", error);
        toast.error(`Failed to process ${file.name}`);
      }
    }
    
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removeImage = (index: number) => {
    setImages(prev => prev.filter((_, i) => i !== index));
  };

  useEffect(() => {
    if (!user) {
      setDossiers([]);
      return;
    }

    const q = query(
      collection(db, 'dossiers'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Dossier[];
      setDossiers(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'dossiers');
    });

    return () => unsubscribe();
  }, [user]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !user) return;

    // Sanitize inputs
    const sanitizedName = sanitizeInput(name);
    const sanitizedNotes = sanitizeInput(notes);
    const sanitizedLastInteraction = sanitizeInput(lastInteraction);

    // Validate lengths
    if (!isValidLength(sanitizedName, 1, 100)) {
      toast.error('Name must be between 1 and 100 characters');
      return;
    }
    if (sanitizedNotes && !isValidLength(sanitizedNotes, 0, 10000)) {
      toast.error('Notes must be less than 10,000 characters');
      return;
    }

    if (editingId) {
      const docRef = doc(db, 'dossiers', editingId);
      updateDoc(docRef, {
        name: sanitizedName,
        typeId,
        phase,
        notes: sanitizedNotes,
        lastInteraction: sanitizedLastInteraction || new Date().toISOString().split('T')[0],
        images
      }).then(() => {
        toast.success('Dossier updated');
      }).catch(error => {
        handleFirestoreError(error, OperationType.UPDATE, 'dossiers');
        toast.error('Failed to update dossier');
      });
    } else {
      addDoc(collection(db, 'dossiers'), {
        userId: user.uid,
        name: sanitizedName,
        typeId,
        phase,
        notes: sanitizedNotes,
        lastInteraction: sanitizedLastInteraction || new Date().toISOString().split('T')[0],
        images,
        createdAt: new Date().toISOString()
      }).then(() => {
        toast.success('Dossier created');
      }).catch(error => {
        handleFirestoreError(error, OperationType.CREATE, 'dossiers');
        toast.error('Failed to create dossier');
      });
    }
    closeModal();
  };

  const handleEdit = (dossier: Dossier) => {
    setEditingId(dossier.id);
    setName(dossier.name);
    setTypeId(dossier.typeId as any);
    setPhase(dossier.phase);
    setNotes(dossier.notes);
    setLastInteraction(dossier.lastInteraction);
    setImages(dossier.images || []);
    setIsModalOpen(true);
  };

  const handleDelete = (id: string) => {
    deleteDoc(doc(db, 'dossiers', id)).then(() => {
      toast.success('Dossier deleted');
    }).catch(error => {
      handleFirestoreError(error, OperationType.DELETE, 'dossiers');
      toast.error('Failed to delete dossier');
    });
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
    setName('');
    setTypeId(personalityTypes[0].id);
    setPhase('Intrigue');
    setNotes('');
    setLastInteraction('');
    setImages([]);
  };

  const filteredDossiers = dossiers.filter(d => 
    d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    d.typeId.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-7xl mx-auto space-y-8"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between border-b border-white/10 pb-6 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-2 h-2 bg-accent-primary rounded-full animate-pulse" />
            <span className="text-xs font-mono text-accent-primary tracking-widest uppercase">Target Tracking</span>
          </div>
          <h1 className="text-4xl md:text-6xl font-black tracking-tighter text-white uppercase">
            Subject Dossiers
          </h1>
        </div>
        <div className="text-left md:text-right mt-4 md:mt-0 w-full md:w-auto">
          <p className="text-xs font-mono text-slate-500 uppercase tracking-widest">
            Active Targets: {dossiers.length}
          </p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="w-full md:w-auto mt-4 flex items-center justify-center gap-2 px-4 py-2 rounded-xl accent-gradient text-white text-sm font-bold shadow-lg shadow-accent-primary/20 hover:scale-105 active:scale-95 transition-all"
          >
            <Plus className="w-4 h-4" />
            New Dossier
          </button>
        </div>
      </div>

      <div className="relative group max-w-md mb-8">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-accent-primary transition-colors" />
        <input
          type="text"
          placeholder="Search dossiers by name or type..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-mystic-900 border border-white/10 rounded-2xl py-3 pl-12 pr-4 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-accent-primary/50 transition-all text-sm font-mono shadow-inner"
        />
      </div>

      {filteredDossiers.length === 0 ? (
        <div className="text-center py-20 bg-mystic-900 rounded-2xl border border-white/5">
          <FileText className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-white mb-2">No Dossiers Found</h3>
          <p className="text-slate-500">Create a new dossier to start tracking a subject.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredDossiers.map(dossier => {
            const type = personalityTypes.find(p => p.id === dossier.typeId);
            return (
              <div key={dossier.id} className="p-6 rounded-2xl bg-mystic-900 border border-white/5 shadow-2xl relative group hover:border-accent-primary/30 transition-all">
                <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => handleEdit(dossier)} className="p-2 rounded-lg bg-white/5 text-slate-400 hover:text-white transition-colors">
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button onClick={() => setConfirmDeleteId(dossier.id)} className="p-2 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500 hover:text-white transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-12 h-12 rounded-xl bg-accent-primary/10 border border-accent-primary/20 flex items-center justify-center shrink-0">
                    <User className="w-6 h-6 text-accent-primary" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-white">{dossier.name}</h3>
                    <p className="text-xs font-mono text-accent-primary uppercase tracking-widest">{type?.name || dossier.typeId}</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest block mb-1">Current Phase</span>
                    <div className="inline-flex px-3 py-1 rounded-lg bg-white/5 border border-white/10 text-xs font-bold text-slate-300">
                      {dossier.phase}
                    </div>
                  </div>
                  
                  <div>
                    <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest block mb-1">Last Interaction</span>
                    <div className="flex items-center gap-2 text-sm text-slate-400">
                      <Calendar className="w-4 h-4" />
                      {dossier.lastInteraction}
                    </div>
                  </div>

                  {dossier.notes && (
                    <div>
                      <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest block mb-1">Field Notes</span>
                      <p className="text-sm text-slate-400 line-clamp-3 bg-mystic-950 p-3 rounded-xl border border-white/5">
                        {dossier.notes}
                      </p>
                    </div>
                  )}

                  {dossier.images && dossier.images.length > 0 && (
                    <div>
                      <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest block mb-1">Attached Images</span>
                      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide" data-lenis-prevent>
                        {dossier.images.map((img, i) => (
                          <img key={i} src={img} alt={`Attachment ${i + 1}`} className="h-16 w-16 object-cover rounded-lg border border-white/10 shrink-0" />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        isOpen={!!confirmDeleteId}
        onClose={() => setConfirmDeleteId(null)}
        onConfirm={() => confirmDeleteId && handleDelete(confirmDeleteId)}
        title="Delete Dossier"
        message="Are you sure you want to delete this dossier? This action cannot be undone."
        confirmText="Delete"
        variant="danger"
      />

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-lg bg-mystic-900 border border-white/10 rounded-3xl overflow-hidden shadow-2xl"
          >
            <div className="p-6 border-b border-white/5 flex justify-between items-center bg-white/5">
              <h2 className="text-xl font-bold text-white">{editingId ? 'Edit Dossier' : 'New Dossier'}</h2>
              <button onClick={closeModal} className="p-2 rounded-xl hover:bg-white/10 text-slate-400 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              <div className="space-y-2">
                <label htmlFor="dossier-name" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Subject Name</label>
                <input
                  id="dossier-name"
                  name="name"
                  type="text"
                  required
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full bg-mystic-950 border border-white/10 rounded-xl py-3 px-4 text-slate-200 focus:outline-none focus:border-accent-primary/50 transition-all"
                  placeholder="Enter name or alias..."
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label htmlFor="dossier-type" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Personality Type</label>
                  <select
                    id="dossier-type"
                    name="typeId"
                    value={typeId}
                    onChange={e => setTypeId(e.target.value as any)}
                    className="w-full bg-mystic-950 border border-white/10 rounded-xl py-3 px-4 text-slate-200 focus:outline-none focus:border-accent-primary/50 transition-all appearance-none"
                  >
                    {personalityTypes.map(pt => (
                      <option key={pt.id} value={pt.id}>{pt.name} ({pt.id})</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label htmlFor="dossier-phase" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Current Phase</label>
                  <select
                    id="dossier-phase"
                    name="phase"
                    value={phase}
                    onChange={e => setPhase(e.target.value as Dossier['phase'])}
                    className="w-full bg-mystic-950 border border-white/10 rounded-xl py-3 px-4 text-slate-200 focus:outline-none focus:border-accent-primary/50 transition-all appearance-none"
                  >
                    <option value="Intrigue">Intrigue</option>
                    <option value="Arousal">Arousal</option>
                    <option value="Comfort">Comfort</option>
                    <option value="Devotion">Devotion</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="dossier-date" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Last Interaction Date</label>
                <input
                  id="dossier-date"
                  name="lastInteraction"
                  type="date"
                  value={lastInteraction}
                  onChange={e => setLastInteraction(e.target.value)}
                  className="w-full bg-mystic-950 border border-white/10 rounded-xl py-3 px-4 text-slate-200 focus:outline-none focus:border-accent-primary/50 transition-all"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="dossier-notes" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Field Notes</label>
                <textarea
                  id="dossier-notes"
                  name="notes"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  rows={4}
                  className="w-full bg-mystic-950 border border-white/10 rounded-xl py-3 px-4 text-slate-200 focus:outline-none focus:border-accent-primary/50 transition-all resize-none"
                  placeholder="Observations, triggers, red flags..."
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="dossier-images" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Images</label>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs font-bold text-accent-primary hover:text-white transition-colors flex items-center gap-1"
                  >
                    <ImageIcon className="w-3 h-3" />
                    Add Images
                  </button>
                  <input
                    id="dossier-images"
                    name="images"
                    type="file"
                    accept="image/*"
                    multiple
                    ref={fileInputRef}
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </div>
                
                {images.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {images.map((url, i) => (
                      <div key={i} className="relative rounded-lg overflow-hidden border border-white/20 group">
                        <img src={url} alt="Selected" className="h-16 w-16 object-cover" />
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <button 
                            type="button"
                            onClick={() => removeImage(i)}
                            className="p-1 bg-red-500 text-white rounded hover:bg-red-600 transition-colors"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-white/5">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-5 py-2.5 rounded-xl bg-white/5 text-white font-bold hover:bg-white/10 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl accent-gradient text-white font-bold shadow-lg shadow-accent-primary/20 hover:scale-105 active:scale-95 transition-all"
                >
                  {editingId ? 'Save Changes' : 'Create Dossier'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
}
