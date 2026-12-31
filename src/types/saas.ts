import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'owner' | 'user';
export type UserAccountStatus = 'active' | 'blocked';

export interface UserUsageStats {
  videosUploaded: number;
  captionsGenerated: number;
  translations: number;
  brollAnalyzed: number;
  brollImagesGenerated: number;
  exportsCompleted: number;
}

export type UsageMetricKey = keyof UserUsageStats;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  status: UserAccountStatus;
  createdAt: Timestamp | null;
  lastLoginAt: Timestamp | null;
  updatedAt: Timestamp | null;
  totalSessions: number;
  signupDateKey: string;
  usage: UserUsageStats;
}

export interface AdminActionLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: 'block_user' | 'unblock_user' | 'export_csv';
  targetUid: string;
  targetEmail: string;
  details: string;
  createdAt: Timestamp | null;
}

export interface ServerMetrics {
  timestamp: string;
  uptimeSeconds: number;
  nodeVersion: string;
  cpu: {
    cores: number;
    loadAvg1m: number;
    loadAvg5m: number;
    userMicros: number;
    systemMicros: number;
  };
  memory: {
    rssMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
    externalMb: number;
    systemTotalMb: number;
    systemFreeMb: number;
  };
  latency: {
    sampleCount: number;
    avgMs: number;
    p95Ms: number;
  };
  counters: {
    totalRequests: number;
    apiRequests: number;
    authFailures: number;
    rateLimitHits: number;
    serverErrors: number;
    uploadsCount: number;
    captionsGenerated: number;
    translationsCompleted: number;
    brollAnalyzed: number;
    brollImagesGenerated: number;
    exportJobsQueued: number;
    exportJobsActive: number;
    exportJobsCompleted: number;
    exportJobsFailed: number;
    exportJobsRejected: number;
    activeUploadRecords: number;
    uniqueActiveOwners: number;
    exportQueueLength: number;
    activeRateLimitBuckets: number;
  };
  storage: {
    uploadsFiles: number;
    uploadsMb: number;
    brollMediaFiles: number;
    brollMediaMb: number;
    exportsFiles: number;
    exportsMb: number;
    totalTempMb: number;
  };
}
