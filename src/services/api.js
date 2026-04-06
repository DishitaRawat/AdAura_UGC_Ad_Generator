const BASE_URL = 'http://localhost:8000'

export function getToken() {
  return localStorage.getItem('adaura_token')
}

export function logout() {
  localStorage.removeItem('adaura_token')
  localStorage.removeItem('adaura_user')
  sessionStorage.removeItem('isLoggedIn')
  window.location.href = '/login'
}

async function urlToBase64DataUrl(url) {
  const res = await fetch(url)
  const blob = await res.blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

// Avatars - local images from public/assets/images/avatars/{gender}/
const LOCAL_AVATARS = {
  female: [
    'avatar_f1.png',
    'avatar_f2.png',
    'avatar_f4.png',
    'avatar_f5.png',
    'avatar_f6.png',
    'avatar_f7.png',
    'avatar_f8.jpeg',
  ],
  male: [
    'avatar_m1.png',
    'avatar_m2.png',
    'avatar_m3.png',
    'avatar_m4.png',
    'avatar_m5.png',
    'avatar_m6.png',
    'avatar_m7.png',
  ],
}

export async function fetchAvatars(gender = 'female') {
  const files = LOCAL_AVATARS[gender] ?? LOCAL_AVATARS.female
  const avatars = files.map((file, i) => ({
    id: `${gender}-${i}`,
    imageUrl: `/assets/images/avatars/${gender}/${file}`,
  }))
  return { avatars }
}

// Create product - POST /api/products
// Called by ProductDetailsPage on Continue.
export async function createProduct({ name, description, targetAudience, platform, imageUrls = [] }) {
  // Convert all uploaded images to base64 data URLs
  const base64Images = await Promise.all(
    imageUrls.map(async (url) => {
      if (!url) return ''
      if (url.startsWith('data:')) return url
      try { return await urlToBase64DataUrl(url) }
      catch (e) { console.warn('[api] Could not convert image to base64:', e); return '' }
    })
  )
  const [primaryImage, ...extraImages] = base64Images.filter(Boolean)

  const res = await fetch(`${BASE_URL}/api/products`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
    },
    body: JSON.stringify({
      product_type:           name,
      product_image:          primaryImage || '',
      product_description:    description,
      target_audience:        targetAudience,
      platform,
      extra_product_images:   extraImages.length ? extraImages : null,
    }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Create product failed: ${res.status}`)
  }
  return res.json()
}

// Save avatar - PUT /api/products/{id}/avatar
// Called by GenderAvatarSelection on Continue.
// Converts the local image URL to a base64 data URL first — the backend
// needs a data URL to run image generation later.
export async function saveAvatarToProduct(productId, { gender, imageUrl }) {
  let avatarImageDataUrl = imageUrl
  if (imageUrl && !imageUrl.startsWith('data:')) {
    try {
      avatarImageDataUrl = await urlToBase64DataUrl(imageUrl)
    } catch (e) {
      console.warn('[api] Could not convert avatar image to base64:', e)
    }
  }
  const res = await fetch(`${BASE_URL}/api/products/${productId}/avatar`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      avatar_gender:      gender,
      avatar_image_url:   avatarImageDataUrl,
      avatar_source_url:  imageUrl, // original local path for resume matching
    }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Save avatar failed: ${res.status}`)
  }
  return res.json()
}

