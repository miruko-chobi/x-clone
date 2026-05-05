import { supabase } from './supabase.js'

// ===== DOM refs =====
const authScreen = document.getElementById('auth-screen')
const feedScreen = document.getElementById('feed-screen')
const authForm = document.getElementById('auth-form')
const emailInput = document.getElementById('email')
const passwordInput = document.getElementById('password')
const authBtn = document.getElementById('auth-btn')
const authError = document.getElementById('auth-error')
const tabs = document.querySelectorAll('.tab')
const userEmailDisplay = document.getElementById('user-email-display')
const logoutBtn = document.getElementById('logout-btn')
const postContent = document.getElementById('post-content')
const charCount = document.getElementById('char-count')
const postBtn = document.getElementById('post-btn')
const postError = document.getElementById('post-error')
const postsList = document.getElementById('posts-list')

// ===== State =====
let currentMode = 'login'
let currentUser = null
let postsSubscription = null

// ===== Auth tab switch =====
tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('active'))
    tab.classList.add('active')
    currentMode = tab.dataset.tab
    authBtn.textContent = currentMode === 'login' ? 'ログイン' : '新規登録'
    authError.textContent = ''
  })
})

// ===== Auth form submit =====
authForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  authError.textContent = ''
  authBtn.disabled = true
  authBtn.textContent = '処理中...'

  const email = emailInput.value.trim()
  const password = passwordInput.value

  try {
    if (currentMode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
    } else {
      const { error } = await supabase.auth.signUp({ email, password })
      if (error) throw error
      authError.style.color = '#00ba7c'
      authError.textContent = '確認メールを送信しました。メールを確認してください。'
      authBtn.disabled = false
      authBtn.textContent = '新規登録'
      return
    }
  } catch (err) {
    authError.style.color = '#f4212e'
    authError.textContent = err.message
  }

  authBtn.disabled = false
  authBtn.textContent = currentMode === 'login' ? 'ログイン' : '新規登録'
})

// ===== Logout =====
logoutBtn.addEventListener('click', async () => {
  await supabase.auth.signOut()
})

// ===== Char counter =====
postContent.addEventListener('input', () => {
  const remaining = 280 - postContent.value.length
  charCount.textContent = remaining
  charCount.className = 'char-count'
  if (remaining <= 20) charCount.classList.add('warn')
  if (remaining < 0) charCount.classList.add('danger')
})

// ===== Post tweet =====
postBtn.addEventListener('click', async () => {
  const content = postContent.value.trim()
  postError.textContent = ''

  if (!content) return
  if (content.length > 280) {
    postError.textContent = '280文字以内で入力してください。'
    return
  }

  postBtn.disabled = true
  postBtn.textContent = '投稿中...'

  const { error } = await supabase
    .from('posts')
    .insert({ content, user_id: currentUser.id, user_email: currentUser.email })

  if (error) {
    postError.textContent = error.message
  } else {
    postContent.value = ''
    charCount.textContent = '280'
    charCount.className = 'char-count'
  }

  postBtn.disabled = false
  postBtn.textContent = '投稿する'
})

// ===== Render posts =====
function renderPost(post) {
  const el = document.createElement('div')
  el.className = 'post-item'
  el.dataset.id = post.id

  const isOwn = currentUser && post.user_id === currentUser.id
  const date = new Date(post.created_at).toLocaleString('ja-JP', {
    month: 'numeric', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })

  el.innerHTML = `
    <div class="post-header">
      <span class="post-author">${escapeHtml(post.user_email)}</span>
      <div style="display:flex;gap:8px;align-items:center">
        <span class="post-time">${date}</span>
        ${isOwn ? `<button class="delete-btn" data-id="${post.id}">削除</button>` : ''}
      </div>
    </div>
    <p class="post-text">${escapeHtml(post.content)}</p>
  `

  if (isOwn) {
    el.querySelector('.delete-btn').addEventListener('click', async () => {
      await supabase.from('posts').delete().eq('id', post.id)
    })
  }

  return el
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

async function loadPosts() {
  const { data, error } = await supabase
    .from('posts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) {
    postsList.innerHTML = `<p class="loading-text">読み込みエラー: ${error.message}</p>`
    return
  }

  postsList.innerHTML = ''
  if (data.length === 0) {
    postsList.innerHTML = '<p class="loading-text">まだ投稿がないばい。最初の一言をどうぞ！</p>'
    return
  }
  data.forEach(post => postsList.appendChild(renderPost(post)))
}

// ===== Realtime subscription =====
function subscribeRealtime() {
  postsSubscription = supabase
    .channel('posts-channel')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, () => {
      loadPosts()
    })
    .subscribe()
}

function unsubscribeRealtime() {
  if (postsSubscription) {
    supabase.removeChannel(postsSubscription)
    postsSubscription = null
  }
}

// ===== Screen switch =====
function showFeed(user) {
  currentUser = user
  userEmailDisplay.textContent = user.email
  authScreen.classList.add('hidden')
  feedScreen.classList.remove('hidden')
  loadPosts()
  subscribeRealtime()
}

function showAuth() {
  currentUser = null
  unsubscribeRealtime()
  feedScreen.classList.add('hidden')
  authScreen.classList.remove('hidden')
  authError.textContent = ''
  authError.style.color = '#f4212e'
  emailInput.value = ''
  passwordInput.value = ''
}

// ===== Auth state listener =====
supabase.auth.onAuthStateChange((_event, session) => {
  if (session?.user) {
    showFeed(session.user)
  } else {
    showAuth()
  }
})
