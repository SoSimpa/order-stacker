import { useState, useEffect } from 'react'
import { RefreshCw, Calendar, Layers, DollarSign, Package, Mail } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import AccountManagement from '../components/AccountManagement'

export default function DashboardPage({ token }) {
  const [window, setWindow] = useState('daily')
  const [customHours, setCustomHours] = useState(6)
  const [stacks, setStacks] = useState([])
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncResult, setSyncResult] = useState(null)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [error, setError] = useState('')

  const fetchStacks = async () => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams()
      if (window === 'custom') {
        params.set('hours', customHours)
      } else {
        params.set('window', window)
      }
      const res = await fetch(`/orders/stacked?${params}`)
      if (!res.ok) throw new Error('Failed to load orders')
      const data = await res.json()
      setStacks(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchStacks()
  }, [window, customHours])

  const triggerSync = async () => {
    setSyncing(true)
    setSyncResult(null)
    setError('')
    try {
      const body = {}
      if (startDate) body.start_date = startDate
      if (endDate) body.end_date = endDate
      const res = await fetch('/sync/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail || 'Sync failed')
      }
      const data = await res.json()
      setSyncResult(data)
      fetchStacks()
    } catch (err) {
      setError(err.message)
    } finally {
      setSyncing(false)
    }
  }

  const totalSpend = stacks.reduce((sum, s) => sum + (Number(s.total_spend) || 0), 0)
  const totalOrders = stacks.reduce((sum, s) => sum + (s.order_count || 0), 0)

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="text-zinc-400 text-sm mt-1">Stack and review order confirmations from your connected mailboxes</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <StatCard icon={Package} label="Orders" value={totalOrders} />
        <StatCard icon={DollarSign} label="Total Spend" value={`$${totalSpend.toFixed(2)}`} />
        <StatCard icon={Layers} label="Windows" value={stacks.length} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Accounts + Sync */}
        <div className="lg:col-span-1 space-y-6">
          <AccountManagement onAccountsChange={setAccounts} />

          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
            <h2 className="font-medium mb-4 flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-emerald-400" />
              Sync Orders
            </h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-500 mb-1">Start date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-500 mb-1">End date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-sm"
                />
              </div>
              <button
                onClick={triggerSync}
                disabled={syncing || accounts.length === 0}
                className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-zinc-950 font-medium py-2 rounded-lg text-sm flex items-center justify-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing…' : 'Sync now'}
              </button>
              {accounts.length === 0 && (
                <p className="text-xs text-zinc-500">Add an account first</p>
              )}
              {syncResult && (
                <p className="text-sm text-emerald-400">
                  Synced {syncResult.synced} orders ({syncResult.uids_checked} checked)
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Right: Stacked orders */}
        <div className="lg:col-span-2">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {['hourly', 'daily', 'weekly'].map((w) => (
              <button
                key={w}
                onClick={() => setWindow(w)}
                className={`px-3 py-1.5 rounded-lg text-sm capitalize transition ${
                  window === w
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {w}
              </button>
            ))}
            <button
              onClick={() => setWindow('custom')}
              className={`px-3 py-1.5 rounded-lg text-sm transition ${
                window === 'custom'
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              Custom
            </button>
            {window === 'custom' && (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={customHours}
                  onChange={(e) => setCustomHours(Number(e.target.value))}
                  className="w-16 bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1 text-sm"
                />
                <span className="text-sm text-zinc-500">hours</span>
              </div>
            )}
            <button
              onClick={fetchStacks}
              className="ml-auto text-sm text-zinc-400 hover:text-white flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>

          {error && (
            <div className="mb-4 text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {loading ? (
            <div className="text-center py-12 text-zinc-500">Loading stacks…</div>
          ) : stacks.length === 0 ? (
            <div className="text-center py-16 border border-dashed border-zinc-800 rounded-2xl">
              <Calendar className="w-8 h-8 text-zinc-600 mx-auto mb-3" />
              <p className="text-zinc-400">No orders yet</p>
              <p className="text-sm text-zinc-600 mt-1">
                Add an account and sync to see stacked orders
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {stacks.map((stack, i) => (
                <StackCard key={i} stack={stack} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function StatCard({ icon: Icon, label, value }) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
      <div className="flex items-center gap-2 text-zinc-400 text-sm mb-1">
        <Icon className="w-4 h-4" />
        {label}
      </div>
      <div className="text-2xl font-semibold">{value}</div>
    </div>
  )
}

function StackCard({ stack }) {
  const [open, setOpen] = useState(false)
  const start = stack.window_start ? format(parseISO(stack.window_start), 'MMM d, yyyy HH:mm') : '—'
  const end = stack.window_end ? format(parseISO(stack.window_end), 'MMM d, yyyy HH:mm') : '—'

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-zinc-800/40 transition"
      >
        <div>
          <div className="font-medium text-sm">{start}</div>
          <div className="text-xs text-zinc-500">to {end}</div>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-zinc-400">{stack.order_count} orders</span>
          <span className="font-medium text-emerald-400">
            ${Number(stack.total_spend || 0).toFixed(2)}
          </span>
        </div>
      </button>
      {open && stack.orders && (
        <div className="border-t border-zinc-800 divide-y divide-zinc-800/60">
          {stack.orders.map((order, i) => (
            <div key={i} className="px-4 py-2.5 flex items-center justify-between text-sm">
              <div>
                <div className="font-medium">{order.merchant || 'Unknown merchant'}</div>
                <div className="text-xs text-zinc-500">
                  {order.order_number || '—'} · {order.ordered_at ? format(parseISO(order.ordered_at), 'MMM d') : ''}
                </div>
              </div>
              <div className="text-emerald-400">
                ${Number(order.total_amount || 0).toFixed(2)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
