import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import ProgressStepper from '../../components/common/ProgressStepper';
import { useAdaura } from '../../context/AdauraContext';
import WorkflowLayout from '../../components/layout/WorkflowLayout';
import { createProduct, fetchProduct } from '../../services/api';
import { Lock } from 'lucide-react';

const C = {
  bg: '#020617',
  surface: '#0f172a',
  surfaceLight: '#111827',
  purple: '#8b5cf6',
  purpleLight: '#a855f7',
  blue: '#3b82f6',
  textMain: '#ffffff',
  textSub: '#94a3b8',
  border: 'rgba(148,163,184,0.25)',
};

const STEPS = [
  { id: 1, label: 'Details' },
  { id: 2, label: 'Gender' },
  { id: 3, label: 'Avatar' },
  { id: 4, label: 'Compose' },
  { id: 5, label: 'Script' },
  { id: 6, label: 'Storyboard' },
  { id: 7, label: 'Preview' },
  { id: 8, label: 'Export' },
];

const PLATFORMS = [
  {
    id: 'instagram',
    label: 'Instagram Reels',
    icon: (
      <svg className="w-12 h-12" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="2" y="2" width="28" height="28" rx="6" fill="url(#paint0_radial_87_7153)" />
        <rect x="2" y="2" width="28" height="28" rx="6" fill="url(#paint1_radial_87_7153)" />
        <rect x="2" y="2" width="28" height="28" rx="6" fill="url(#paint2_radial_87_7153)" />
        <path d="M23 10.5C23 11.3284 22.3284 12 21.5 12C20.6716 12 20 11.3284 20 10.5C20 9.67157 20.6716 9 21.5 9C22.3284 9 23 9.67157 23 10.5Z" fill="white" />
        <path fillRule="evenodd" clipRule="evenodd" d="M16 21C18.7614 21 21 18.7614 21 16C21 13.2386 18.7614 11 16 11C13.2386 11 11 13.2386 11 16C11 18.7614 13.2386 21 16 21ZM16 19C17.6569 19 19 17.6569 19 16C19 14.3431 17.6569 13 16 13C14.3431 13 13 14.3431 13 16C13 17.6569 14.3431 19 16 19Z" fill="white" />
        <path fillRule="evenodd" clipRule="evenodd" d="M6 15.6C6 12.2397 6 10.5595 6.65396 9.27606C7.2292 8.14708 8.14708 7.2292 9.27606 6.65396C10.5595 6 12.2397 6 15.6 6H16.4C19.7603 6 21.4405 6 22.7239 6.65396C23.8529 7.2292 24.7708 8.14708 25.346 9.27606C26 10.5595 26 12.2397 26 15.6V16.4C26 19.7603 26 21.4405 25.346 22.7239C24.7708 23.8529 23.8529 24.7708 22.7239 25.346C21.4405 26 19.7603 26 16.4 26H15.6C12.2397 26 10.5595 26 9.27606 25.346C8.14708 24.7708 7.2292 23.8529 6.65396 22.7239C6 21.4405 6 19.7603 6 16.4V15.6ZM15.6 8H16.4C18.1132 8 19.2777 8.00156 20.1779 8.0751C21.0548 8.14674 21.5032 8.27659 21.816 8.43597C22.5686 8.81947 23.1805 9.43139 23.564 10.184C23.7234 10.4968 23.8533 10.9452 23.9249 11.8221C23.9984 12.7223 24 13.8868 24 15.6V16.4C24 18.1132 23.9984 19.2777 23.9249 20.1779C23.8533 21.0548 23.7234 21.5032 23.564 21.816C23.1805 22.5686 22.5686 23.1805 21.816 23.564C21.5032 23.7234 21.0548 23.8533 20.1779 23.9249C19.2777 23.9984 18.1132 24 16.4 24H15.6C13.8868 24 12.7223 23.9984 11.8221 23.9249C10.9452 23.8533 10.4968 23.7234 10.184 23.564C9.43139 23.1805 8.81947 22.5686 8.43597 21.816C8.27659 21.5032 8.14674 20.9452 8.0751 20.1779C8.00156 19.2777 8 18.1132 8 16.4V15.6C8 13.8868 8.00156 12.7223 8.0751 11.8221C8.14674 10.9452 8.27659 10.4968 8.43597 10.184C8.81947 9.43139 9.43139 8.81947 10.184 8.43597C10.4968 8.27659 10.9452 8.14674 11.8221 8.0751C12.7223 8.00156 13.8868 8 15.6 8Z" fill="white" />
        <defs>
          <radialGradient id="paint0_radial_87_7153" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(12 23) rotate(-55.3758) scale(25.5196)">
            <stop stopColor="#B13589" />
            <stop offset="0.79309" stopColor="#C62F94" />
            <stop offset="1" stopColor="#8A3AC8" />
          </radialGradient>
          <radialGradient id="paint1_radial_87_7153" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(11 31) rotate(-65.1363) scale(22.5942)">
            <stop stopColor="#E0E8B7" />
            <stop offset="0.444662" stopColor="#FB8A2E" />
            <stop offset="0.71474" stopColor="#E2425C" />
            <stop offset="1" stopColor="#E2425C" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="paint2_radial_87_7153" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(0.500002 3) rotate(-8.1301) scale(38.8909 8.31836)">
            <stop offset="0.156701" stopColor="#406ADC" />
            <stop offset="0.467799" stopColor="#6A45BE" />
            <stop offset="1" stopColor="#6A45BE" stopOpacity="0" />
          </radialGradient>
        </defs>
      </svg>
    ),
  },
  {
    id: 'youtube',
    label: 'YouTube Shorts',
    icon: (
      <svg className="w-12 h-12" viewBox="0 -7 48 48" version="1.1" xmlns="http://www.w3.org/2000/svg">
        <g stroke="none" strokeWidth="1" fill="none" fillRule="evenodd">
          <g transform="translate(-200.000000, -368.000000)" fill="#CE1312">
            <path d="M219.044,391.269916 L219.0425,377.687742 L232.0115,384.502244 L219.044,391.269916 Z M247.52,375.334163 C247.52,375.334163 247.0505,372.003199 245.612,370.536366 C243.7865,368.610299 241.7405,368.601235 240.803,368.489448 C234.086,368 224.0105,368 224.0105,368 L223.9895,368 C223.9895,368 213.914,368 207.197,368.489448 C206.258,368.601235 204.2135,368.610299 202.3865,370.536366 C200.948,372.003199 200.48,375.334163 200.48,375.334163 C200.48,375.334163 200,379.246723 200,383.157773 L200,386.82561 C200,390.73817 200.48,394.64922 200.48,394.64922 C200.48,394.64922 200.948,397.980184 202.3865,399.447016 C204.2135,401.373084 206.612,401.312658 207.68,401.513574 C211.52,401.885191 224,402 224,402 C224,402 234.086,401.984894 240.803,401.495446 C241.7405,401.382148 243.7865,401.373084 245.612,399.447016 C247.0505,397.980184 247.52,394.64922 247.52,394.64922 C247.52,394.64922 248,390.73817 248,386.82561 L248,383.157773 C248,379.246723 247.52,375.334163 247.52,375.334163 L247.52,375.334163 Z" />
          </g>
        </g>
      </svg>
    ),
  },
];

