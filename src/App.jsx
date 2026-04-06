import { Routes, Route, Navigate } from 'react-router-dom'
import { AdauraProvider } from './context/AdauraContext'
import AppLayout from './components/layout/AppLayout'
import GenderAvatarSelection from './pages/GenderAvatarSelection'
import CombinedImage from './pages/CombinedImage'
import ScriptGeneration from './pages/ScriptGeneration'
import VideoGeneration from './pages/VideoGeneration'
import Preview from './pages/Preview'
import Export from './pages/Export'
import LandingPage from './pages/LandingPage'
import Login from './components/auth/Login'
import Register from './components/auth/Register'
import ForgotPassword from './components/auth/ForgotPassword'
import ProjectsPage from './pages/ProjectsPage'
import ProductDetailsPage from './pages/ProductDetailsPage'
import Profile from './pages/Profile'
import ProtectedRoute from './components/auth/ProtectedRoute'

export default function App() {
  return (
    <AdauraProvider>
      <Routes>
        {/* Auth routes without AppLayout */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />

        {/* Public landing page */}
        <Route path="/landing" element={<LandingPage />} />

        {/* Main app inside layout (all protected) */}
        <Route path="/" element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
          <Route index element={<Navigate to="/projects" replace />} />

          {/* Main workflow */}
          <Route path="gender" element={<GenderAvatarSelection />} />
          <Route path="compose" element={<CombinedImage />} />
          <Route path="script" element={<ScriptGeneration />} />
          <Route path="video-gen" element={<VideoGeneration />} />
          <Route path="preview" element={<Preview />} />
          <Route path="export" element={<Export />} />

          {/* Dashboard & profile */}
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="profile" element={<Profile />} />
          <Route path="product-details" element={<ProductDetailsPage />} />

          {/* fallback inside app */}
          <Route path="*" element={<Navigate to="/projects" replace />} />
        </Route>

        {/* global fallback */}
        <Route path="*" element={<Navigate to="/landing" replace />} />
      </Routes>
    </AdauraProvider>
  )
}
