// Робота з даними. Якщо задано VITE_SUPABASE_URL — справжня база Supabase,
// інакше демо-режим: імпортовані оголошення + те, що додано в цьому браузері.
import { createClient } from '@supabase/supabase-js'
import imported from '../data/imported.json'
import { todayLondon } from './utils.js'

const URL_ = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
export const supabase = URL_ && KEY ? createClient(URL_, KEY) : null
export const DEMO = !supabase

const BUCKET = 'listing-media'
const LOCAL_KEY = 'khatka-demo-listings'

const isLive = (l) => l.status !== 'removed' && l.available_to >= todayLondon()

function localAll() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]') } catch { return [] }
}
function localSave(arr) { localStorage.setItem(LOCAL_KEY, JSON.stringify(arr)) }

async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
}
const randomToken = () => [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, '0')).join('')

export async function fetchListings() {
  if (supabase) {
    const { data, error } = await supabase.from('public_listings').select('*').order('created_at', { ascending: false })
    if (error) throw error
    return data
  }
  return [...localAll(), ...imported].filter(isLive)
}

export async function fetchListing(id) {
  if (supabase) {
    const { data, error } = await supabase.from('public_listings').select('*').eq('id', id).maybeSingle()
    if (error) throw error
    return data
  }
  return [...localAll(), ...imported].filter(isLive).find((l) => l.id === id) || null
}

// Завантажує фото й відео ({ type, blob, ext, contentType }[]) і повертає масив { type, url }.
export async function uploadMedia(items) {
  if (!items.length) return []
  if (supabase) {
    const folder = crypto.randomUUID()
    const out = []
    for (let i = 0; i < items.length; i++) {
      const it = items[i]
      const path = `${folder}/${i + 1}.${it.ext}`
      const { error } = await supabase.storage.from(BUCKET).upload(path, it.blob, { contentType: it.contentType })
      if (error) throw error
      out.push({ type: it.type, url: supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl })
    }
    return out
  }
  // демо: фото як data URL (живуть у цьому браузері), відео — тимчасове посилання до перезавантаження
  return Promise.all(items.map((it) => it.type === 'video'
    ? { type: 'video', url: URL.createObjectURL(it.blob) }
    : new Promise((res) => {
      const r = new FileReader()
      r.onload = () => res({ type: 'image', url: r.result })
      r.readAsDataURL(it.blob)
    })))
}

export async function createListing(payload) {
  if (supabase) {
    const { data, error } = await supabase.rpc('create_listing', { p: payload })
    if (error) throw error
    return data // { id, token }
  }
  const token = randomToken()
  const row = { ...payload, id: crypto.randomUUID(), created_at: new Date().toISOString(), source: 'site', status: 'active', manage_token_hash: await sha256(token) }
  localSave([row, ...localAll()])
  return { id: row.id, token }
}

export async function getByToken(token) {
  if (supabase) {
    const { data, error } = await supabase.rpc('get_listing_by_token', { p_token: token })
    if (error) throw error
    return data?.[0] || null
  }
  const h = await sha256(token)
  return localAll().find((l) => l.manage_token_hash === h && isLive(l)) || null
}

export async function updateListing(token, patch) {
  if (supabase) {
    const { data, error } = await supabase.rpc('update_listing', { p_token: token, p: patch })
    if (error) throw error
    return data
  }
  const h = await sha256(token)
  localSave(localAll().map((l) => (l.manage_token_hash === h ? { ...l, ...patch } : l)))
  return true
}

export async function removeListing(token) {
  if (supabase) {
    const { data, error } = await supabase.rpc('remove_listing', { p_token: token })
    if (error) throw error
    return data
  }
  const h = await sha256(token)
  localSave(localAll().map((l) => (l.manage_token_hash === h ? { ...l, status: 'removed' } : l)))
  return true
}
