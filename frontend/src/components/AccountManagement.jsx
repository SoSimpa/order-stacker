import { useState, useEffect } from 'react'
import { Mail, Plus, Trash2, Shield, CheckCircle, AlertCircle } from 'lucide-react'

export default function AccountManagement({ onAccountsChange }) {
  const [accounts, setAccounts] = useState([])
  const [showAdd, setShowAdd] = useState(false)
  const [provider, setProvider] = useState('icloud')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const fetchAccounts = async () => {
    try {
      const res = await fetch('/accounts')
      if (res.ok) {
        const data = await res.json()
        setAccounts(data)
        onAccountsChange?.(data)
      }
    } catch {}
  }

  useEffect(() => {
    fetchAccounts()
  }, [])

  const addAccount = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)
    try {
      const res = await fetch('/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          email_address: email,
          password: provider === 'icloud' ? password : undefined,
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail || 'Failed to add account')
      }
      setSuccess('Account added and encrypted')
      setEmail('')
      setPassword('')
      setShowAdd(false)
      fetchAccounts()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const removeAccount = async (id) => {
    if (!confirm('Remove this mail account?')) return
    await fetch(`/accounts/${id}`, { method: 'DELETE' })
    fetchAccounts()
  }

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-medium flex items-center gap-2">
          <Mail className="w-4 h-4 text-emerald-400" />
          Connected Accounts
        </h2>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="flex items-center gap-1.5 text-sm bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 px-3 py-1.5 rounded-lg"
        >
          <Plus className="w-3.5 h-3.5" />
          Add account
        </button>
      </div>

      {accounts.length === 0 && !showAdd && (
        <p className="text-sm text-zinc-500">No mail accounts connected yet.</p>
      )}

      <div className="space-y-2 mb-4">
        {accounts.map((acc) => (
          <div
            key={acc.id}
            className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-zinc-800 flex items-center justify-center">
                <Mail className="w-4 h-4 text-zinc-400" />
              </div>
              <div>
                <div className="text-sm font-medium">{acc.email_address}</div>
                <div className="text-xs text-zinc-500 capitalize flex items-center gap-1">
                  {acc.provider}
                  {acc.has_credentials && (
                    <CheckCircle className="w-3 h-3 text-emerald-400" />
                  )}
                </div>
              </div>
            </div>
            <button
              onClick={() => removeAccount(acc.id)}
              className="text-zinc-500 hover:text-red-400 p-1"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {showAdd && (
        <form onSubmit={addAccount} className="border-t border-zinc-800 pt-4 space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setProvider('icloud')}
              className={`flex-1 py-2 rounded-lg text-sm border ${
                provider === 'icloud'
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400'
                  : 'border-zinc-800 text-zinc-400'
              }`}
            >
              iCloud
            </button>
            <button
              type="button"
              onClick={() => setProvider('google')}
              className={`flex-1 py-2 rounded-lg text-sm border ${
                provider === 'google'
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400'
                  : 'border-zinc-800 text-zinc-400'
              }`}
            >
              Gmail (OAuth)
            </button>
          </div>

          {provider === 'icloud' ? (
            <>
              <input
                type="email"
                required
                placeholder="name@icloud.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
              />
              <div>
                <input
                  type="password"
                  required
                  placeholder="App-specific password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                />
                <p className="text-xs text-zinc-500 mt-1.5 flex items-center gap-1">
                  <Shield className="w-3 h-3" />
                  Encrypted at rest with Fernet. Generate at appleid.apple.com
                </p>
              </div>
            </>
          ) : (
            <a
              href="/auth/google/login"
              className="block w-full text-center border border-zinc-800 hover:bg-zinc-800/50 py-2.5 rounded-lg text-sm"
            >
              Continue with Google
            </a>
          )}

          {provider === 'icloud' && (
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-medium py-2 rounded-lg text-sm"
            >
              {loading ? 'Saving…' : 'Save encrypted account'}
            </button>
          )}

          {error && (
            <p className="text-sm text-red-400 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" /> {error}
            </p>
          )}
          {success && (
            <p className="text-sm text-emerald-400 flex items-center gap-1">
              <CheckCircle className="w-3.5 h-3.5" /> {success}
            </p>
          )}
        </form>
      )}
    </div>
  )
}