// Generate ad image - POST /api/products/{id}/generate-image
// Called by CombinedImage page. Returns: { composedImageUrl: string }
export async function generateAdImage(productId) {
  const res = await fetch(`${BASE_URL}/api/products/${productId}/generate-image`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Generate image failed: ${res.status}`)
  }
  const data = await res.json()
  return { composedImageUrl: data.image_url }
}

// Generate 3 script variations - POST /api/products/{id}/generate-scripts
// Called by ScriptGeneration page.
// Backend returns { scripts: [{variation, tone, hook, hook_word_count, body, body_word_count, cta, cta_word_count}] }
// Returns the raw array of 3 variation objects.
export async function generateScripts(productId, tone = 'relatable') {
  const res = await fetch(`${BASE_URL}/api/products/${productId}/generate-scripts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tone }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Generate scripts failed: ${res.status}`)
  }
  const data = await res.json()
  return data.scripts
}

// Fetch a single product by ID - GET /api/products/{id}
export async function fetchProduct(productId) {
  const token = getToken()
  const res = await fetch(`${BASE_URL}/api/products/${productId}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Fetch product failed: ${res.status}`)
  }
  return res.json()
}

// ── VIDEO PIPELINE ─────────────────────────────────────────────────────────

// Step 1: Build 3 Veo-3 scene prompts from the selected script + generated image
// POST /api/products/{id}/generate-veo3-prompts
export async function generateVeo3Prompts(productId, variation = 1) {
  const res = await fetch(`${BASE_URL}/api/products/${productId}/generate-veo3-prompts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ variation }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Veo-3 prompt generation failed: ${res.status}`)
  }
  return res.json()
}

// Step 2: Submit all 3 Veo 3.1 Fast jobs concurrently — returns operation names immediately
// POST /api/products/{id}/generate-videos
export async function generateVideos(productId) {
  const res = await fetch(`${BASE_URL}/api/products/${productId}/generate-videos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Video generation submission failed: ${res.status}`)
  }
  return res.json()
}

// Step 3: Poll all 3 LRO operations — returns per-clip status + data URLs when done
// GET /api/products/{id}/video-status
// Returns: { overall: 'processing'|'complete', clips: { hook, body, cta: { status, video_url } } }
export async function getVideoStatus(productId) {
  const res = await fetch(`${BASE_URL}/api/products/${productId}/video-status`)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Video status poll failed: ${res.status}`)
  }
  return res.json()
}

// Regenerate ONE clip — enforces 1x per clip limit (409 if already used)
// POST /api/products/{id}/regenerate-clip
export async function regenerateClip(productId, sceneKey) {
  const res = await fetch(`${BASE_URL}/api/products/${productId}/regenerate-clip`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scene_key: sceneKey }),
  })
  if (res.status === 409) {
    const err = await res.json().catch(() => ({}))
    throw new Error(`LIMIT_REACHED:${err.detail || 'Regeneration limit reached'}`)
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Clip regeneration failed: ${res.status}`)
  }
  return res.json()
}

// Fetch saved base64 video clips from DB — use on Preview/Export mount
// GET /api/products/{id}/get-videos
export async function getVideos(productId) {
  const res = await fetch(`${BASE_URL}/api/products/${productId}/get-videos`)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Get videos failed: ${res.status}`)
  }
  return res.json() // { clips: { hook, body, cta } }
}

// Mark product as exported
// POST /api/products/{id}/export
export async function markExported(productId) {
  const token = getToken()
  const res = await fetch(`${BASE_URL}/api/products/${productId}/export`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Export failed: ${res.status}`)
  }
  return res.json()
}

// Merge hook + body + cta into one video via FFmpeg on the backend
// POST /api/products/{id}/merge-videos → { video_url: 'data:video/mp4;base64,...' }
export async function mergeVideos(productId, force = false) {
  const token = getToken()
  const url = `${BASE_URL}/api/products/${productId}/merge-videos${force ? '?force=true' : ''}`
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Merge videos failed: ${res.status}`)
  }
  return res.json() // { video_url }
}

// ── END VIDEO PIPELINE ──────────────────────────────────────────────────────

// Fetch user projects - GET /api/user-products
// Returns array of project-like objects for the logged-in user from ai_products.
export async function fetchProjects() {
  const token = getToken()
  const res = await fetch(`${BASE_URL}/api/user-products`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Fetch projects failed: ${res.status}`)
  }
  const rows = await res.json()
  // Normalise ai_products rows to the shape ProjectCard expects
  return rows.map((p) => ({
    id: p.id,
    title: p.product_type || 'Untitled Project',
    thumbnail_url: p.generated_image || p.product_image || null,
    // Gallery shows generated image if available; otherwise cycle through product images
    all_images: p.generated_image
      ? [p.generated_image]
      : [p.product_image, ...(Array.isArray(p.extra_product_images) ? p.extra_product_images : [])].filter(Boolean),
    status: p.status,
    created_at: p.created_at,
    updated_at: p.updated_at,
  }))
}
