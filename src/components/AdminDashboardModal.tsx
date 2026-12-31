import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Ban,
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  Search,
  Server,
  Shield,
  Users,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/apiClient';
import type { AdminActionLog, ServerMetrics, UserProfile } from '../types/saas';

type AdminTab = 'overview' | 'users' | 'system' | 'logs';
type ChartRange = 'daily' | 'weekly' | 'monthly';
type StatusFilter = 'all' | 'active' | 'blocked';

const PAGE_SIZE = 25;

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  // Neutralize CSV formula injection (Excel / Sheets)
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function formatTs(ts: { toDate?: () => Date } | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  const d = ts.toDate();
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function getWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function AdminDashboardModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const { user, isOwner } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [chartRange, setChartRange] = useState<ChartRange>('daily');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [lastDocCursor, setLastDocCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMoreUsers, setHasMoreUsers] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [actionBusyUid, setActionBusyUid] = useState<string | null>(null);

  const [totalCount, setTotalCount] = useState<number>(0);
  const [blockedCount, setBlockedCount] = useState<number>(0);

  const [metrics, setMetrics] = useState<ServerMetrics | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState(false);
  const [metricsError, setMetricsError] = useState<string | null>(null);

  const [logs, setLogs] = useState<AdminActionLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const [adminBanner, setAdminBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const writeAuditLog = useCallback(
    async (
      action: AdminActionLog['action'],
      targetUid: string,
      targetEmail: string,
      details: string
    ) => {
      if (!user || !isOwner) return;
      const logId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      try {
        await setDoc(doc(db, 'adminLogs', logId), {
          id: logId,
          actorUid: user.uid,
          actorEmail: user.email || '',
          action,
          targetUid: targetUid.slice(0, 128),
          targetEmail: targetEmail.slice(0, 254),
          details: details.slice(0, 500),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Audit log write skipped:', err);
      }
    },
    [user, isOwner]
  );

  const fetchCountsAndFirstPage = useCallback(async () => {
    if (!isOwner) return;
    setLoadingUsers(true);
    setAdminBanner(null);
    try {
      // Aggregate counts (cost-efficient server count queries)
      const [allCnt, blkCnt] = await Promise.all([
        getCountFromServer(collection(db, 'users')).catch(() => null),
        getCountFromServer(query(collection(db, 'users'), where('status', '==', 'blocked'))).catch(
          () => null
        ),
      ]);
      if (allCnt) setTotalCount(allCnt.data().count);
      if (blkCnt) setBlockedCount(blkCnt.data().count);

      const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(PAGE_SIZE));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => d.data() as UserProfile);
      setUsers(list);
      setLastDocCursor(snap.docs[snap.docs.length - 1] ?? null);
      setHasMoreUsers(snap.docs.length === PAGE_SIZE);
      if (!allCnt) setTotalCount(list.length);
      if (!blkCnt) setBlockedCount(list.filter((u) => u.status === 'blocked').length);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'users');
    } finally {
      setLoadingUsers(false);
    }
  }, [isOwner]);

  const fetchMoreUsers = useCallback(async () => {
    if (!isOwner || !lastDocCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const q = query(
        collection(db, 'users'),
        orderBy('createdAt', 'desc'),
        startAfter(lastDocCursor),
        limit(PAGE_SIZE)
      );
      const snap = await getDocs(q);
      const more = snap.docs.map((d) => d.data() as UserProfile);
      setUsers((prev) => {
        const seen = new Set(prev.map((u) => u.uid));
        return [...prev, ...more.filter((u) => !seen.has(u.uid))];
      });
      setLastDocCursor(snap.docs[snap.docs.length - 1] ?? lastDocCursor);
      setHasMoreUsers(snap.docs.length === PAGE_SIZE);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'users');
    } finally {
      setLoadingMore(false);
    }
  }, [isOwner, lastDocCursor, loadingMore]);

  const fetchSystemMetrics = useCallback(async () => {
    if (!isOwner) return;
    setLoadingMetrics(true);
    setMetricsError(null);
    try {
      const res = await apiFetch('/api/admin/metrics');
      const data = (await res.json()) as ServerMetrics & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load server metrics.');
      }
      setMetrics(data);
    } catch (err) {
      setMetricsError(err instanceof Error ? err.message : 'Unable to fetch metrics.');
    } finally {
      setLoadingMetrics(false);
    }
  }, [isOwner]);

  const fetchLogs = useCallback(async () => {
    if (!isOwner) return;
    setLoadingLogs(true);
    try {
      const q = query(collection(db, 'adminLogs'), orderBy('createdAt', 'desc'), limit(50));
      const snap = await getDocs(q);
      setLogs(snap.docs.map((d) => d.data() as AdminActionLog));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'adminLogs');
    } finally {
      setLoadingLogs(false);
    }
  }, [isOwner]);

  useEffect(() => {
    if (!isOpen || !isOwner) return;
    void fetchCountsAndFirstPage();
    void fetchSystemMetrics();
  }, [isOpen, isOwner, fetchCountsAndFirstPage, fetchSystemMetrics]);

  useEffect(() => {
    if (!isOpen || !isOwner) return;
    if (tab === 'logs') void fetchLogs();
    if (tab === 'system') void fetchSystemMetrics();
  }, [isOpen, isOwner, tab, fetchLogs, fetchSystemMetrics]);

  const handleToggleBlock = async (target: UserProfile) => {
    if (!isOwner || target.role === 'owner') return;
    const nextStatus = target.status === 'active' ? 'blocked' : 'active';
    setActionBusyUid(target.uid);
    setAdminBanner(null);
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setUsers((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, status: nextStatus } : u))
      );
      setBlockedCount((c) => Math.max(0, c + (nextStatus === 'blocked' ? 1 : -1)));
      await writeAuditLog(
        nextStatus === 'blocked' ? 'block_user' : 'unblock_user',
        target.uid,
        target.email,
        `Account status changed from ${target.status} to ${nextStatus}.`
      );
      setAdminBanner({
        type: 'ok',
        text: `${target.email} is now ${nextStatus === 'blocked' ? 'Blocked' : 'Active'}.`,
      });
    } catch (err) {
      setAdminBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update user status.',
      });
    } finally {
      setActionBusyUid(null);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, statusFilter, searchQuery]);

  const handleExportCsv = async () => {
    const headers = [
      'UID',
      'Full Name',
      'Gmail',
      'Role',
      'Status',
      'Signup Date',
      'Last Login',
      'Total Sessions',
      'Videos Uploaded',
      'Captions Generated',
      'Translations',
      'B-Roll Analyzed',
      'B-Roll Generated',
      'Exports',
    ];
    const rows = filteredUsers.map((u) => [
      u.uid,
      u.displayName,
      u.email,
      u.role,
      u.status,
      formatTs(u.createdAt),
      formatTs(u.lastLoginAt),
      u.totalSessions,
      u.usage?.videosUploaded ?? 0,
      u.usage?.captionsGenerated ?? 0,
      u.usage?.translations ?? 0,
      u.usage?.brollAnalyzed ?? 0,
      u.usage?.brollImagesGenerated ?? 0,
      u.usage?.exportsCompleted ?? 0,
    ]);
    const csv = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cinecaption-users-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    await writeAuditLog(
      'export_csv',
      'bulk',
      user?.email || '',
      `Exported ${filteredUsers.length} user record(s) to CSV.`
    );
  };

  // Registration summary stats & chart buckets computed from loaded records
  const { newLast7Days, registrationChartData, featureUsageData } = useMemo(() => {
    const nowMs = Date.now();
    const sevenDaysMs = 7 * 86400 * 1000;
    let recent7 = 0;

    const bucketMap = new Map<string, number>();
    const usageTotals = {
      Videos: 0,
      Captions: 0,
      Translations: 0,
      'B-Roll AI': 0,
      Images: 0,
      Exports: 0,
    };

    for (const u of users) {
      const created = u.createdAt?.toDate?.();
      if (created) {
        if (nowMs - created.getTime() <= sevenDaysMs) recent7++;
        const key =
          chartRange === 'daily'
            ? u.signupDateKey || created.toISOString().slice(0, 10)
            : chartRange === 'weekly'
              ? getWeekKey(created)
              : created.toISOString().slice(0, 7);
        bucketMap.set(key, (bucketMap.get(key) ?? 0) + 1);
      }
      usageTotals.Videos += u.usage?.videosUploaded ?? 0;
      usageTotals.Captions += u.usage?.captionsGenerated ?? 0;
      usageTotals.Translations += u.usage?.translations ?? 0;
      usageTotals['B-Roll AI'] += u.usage?.brollAnalyzed ?? 0;
      usageTotals.Images += u.usage?.brollImagesGenerated ?? 0;
      usageTotals.Exports += u.usage?.exportsCompleted ?? 0;
    }

    const regData = Array.from(bucketMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([period, signups]) => ({ period, signups }));

    const featData = Object.entries(usageTotals).map(([feature, count]) => ({
      feature,
      count,
    }));

    return {
      newLast7Days: recent7,
      registrationChartData: regData,
      featureUsageData: featData,
    };
  }, [users, chartRange]);

  if (!isOpen || !isOwner) return null;

  const activeTotal = Math.max(0, totalCount - blockedCount);

  return (
    <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-6xl h-[90vh] max-h-[860px] rounded-2xl border border-white/[0.1] bg-[#0E0E15] text-[#F4F4F6] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-white/[0.08] bg-[#12121B] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white">
              <Shield className="w-4.5 h-4.5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-white">Owner Admin Dashboard</h2>
              <p className="text-[11px] text-zinc-400">
                Verified Super Admin · {user?.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void fetchCountsAndFirstPage();
                void fetchSystemMetrics();
                if (tab === 'logs') void fetchLogs();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-zinc-200 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] text-zinc-300 cursor-pointer"
              aria-label="Close Admin Dashboard"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="shrink-0 px-5 py-2.5 border-b border-white/[0.07] bg-[#0B0B11] flex items-center gap-2 overflow-x-auto">
          {(
            [
              { id: 'overview', label: 'Overview & Charts', icon: Activity },
              { id: 'users', label: `Users (${totalCount})`, icon: Users },
              { id: 'system', label: 'System & Export Queue', icon: Server },
              { id: 'logs', label: 'Audit Logs', icon: Shield },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                tab === id
                  ? 'bg-violet-600 text-white'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {adminBanner && (
          <div
            className={`mx-5 mt-3 rounded-lg border px-3 py-2 text-xs flex items-center justify-between ${
              adminBanner.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-red-500/30 bg-red-500/10 text-red-200'
            }`}
          >
            <span>{adminBanner.text}</span>
            <button
              type="button"
              onClick={() => setAdminBanner(null)}
              className="font-bold cursor-pointer"
            >
              ×
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
          {tab === 'overview' && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <KpiCard label="Total Registered" value={totalCount} accent="text-white" />
                <KpiCard label="Active Accounts" value={activeTotal} accent="text-emerald-400" />
                <KpiCard label="New (Last 7d loaded)" value={newLast7Days} accent="text-cyan-400" />
                <KpiCard label="Blocked Accounts" value={blockedCount} accent="text-rose-400" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-xl border border-white/[0.08] bg-[#13131C] p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-semibold text-white uppercase tracking-wide">
                      Registrations
                    </h3>
                    <div className="flex items-center gap-1">
                      {(['daily', 'weekly', 'monthly'] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setChartRange(r)}
                          className={`rounded-md px-2 py-0.5 text-[11px] font-medium capitalize cursor-pointer ${
                            chartRange === r
                              ? 'bg-violet-600 text-white'
                              : 'bg-white/[0.05] text-zinc-400 hover:text-white'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="h-56 w-full">
                    {registrationChartData.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-zinc-500">
                        {loadingUsers ? 'Loading chart data…' : 'No registrations loaded yet.'}
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={registrationChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                          <XAxis dataKey="period" stroke="#71717A" fontSize={11} />
                          <YAxis allowDecimals={false} stroke="#71717A" fontSize={11} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#12121A',
                              border: '1px solid rgba(255,255,255,0.1)',
                              borderRadius: '8px',
                              fontSize: '12px',
                            }}
                          />
                          <Area
                            type="monotone"
                            dataKey="signups"
                            stroke="#8B5CF6"
                            fill="rgba(139,92,246,0.22)"
                            strokeWidth={2}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-[#13131C] p-4">
                  <h3 className="text-xs font-semibold text-white uppercase tracking-wide mb-3">
                    Feature Usage (Loaded Users)
                  </h3>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={featureUsageData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                        <XAxis dataKey="feature" stroke="#71717A" fontSize={11} />
                        <YAxis allowDecimals={false} stroke="#71717A" fontSize={11} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#12121A',
                            border: '1px solid rgba(255,255,255,0.1)',
                            borderRadius: '8px',
                            fontSize: '12px',
                          }}
                        />
                        <Bar dataKey="count" fill="#22D3EE" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#13131C] p-4 text-xs text-zinc-400 leading-relaxed">
                <span className="font-semibold text-zinc-200">Free-Tier Capacity Note:</span>{' '}
                Charts and search reflect loaded paginated pages ({users.length} of {totalCount}{' '}
                user records) to minimize Firestore Enterprise read units (free daily cap: 50,000
                reads / 40,000 writes / 50,000 updates). Load more users in the Users tab to extend
                totals.
              </div>
            </>
          )}

          {tab === 'users' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search name, Gmail, or UID…"
                      className="w-full rounded-lg border border-white/10 bg-[#13131C] pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                    className="rounded-lg border border-white/10 bg-[#13131C] px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-violet-500"
                  >
                    <option value="all">All Status</option>
                    <option value="active">Active Only</option>
                    <option value="blocked">Blocked Only</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={filteredUsers.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV ({filteredUsers.length})
                </button>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#13131C] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/[0.07] bg-white/[0.02] text-zinc-400">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">User</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      <th className="py-2.5 px-3 font-medium">Signed Up</th>
                      <th className="py-2.5 px-3 font-medium">Last Login</th>
                      <th className="py-2.5 px-3 font-medium">Sessions</th>
                      <th className="py-2.5 px-3 font-medium">Usage (V / C / B / E)</th>
                      <th className="py-2.5 px-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {loadingUsers && users.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-zinc-500">
                          <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                          Loading registered users…
                        </td>
                      </tr>
                    ) : filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-zinc-500">
                          No users match your filter.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => (
                        <tr key={u.uid} className="hover:bg-white/[0.02]">
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2.5">
                              {u.photoURL ? (
                                <img
                                  src={u.photoURL}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="h-7 w-7 rounded-full object-cover border border-white/10 shrink-0"
                                />
                              ) : (
                                <div className="h-7 w-7 rounded-full bg-violet-600/30 border border-violet-500/30 flex items-center justify-center text-[11px] font-bold text-violet-200 shrink-0">
                                  {(u.displayName || u.email || 'U').charAt(0).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="font-medium text-white truncate max-w-[180px]">
                                  {u.displayName || 'Creator'}{' '}
                                  {u.role === 'owner' && (
                                    <span className="ml-1 text-[10px] font-semibold text-amber-300">
                                      OWNER
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-zinc-400 truncate max-w-[200px]">
                                  {u.email}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            {u.status === 'active' ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Active
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-rose-400 font-medium">
                                <Ban className="w-3.5 h-3.5" /> Blocked
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-zinc-300 whitespace-nowrap">
                            {formatTs(u.createdAt)}
                          </td>
                          <td className="py-2.5 px-3 text-zinc-300 whitespace-nowrap">
                            {formatTs(u.lastLoginAt)}
                          </td>
                          <td className="py-2.5 px-3 text-zinc-200">{u.totalSessions}</td>
                          <td className="py-2.5 px-3 text-zinc-300 whitespace-nowrap">
                            {u.usage?.videosUploaded ?? 0} / {u.usage?.captionsGenerated ?? 0} /{' '}
                            {u.usage?.brollImagesGenerated ?? 0} / {u.usage?.exportsCompleted ?? 0}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {u.role === 'owner' ? (
                              <span className="text-[11px] text-zinc-500">Protected</span>
                            ) : (
                              <button
                                type="button"
                                disabled={actionBusyUid === u.uid}
                                onClick={() => handleToggleBlock(u)}
                                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                                  u.status === 'active'
                                    ? 'border border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                                    : 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                                }`}
                              >
                                {actionBusyUid === u.uid ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : u.status === 'active' ? (
                                  'Block'
                                ) : (
                                  'Unblock'
                                )}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {hasMoreUsers && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={fetchMoreUsers}
                    disabled={loadingMore}
                    className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] px-4 py-1.5 text-xs font-medium text-zinc-200 cursor-pointer disabled:opacity-50"
                  >
                    {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Load Next {PAGE_SIZE} Users
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'system' && (
            <div className="space-y-4">
              {loadingMetrics && !metrics ? (
                <div className="py-12 text-center text-xs text-zinc-500">
                  <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                  Loading live server diagnostics…
                </div>
              ) : metricsError ? (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-200">
                  {metricsError}
                </div>
              ) : metrics ? (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <KpiCard
                      label="Server Uptime"
                      value={formatUptime(metrics.uptimeSeconds)}
                      accent="text-emerald-400"
                    />
                    <KpiCard
                      label="Memory (RSS / Heap)"
                      value={`${metrics.memory.rssMb} / ${metrics.memory.heapUsedMb} MB`}
                      accent="text-cyan-400"
                    />
                    <KpiCard
                      label="API Latency (Avg / P95)"
                      value={`${metrics.latency.avgMs}ms / ${metrics.latency.p95Ms}ms`}
                      accent="text-violet-300"
                    />
                    <KpiCard
                      label="CPU Load (1m)"
                      value={`${metrics.cpu.loadAvg1m} (${metrics.cpu.cores}c)`}
                      accent="text-amber-300"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-white/[0.08] bg-[#13131C] p-4 space-y-2 text-xs">
                      <h3 className="font-semibold text-white uppercase tracking-wide mb-2">
                        Background FFmpeg Export Queue
                      </h3>
                      <StatRow label="Active renders (max 2)" value={metrics.counters.exportJobsActive} />
                      <StatRow label="Waiting in queue (max 30)" value={metrics.counters.exportQueueLength} />
                      <StatRow label="Completed exports" value={metrics.counters.exportJobsCompleted} />
                      <StatRow label="Failed exports" value={metrics.counters.exportJobsFailed} />
                      <StatRow label="Rejected (queue full / cap)" value={metrics.counters.exportJobsRejected} />
                    </div>

                    <div className="rounded-xl border border-white/[0.08] bg-[#13131C] p-4 space-y-2 text-xs">
                      <h3 className="font-semibold text-white uppercase tracking-wide mb-2">
                        Traffic, Security &amp; Temp Storage
                      </h3>
                      <StatRow label="API requests served" value={metrics.counters.apiRequests} />
                      <StatRow label="Auth failures blocked" value={metrics.counters.authFailures} />
                      <StatRow label="Rate-limit (429) hits" value={metrics.counters.rateLimitHits} />
                      <StatRow label="Server errors (5xx)" value={metrics.counters.serverErrors} />
                      <StatRow
                        label="Active upload sessions / owners"
                        value={`${metrics.counters.activeUploadRecords} / ${metrics.counters.uniqueActiveOwners}`}
                      />
                      <StatRow
                        label="Temp disk used (uploads/broll/exports)"
                        value={`${metrics.storage.totalTempMb} MB (${metrics.storage.uploadsMb}/${metrics.storage.brollMediaMb}/${metrics.storage.exportsMb})`}
                      />
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          )}

          {tab === 'logs' && (
            <div className="rounded-xl border border-white/[0.08] bg-[#13131C] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.07] bg-white/[0.02] text-zinc-400">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Timestamp</th>
                    <th className="py-2.5 px-3 font-medium">Action</th>
                    <th className="py-2.5 px-3 font-medium">Target</th>
                    <th className="py-2.5 px-3 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {loadingLogs ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-zinc-500">
                        <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                        Loading audit logs…
                      </td>
                    </tr>
                  ) : logs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-zinc-500">
                        No administrative actions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    logs.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 px-3 text-zinc-400 whitespace-nowrap">
                          {formatTs(l.createdAt)}
                        </td>
                        <td className="py-2 px-3 font-medium text-violet-300">{l.action}</td>
                        <td className="py-2 px-3 text-zinc-200">{l.targetEmail || l.targetUid}</td>
                        <td className="py-2 px-3 text-zinc-400">{l.details}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: string | number;
  accent: string;
}) {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#13131C] p-4">
      <div className="text-[11px] font-medium text-zinc-400">{label}</div>
      <div className={`text-xl font-bold mt-1 ${accent}`}>{value}</div>
    </div>
  );
}

function StatRow({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex items-center justify-between py-1 border-b border-white/[0.04] last:border-b-0">
      <span className="text-zinc-400">{label}</span>
      <span className="font-semibold text-zinc-100">{value}</span>
    </div>
  );
}
