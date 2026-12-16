import { Link, Route, Routes, useLocation } from 'react-router-dom'
import SearchPage from './pages/SearchPage.jsx'
import PostPage from './pages/PostPage.jsx'
import ManagePage from './pages/ManagePage.jsx'
import { DEMO } from './lib/api.js'

export default function App() {
  const { pathname } = useLocation()
  return (
    <div className="app">
      <header className="header">
        <Link to="/" className="logo">🏠 Хатка<span className="logo-sub">житло в Лондоні на тиждень чи місяць</span></Link>
        {pathname !== '/post' && <Link to="/post" className="btn btn-primary">+ Розмістити житло</Link>}
      </header>
      {DEMO && (
        <div className="demo-banner">
          Демо-режим: нові оголошення зберігаються тільки у вашому браузері. Підключіть Supabase, щоб їх бачили всі.
        </div>
      )}
      <Routes>
        <Route path="/" element={<SearchPage />} />
        <Route path="/listing/:id" element={<SearchPage />} />
        <Route path="/post" element={<PostPage />} />
        <Route path="/manage/:token" element={<ManagePage />} />
        <Route path="*" element={<div className="page"><h2>Сторінку не знайдено</h2><Link to="/">На головну</Link></div>} />
      </Routes>
    </div>
  )
}
