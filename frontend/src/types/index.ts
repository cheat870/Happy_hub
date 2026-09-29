export interface SafeUser {
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
  bio: string;
  role: 'USER' | 'ADMIN';
  isVip?: boolean;
  vipExpiresAt?: string | null;
  banned?: boolean;
  createdAt: string;
  email?: string;
}

export interface VideoUser {
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
  role?: 'USER' | 'ADMIN';
  isVip?: boolean;
}

export type Visibility = 'PUBLIC' | 'PRIVATE' | 'UNLISTED';
export type VideoStatus = 'PROCESSING' | 'READY' | 'FAILED';

export interface Video {
  id: string;
  userId: string;
  title: string;
  description: string;
  videoUrl: string;
  thumbnailUrl: string | null;
  storageKey: string;
  duration: number | null;
  fileSize: number | null;
  views: number;
  likesCount: number;
  commentsCount: number;
  tags: string[];
  visibility: Visibility;
  status: VideoStatus;
  isVipOnly?: boolean;
  isLocked?: boolean;
  previewLimitSeconds?: number | null;
  createdAt: string;
  updatedAt: string;
  user?: VideoUser & { bio?: string; followersCount?: number; isFollowing?: boolean };
  likedByMe?: boolean;
}

export interface ProfileUser extends SafeUser {
  followersCount: number;
  followingCount: number;
  videoCount: number;
  isFollowing?: boolean;
  isOwner?: boolean;
}

export interface CommentItem {
  id: string;
  content: string;
  createdAt: string;
  likesCount: number;
  likedByMe: boolean;
  user: VideoUser;
  replies: {
    id: string;
    content: string;
    createdAt: string;
    likesCount: number;
    likedByMe: boolean;
    user: VideoUser;
  }[];
}

export interface NotificationItem {
  id: string;
  type: 'FOLLOW' | 'VIDEO_LIKE' | 'COMMENT' | 'COMMENT_REPLY' | 'NEW_VIDEO' | 'ADMIN_BROADCAST';
  read: boolean;
  createdAt: string;
  actor: VideoUser;
  video?: { id: string; title: string; thumbnailUrl: string | null } | null;
  commentId?: string | null;
  message?: string | null;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
}

export interface SearchUserResult {
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
  bio: string;
  followersCount: number;
  videoCount: number;
}

export interface AdminUser extends SafeUser {
  banned: boolean;
  videoCount: number;
  followersCount: number;
  lastActiveAt?: string | null;
  isOnline?: boolean;
  watchTimeSeconds?: number;
  watchedVideosCount?: number;
  recentVideosWatched?: {
    id: string;
    title: string;
    thumbnailUrl: string | null;
    watchedAt: string;
  }[];
}

export interface ReportItem {
  id: string;
  reason: string;
  details: string;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  createdAt: string;
  reporter: VideoUser;
  video: {
    id: string;
    title: string;
    thumbnailUrl: string | null;
    user: VideoUser;
  };
}

export interface PornhubVideo {
  id: string;
  title: string;
  duration: string;
  views: number;
  rating: number;
  ratingsCount: number;
  thumbnailUrl: string;
  url: string;
  embedUrl: string;
  publishDate?: string;
  tags: string[];
  categories: string[];
  platform: 'pornhub';
}

export interface XnxxVideo {
  id: string;
  numericId?: string;
  title: string;
  duration?: string;
  views?: string;
  thumbnailUrl: string;
  previewVideoUrl?: string;
  hlsUrl?: string;
  videoUrlHigh?: string;
  videoUrlLow?: string;
  url: string;
  embedUrl: string;
  platform: 'xnxx';
}

export type VipPlanKey =
  | 'PLAN_15D'
  | 'PLAN_1USD'
  | 'PLAN_1_5USD'
  | 'PLAN_2USD'
  | 'PLAN_3USD'
  | 'PLAN_5USD'
  | 'PLAN_2M'
  | 'PLAN_6M'
  | 'MONTHLY'
  | 'YEARLY'
  | 'LIFETIME';

export interface VipOrder {
  id: string;
  userId: string;
  plan: string;
  amount: number;
  status: 'PENDING' | 'COMPLETED' | 'CANCELLED';
  qrPayload?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VipStatusResponse {
  isVip: boolean;
  isAdmin: boolean;
  vipExpiresAt: string | null;
  isLifetime: boolean;
  orders: VipOrder[];
  plans: Record<string, { name: string; amount: number; durationDays: number | null }>;
  merchantName: string;
  bakongAccount: string;
  accountNumber?: string;
  bankName?: string;
}

export interface VipOrderResponse {
  order: VipOrder;
  qrPayload: string;
  merchantName: string;
  bakongAccount: string;
  accountNumber?: string;
  bankName?: string;
  amount: number;
  currency: string;
  planName: string;
}

export interface AdminVipOrder {
  id: string;
  plan: string;
  amount: number;
  status: string;
  receiptUrl?: string | null;
  transactionId?: string | null;
  createdAt: string;
  user: {
    id: string;
    username: string;
    name: string;
    email: string;
    avatarUrl: string | null;
    role: string;
  };
}

export interface RevenueStats {
  totalRevenue: number;
  todayRevenue: number;
  monthRevenue: number;
  totalCompletedOrders: number;
  pendingOrdersCount: number;
  planBreakdown: Record<string, { count: number; total: number; name: string }>;
  recentOrders: AdminVipOrder[];
}

