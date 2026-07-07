/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type AccountType = 'mastodon' | 'misskey' | 'firefish' | 'pixelfed' | 'pleroma';

export interface Account {
  id: string; // unique local ID: e.g., 'type:instanceUrl:username'
  type: AccountType;
  instanceUrl: string; // e.g., 'https://mastodon.social'
  accessToken: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  acct: string; // e.g. username@instance.com
  active: boolean; // default selection for simultaneous posting
}

export interface Post {
  id: string; // local unique ID
  originalId: string; // ID on the instance
  accountId: string; // ID of the account that fetched it
  accountType: AccountType;
  instanceUrl: string;
  createdAt: string;
  content: string; // HTML content from API
  uri: string; // original status URL
  
  // Author Info
  author: {
    username: string;
    displayName: string;
    avatarUrl: string;
    acct: string;
  };

  // Stats
  repliesCount: number;
  reblogsCount: number; // Boosts / Renotes
  favouritesCount: number; // Likes
  
  // Actions by Me
  favourited: boolean;
  reblogged: boolean;

  // Misskey Reactions
  reactions: Record<string, number>; // emoji -> count
  myReaction?: string; // reaction emoji if any
  
  // Optional Parent (for replies or boosted notes)
  rebloggedBy?: {
    username: string;
    displayName: string;
  };
}

export interface Notification {
  id: string; // local unique ID
  originalId: string;
  accountId: string;
  accountType: AccountType;
  instanceUrl: string;
  type: 'mention' | 'reblog' | 'favourite' | 'follow' | 'reaction' | 'poll' | 'unknown';
  createdAt: string;
  
  account: {
    username: string;
    displayName: string;
    avatarUrl: string;
    acct: string;
  };
  
  post?: Post;
  reaction?: string; // misskey reaction emoji
}

export type ColumnType = 
  | 'home' 
  | 'notifications' 
  | 'local' 
  | 'direct'
  | 'unified_notifications' 
  | 'unified_home'
  | 'unified_direct';

export interface Column {
  id: string;
  title: string;
  type: ColumnType;
  accountId: string; // 'all' for unified, otherwise specific account ID
  width: 'normal' | 'wide' | 'narrow';
}

export interface PostingMode {
  type: 'unified' | 'individual';
}
