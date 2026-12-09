import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { passwordValid } from '../passwordValidation'

export function AuthPage({ mode: modeProp }: { mode?: 'login'|'register' } = {}) {
  const { mode: modeParam } = useParams()
  const mode = modeProp || modeParam || 'login'
  const registerMode = mode === 'register'
  const { login, register, enterDemo, demoMode } = useStore()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', phone: '', identifier: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError('')
    if (registerMode && !passwordValid(form.password)) { setError('Password must be 8+ characters with uppercase, lowercase, and a number.'); return }
    setBusy(true)
    try {
      if (registerMode) await register({ name: form.name, email: form.email, phone: form.phone, password: form.password })
      else await login(form.identifier, form.password)
      navigate('/')
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to sign in.') }
    finally { setBusy(false) }
  }
  return (
    <div className="auth-page">
      <section className="auth-art">
        <div className="auth-copy"><span className="eyebrow">Easy living, beautifully made</span><h1>Find things you'll love.</h1><p>Discover considered essentials for every part of your day.</p></div>
        <div className="orb orb-one" /><div className="orb orb-two" />
      </section>
      <section className="auth-card-wrap">
        <form className="auth-card" onSubmit={submit}>
          <div className="auth-heading"><h2>{registerMode ? 'Create account' : 'Welcome back'}</h2><p>{registerMode ? 'Join EasyShop in a minute.' : 'Sign in with email or phone.'}</p></div>
          {registerMode ? <>
            <label>Full name<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Alex Morgan" /></label>
            <label>Email address<input required type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} placeholder="alex@example.com" /></label>
            <label>Phone number<input required type="tel" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="+1 555 0100" /></label>
          </> : <label>Email or phone<input required value={form.identifier} onChange={e=>setForm({...form,identifier:e.target.value})} placeholder="Email or phone number" /></label>}
          <label>Password<input required type="password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})} placeholder="••••••••" /></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="button primary wide" disabled={busy}>{busy ? 'Please wait…' : registerMode ? 'Create account' : 'Sign in'}</button>
          <p className="auth-switch">{registerMode ? 'Already have an account?' : 'New to EasyShop?'} <a href={registerMode ? '/login' : '/register'}>{registerMode ? 'Sign in' : 'Create account'}</a></p>
          <div className="demo-actions">
            <p>Want to explore without connecting an account?</p>
            <button type="button" className="button wide" onClick={()=>{enterDemo('customer');navigate('/')}}>Preview customer demo</button>
            <button type="button" className="button wide" onClick={()=>{enterDemo('admin');navigate('/admin')}}>Preview admin demo</button>
            {demoMode && <span className="demo-note">Demo mode is active. Changes are not saved to a backend.</span>}
          </div>
        </form>
      </section>
    </div>
  )
}
