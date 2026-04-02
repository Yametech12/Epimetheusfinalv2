import { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, User, Phone, Instagram, Twitter, Save, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { toast } from 'sonner';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

import { sanitizeInput, isValidLength } from '../utils/security';

export default function EditProfileModal({ isOpen, onClose }: EditProfileModalProps) {
  const { userData, updateUserData } = useAuth();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    displayName: userData?.displayName || '',
    bio: userData?.bio || '',
    phone: userData?.contactInfo?.phone || '',
    instagram: userData?.contactInfo?.instagram || '',
    twitter: userData?.contactInfo?.twitter || '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Sanitize inputs
    const sanitizedDisplayName = sanitizeInput(formData.displayName);
    const sanitizedBio = sanitizeInput(formData.bio);
    const sanitizedPhone = sanitizeInput(formData.phone);
    const sanitizedInstagram = sanitizeInput(formData.instagram);
    const sanitizedTwitter = sanitizeInput(formData.twitter);

    // Validate lengths
    if (!isValidLength(sanitizedDisplayName, 1, 100)) {
      toast.error('Display name must be between 1 and 100 characters');
      return;
    }
    if (sanitizedBio && !isValidLength(sanitizedBio, 0, 1000)) {
      toast.error('Bio must be less than 1000 characters');
      return;
    }

    setLoading(true);
    try {
      await updateUserData({
        displayName: sanitizedDisplayName,
        bio: sanitizedBio,
        contactInfo: {
          phone: sanitizedPhone,
          instagram: sanitizedInstagram,
          twitter: sanitizedTwitter,
        }
      });
      toast.success('Profile updated successfully');
      onClose();
    } catch (error) {
      toast.error('Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div
        onClick={onClose}
        className="absolute inset-0 bg-mystic-950/80 backdrop-blur-sm"
      />
      
      <div
        className="relative w-full max-w-lg bg-mystic-900 border border-white/10 rounded-3xl shadow-2xl overflow-hidden"
      >
        <div className="p-6 border-b border-white/5 flex items-center justify-between">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <User className="w-5 h-5 text-accent-primary" />
            Edit Profile
          </h2>
          <button onClick={onClose} className="p-2 hover:bg-white/5 rounded-lg transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2 scrollbar-hide" data-lenis-prevent>
            <div className="space-y-2">
              <label htmlFor="displayName" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Display Name</label>
              <input
                id="displayName"
                name="displayName"
                type="text"
                value={formData.displayName}
                onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-accent-primary/50"
                placeholder="Your name"
                required
                autoComplete="name"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="bio" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Bio</label>
              <textarea
                id="bio"
                name="bio"
                value={formData.bio}
                onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-accent-primary/50 min-h-[100px] resize-none"
                placeholder="A short bio about yourself..."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label htmlFor="phone" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Phone</label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    id="phone"
                    name="phone"
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full bg-white/5 border border-white/10 rounded-xl pl-11 pr-4 py-3 text-white focus:outline-none focus:border-accent-primary/50"
                    placeholder="+1 234..."
                    autoComplete="tel"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="instagram" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Instagram</label>
                <div className="relative">
                  <Instagram className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    id="instagram"
                    name="instagram"
                    type="text"
                    value={formData.instagram}
                    onChange={(e) => setFormData({ ...formData, instagram: e.target.value })}
                    className="w-full bg-white/5 border border-white/10 rounded-xl pl-11 pr-4 py-3 text-white focus:outline-none focus:border-accent-primary/50"
                    placeholder="@username"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="twitter" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Twitter / X</label>
              <div className="relative">
                <Twitter className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  id="twitter"
                  name="twitter"
                  type="text"
                  value={formData.twitter}
                  onChange={(e) => setFormData({ ...formData, twitter: e.target.value })}
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-11 pr-4 py-3 text-white focus:outline-none focus:border-accent-primary/50"
                  placeholder="@username"
                />
              </div>
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-4 rounded-xl bg-white/5 border border-white/10 text-white font-bold hover:bg-white/10 transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-4 rounded-xl accent-gradient text-white font-bold shadow-lg shadow-accent-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