const AUDIENCES = [
  'High-Income Professionals',
  'Gen Z Trendsetters',
  'Health & Wellness Minded',
  'Tech Early Adopters',
  'Eco-Conscious Shoppers',
  'Adventure Seekers',
  'Modern Families',
  'Work-from-home Experts',
];

const FormSection = ({ label, children }) => (
  <motion.div
    className="w-full max-w-4xl mx-auto"
    initial={{ opacity: 0, y: 20 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true }}
    transition={{ duration: 0.6, ease: 'easeOut' }}
  >
    <div
      className="w-full rounded-[2rem] p-10 md:p-12 transition-all duration-300 hover:shadow-xl hover:shadow-purple-500/10 bg-white/5 backdrop-blur-lg"
      style={{ border: `1px solid ${C.border}`, boxShadow: '0 4px 30px rgba(0,0,0,0.1), 0 10px 15px -3px rgba(139,92,246,0.1)' }}
    >
      <label className="block text-lg font-semibold mb-6 text-center tracking-wide" style={{ color: C.textMain }}>
        {label}
      </label>
      {children}
    </div>
  </motion.div>
);

export default function ProductDetailsPage() {
  const navigate = useNavigate();
  const { productData, setProductData, setProductId, productId } = useAdaura();
  const [productName, setProductName] = useState(productData?.name || '');
  const [description, setDescription] = useState(productData?.description || '');
  const [selectedAudiences, setAudiences] = useState(productData?.targetAudience ? [productData?.targetAudience] : []);
  const [platform, setPlatform] = useState(productData?.platform?.toLowerCase() || 'instagram');
  const [images, setImages] = useState(productData?.imageUrl ? [productData?.imageUrl] : []);
  const [isDragging, setIsDragging] = useState(false);
  const [isNameFocused, setIsNameFocused] = useState(false);
  const [isDescFocused, setIsDescFocused] = useState(false);
  const [isAudienceFocused, setIsAudienceFocused] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const fileRef = useRef(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiError, setApiError] = useState('');
  const [isLocked, setIsLocked] = useState(false);

  const LOCKED_STATUSES = ['video_generating', 'videos_generated', 'video_merged', 'exported'];

  // ── Hydrate from backend when resuming a project ──
  useEffect(() => {
    if (!productId) return;
    fetchProduct(productId)
      .then((product) => {
        if (product.product_type)         setProductName(product.product_type);
        if (product.product_description)   setDescription(product.product_description);
        if (product.target_audience)       setAudiences(product.target_audience.split(',').map(s => s.trim()).filter(Boolean));
        if (product.platform)              setPlatform(product.platform.toLowerCase());
        // Restore all product images (primary + extras)
        if (product.product_image) {
          const allImgs = [
            product.product_image,
            ...(Array.isArray(product.extra_product_images) ? product.extra_product_images : []),
          ].filter(Boolean)
          setImages(allImgs)
        }
        if (LOCKED_STATUSES.includes(product.status)) setIsLocked(true);
      })
      .catch((err) => console.warn('[ProductDetailsPage] Could not restore product state:', err));
  }, [productId]);

  const handleFiles = (files) => {
    if (!files || files.length === 0) return;
    const newUrls = Array.from(files).filter((file) => file.type.startsWith('image/')).map((file) => URL.createObjectURL(file));
    setImages((prev) => {
      const combined = [...prev, ...newUrls];
      return combined.slice(0, 3);
    });
  };

  const onFileChange = (e) => handleFiles(e.target.files);
  const onDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  useEffect(() => {
    if (!productData) return;
    setProductName(productData.name || '');
    setDescription(productData.description || '');
    setAudiences(productData.targetAudience ? [productData.targetAudience] : []);
    setPlatform(productData.platform ? productData.platform.toLowerCase() : 'instagram');
    setImages(productData.imageUrl ? [productData.imageUrl] : []);
    // also restore extras if stored in context
    if (productData.extraImages?.length) {
      setImages([productData.imageUrl, ...productData.extraImages].filter(Boolean))
    }
  }, [productData]);

  const addTag = (tag) => {
    const trimmed = tag.trim().replace(/,$/, '');
    if (trimmed && !selectedAudiences.includes(trimmed)) {
      setAudiences([...selectedAudiences, trimmed]);
    }
    setTagInput('');
  };

  const removeTag = (tagToRemove) => {
    setAudiences(selectedAudiences.filter((t) => t !== tagToRemove));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(tagInput);
    } else if (e.key === 'Backspace' && !tagInput && selectedAudiences.length > 0) {
      removeTag(selectedAudiences[selectedAudiences.length - 1]);
    }
  };

  const removeImage = (indexToRemove) => {
    setImages((prev) => prev.filter((_, index) => index !== indexToRemove));
  };

  const toggleAudience = (audience) => setAudiences((prev) => (prev.includes(audience) ? prev.filter((m) => m !== audience) : [...prev, audience]));
  const canContinue = productName.trim() && description.trim() && platform && selectedAudiences.length > 0;

  const navToNext = async (e) => {
    e.preventDefault();
    if (!canContinue || isSubmitting) return;
    setIsSubmitting(true);
    setApiError('');
    try {
      // If resuming an existing project, skip re-creating and just navigate forward
      if (productId) {
        navigate('/gender');
        return;
      }
      const data = await createProduct({
        name: productName,
        description,
        targetAudience: selectedAudiences.join(', '),
        platform,
        imageUrls: images,
      });
      setProductData({
        name: productName,
        description,
        targetAudience: selectedAudiences.join(', '),
        platform,
        imageUrl: images[0] || '',
        extraImages: images.slice(1),
      });
      setProductId(data.product.id);
      navigate('/gender');
    } catch (err) {
      setApiError(err.message || 'Failed to save product. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStepClick = (to) => {
    if (!to) return;
    if (!canContinue && to === '/gender') return;
    if (to === '/product-details') return;
    // if user clicks previous completed step, no need to validate current step.
    navigate(to);
  };

  return (
    <WorkflowLayout
      currentStep={1}
      stepName="Details"
      title={<>Define Your <span className="bg-gradient-to-r from-purple-400 via-pink-500 to-blue-500 bg-clip-text text-transparent drop-shadow-[0_0_15px_rgba(168,85,247,0.5)]">Product</span></>}
      subtitle="Set the basic information, visuals, and audience to tailor the perfect AI advertisement."
      onStepClick={handleStepClick}
    >
      <div className="relative pb-28">
        {/* Lock banner */}
        {isLocked && (
          <div className="flex items-center gap-3 mb-8 px-6 py-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 max-w-4xl mx-auto">
            <Lock size={16} className="flex-shrink-0" />
            <div>
              <p className="text-[11px] font-black uppercase tracking-[0.2em]">Product Details Locked</p>
              <p className="text-amber-400/60 text-[10px] mt-0.5">Videos have already been generated. Start a new project to change product details.</p>
            </div>
          </div>
        )}
        <div className={`flex flex-col items-center w-full gap-5 mt-6 ${isLocked ? 'pointer-events-none opacity-50' : ''}`}>
          <FormSection label="Product Name">
            <div className="relative w-full">
              <input
                type="text"
                placeholder="e.g. Zenith Air Headphones"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                onFocus={() => setIsNameFocused(true)}
                onBlur={() => setIsNameFocused(false)}
                className={`relative z-10 w-full px-6 py-5 rounded-2xl border transition-all duration-300 focus:outline-none placeholder-gray-400 text-base shadow-sm ${isNameFocused ? 'border-transparent bg-white/5' : 'border-white/10 bg-white/5 hover:border-white/20'}`}
                style={{ color: C.textMain, fontSize: '15px' }}
              />
              {isNameFocused && (
                <div className="absolute inset-[0px] rounded-2xl pointer-events-none overflow-hidden" style={{ padding: '2px', WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)', WebkitMaskComposite: 'xor', maskComposite: 'exclude' }}>
                  <motion.div
                    className="absolute left-[-100%] top-[-100%] w-[300%] h-[300%]"
                    style={{ background: 'conic-gradient(from 0deg, #a855f7, #ec4899, #3b82f6, #a855f7)' }}
                    animate={{ rotate: [0, 360] }}
                    transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
                  />
                </div>
              )}
            </div>
          </FormSection>

          <FormSection label="Product Description">
            <div className="relative w-full">
              <textarea
                rows={4}
                placeholder="Tell us about your product's unique value proposition and the lifestyle it enables..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onFocus={() => setIsDescFocused(true)}
                onBlur={() => setIsDescFocused(false)}
                className={`relative z-10 w-full px-6 py-4 rounded-2xl border transition-all duration-300 focus:outline-none placeholder-gray-400 text-sm shadow-sm ${isDescFocused ? 'border-transparent bg-white/5' : 'border-white/10 bg-white/5 hover:border-white/20'}`}
                style={{ color: C.textMain }}
              />
              {isDescFocused && (
                <div className="absolute inset-[0px] rounded-2xl pointer-events-none overflow-hidden" style={{ padding: '2px', WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)', WebkitMaskComposite: 'xor', maskComposite: 'exclude' }}>
                  <motion.div
                    className="absolute left-[-100%] top-[-100%] w-[300%] h-[300%]"
                    style={{ background: 'conic-gradient(from 0deg, #a855f7, #ec4899, #3b82f6, #a855f7)' }}
                    animate={{ rotate: [0, 360] }}
                    transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
                  />
                </div>
              )}
            </div>
          </FormSection>

          <FormSection label="Product Image">
            <div className="flex flex-col gap-6">
              {images.length < 3 && (
                <div className="relative w-full">
                  <motion.div className={`relative z-10 border-2 border-dashed rounded-2xl p-12 flex flex-col items-center justify-center cursor-pointer transition-all duration-300 hover:bg-white/5 ${isDragging ? 'border-transparent bg-purple-500/5' : 'border-white/10 bg-transparent hover:border-purple-500/50'}`} onClick={() => fileRef.current?.click()} onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }} onDragLeave={() => setIsDragging(false)} onDrop={onDrop} whileHover={{ scale: 1.015 }}>
                    <input ref={fileRef} type="file" multiple accept="image/*" className="hidden" onChange={onFileChange} />
                    <div className="w-16 h-16 mb-4 rounded-full flex items-center justify-center shrink-0" style={{ background: 'rgba(139, 92, 246, 0.1)' }}>
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={C.purpleLight} strokeWidth="2">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="17 8 12 3 7 8" />
                        <line x1="12" y1="3" x2="12" y2="15" />
                      </svg>
                    </div>
                    <p className="text-base font-medium mb-3 mt-4" style={{ color: C.textMain }}>{isDragging ? 'Drop images here' : 'Click or drag & drop (up to 3)'}</p>
                    <p className="text-sm text-gray-400">PNG, JPG up to 10MB</p>
                  </motion.div>
                </div>
              )}

              {images.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {images.map((src, index) => (
                    <div key={index} className="relative group bg-white/5 rounded-2xl overflow-hidden border border-white/10 shadow-lg">
                      <img src={src} alt={`uploaded-${index}`} className="w-full h-40 object-contain" />
                      <button
                        type="button"
                        onClick={() => removeImage(index)}
                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 backdrop-blur-md border border-white/20 flex items-center justify-center text-white shadow-2xl opacity-0 group-hover:opacity-100 transition-all duration-200 hover:bg-red-500 hover:scale-110 active:scale-95"
                        style={{ zIndex: 30 }}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <line x1="18" y1="6" x2="6" y2="18" />
                          <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </FormSection>

          <FormSection label="Target Audience">
            <div className="flex flex-col gap-6">
              <div className={`relative flex flex-wrap gap-2.5 p-4 min-h-[70px] rounded-2xl border transition-all duration-300 bg-white/5 ${isAudienceFocused ? 'border-transparent ring-2 ring-purple-500/10' : 'border-white/10 hover:border-white/20'}`}>
                {isAudienceFocused && (
                  <div className="absolute inset-[0px] rounded-2xl pointer-events-none overflow-hidden" style={{ padding: '2px', WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)', WebkitMaskComposite: 'xor', maskComposite: 'exclude' }}>
                    <motion.div
                      className="absolute left-[-100%] top-[-100%] w-[300%] h-[300%]"
                      style={{ background: 'conic-gradient(from 0deg, #a855f7, #ec4899, #3b82f6, #a855f7)' }}
                      animate={{ rotate: [0, 360] }}
                      transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
                    />
                  </div>
                )}
                <AnimatePresence>
                  {selectedAudiences.map((tag) => (
                    <motion.span
                      key={tag}
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.85 }}
                      className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-purple-500/20 to-blue-500/20 border border-purple-500/30 text-white text-[13px] font-semibold group shadow-sm shadow-purple-500/5"
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() => removeTag(tag)}
                        className="text-white/40 hover:text-red-400 transition-colors"
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                    </motion.span>
                  ))}
                </AnimatePresence>
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onFocus={() => setIsAudienceFocused(true)}
                  onBlur={() => setIsAudienceFocused(false)}
                  placeholder={selectedAudiences.length === 0 ? "Type and press Enter (e.g. Urban Explorers)..." : ""}
                  className="flex-1 bg-transparent outline-none border-none text-white text-sm min-w-[200px] py-1.5 placeholder-gray-500/60"
                />
              </div>

              <div className="flex flex-col gap-4 text-center">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] text-gray-500 font-bold tracking-[0.2em] uppercase">Professional Profiles</span>
                  <span className="text-[10px] text-purple-400/60 font-medium">Click to quick-add</span>
                </div>
                <div className="flex flex-wrap gap-2 justify-center">
                  {AUDIENCES.filter(a => !selectedAudiences.includes(a)).map((tag) => (
                    <motion.button
                      key={tag}
                      type="button"
                      onClick={() => addTag(tag)}
                      whileHover={{ scale: 1.03, y: -1 }}
                      whileTap={{ scale: 0.97 }}
                      className="px-4 py-2 rounded-xl bg-white/5 border border-white/5 text-gray-400 text-xs font-medium hover:border-purple-500/30 hover:bg-purple-500/5 hover:text-purple-200 transition-all duration-300"
                    >
                      + {tag}
                    </motion.button>
                  ))}
                </div>
              </div>
            </div>
          </FormSection>

          <FormSection label="Platform">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PLATFORMS.map((p) => {
                const selected = platform === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPlatform(p.id)}
                    className={`relative rounded-2xl px-5 py-5 border transition-all duration-300 text-left w-full min-h-[140px] flex items-center gap-4 ${selected ? 'border-transparent bg-white/10 text-white shadow-[0_16px_30px_rgba(139,92,246,0.15)] shadow-purple-500/10' : 'border-white/20 bg-white/5 text-gray-300 hover:bg-white/20 hover:border-purple-400'}`}
                  >
                    {selected && (
                      <div className="absolute inset-0 rounded-2xl pointer-events-none overflow-hidden" style={{ padding: '2.5px', WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)', WebkitMaskComposite: 'xor', maskComposite: 'exclude' }}>
                        <motion.div
                          className="absolute left-[-100%] top-[-100%] w-[300%] h-[300%]"
                          style={{ background: 'conic-gradient(from 0deg, #a855f7, #ec4899, #3b82f6, #a855f7)' }}
                          animate={{ rotate: [0, 360] }}
                          transition={{ duration: 3, repeat: Infinity, ease: 'linear' }}
                        />
                      </div>
                    )}
                    <div className={`w-16 h-16 rounded-xl flex items-center justify-center ${selected ? 'bg-purple-500/10 text-white' : 'bg-white/10 text-gray-200'}`}>
                      {p.icon}
                    </div>
                    <div>
                      <div className="text-lg font-semibold" style={{ color: selected ? '#ffffff' : '#e6e6ff' }}>
                        {p.label}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </FormSection>

        </div>

        {/* ── Navigation ── */}
        <div className="mt-20 flex justify-between items-center w-full pt-10 border-t border-white/[0.03]">
          <button onClick={() => navigate('/projects')} className="text-white/20 hover:text-white transition-all text-xs font-light tracking-[0.2em] flex items-center gap-3 uppercase">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
            BACK TO PROJECTS
          </button>
          <div className="flex flex-col items-end gap-2">
            {apiError && (
              <p className="text-red-400 text-xs text-right">{apiError}</p>
            )}
            {isLocked ? (
              <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px] font-bold uppercase tracking-widest">
                <Lock size={13} />
                Locked
              </div>
            ) : (
              <button
                onClick={navToNext}
                disabled={!canContinue || isSubmitting}
                className={`group flex items-center gap-4 transition-all font-light tracking-[0.2em] text-xs uppercase ${canContinue && !isSubmitting ? 'text-white/60 hover:text-white cursor-pointer' : 'text-white/10 cursor-not-allowed'}`}
              >
                {isSubmitting ? 'SAVING...' : 'CONTINUE'}
                <div className={`w-8 h-px transition-all ${canContinue && !isSubmitting ? 'bg-white/10 group-hover:w-12 group-hover:bg-white/40' : 'bg-white/5'}`} />
              </button>
            )}
          </div>
        </div>
      </div>
    </WorkflowLayout>
  );
}
