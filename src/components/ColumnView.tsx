/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Column, Account, Post, Notification } from '../types';
import { 
  fetchHomeTimeline, 
  fetchLocalTimeline, 
  fetchNotifications, 
  fetchDirectMessages,
  isMastodonFamily,
  isMisskeyFamily,
  mapMastodonPost,
  mapMisskeyPost
} from '../lib/api';
import PostCard from './PostCard';
import NotificationCard from './NotificationCard';
import { RefreshCw, X, MessageSquare, Bell, Compass, HelpCircle, Activity, Mail } from 'lucide-react';

interface ColumnViewProps {
  key?: string;
  column: Column;
  accounts: Account[];
  onRemoveColumn: (id: string) => void;
  onPostDeleted?: (id: string) => void;
  onPostUpdated?: (updatedPost: Post) => void;
  onEditTriggered?: (post: Post) => void;
}

export default function ColumnView({
  column,
  accounts,
  onRemoveColumn,
  onPostDeleted,
  onPostUpdated,
  onEditTriggered,
}: ColumnViewProps) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeAccount = accounts.find(a => a.id === column.accountId);

  const loadData = useCallback(async () => {
    if (accounts.length === 0) return;
    setIsLoading(true);
    setError(null);

    try {
      if (column.type === 'unified_home') {
        // Unified Home Feed: Merge and sort chronologically
        const feedPromises = accounts
          .filter(a => a.active)
          .map(async (acc) => {
            try {
              return await fetchHomeTimeline(acc);
            } catch (err) {
              console.error(`Failed to load timeline for ${acc.displayName}:`, err);
              return [];
            }
          });
        const results = await Promise.all(feedPromises);
        const merged = results.flat().sort((a, b) => 
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        setPosts(merged);
      } 
      else if (column.type === 'unified_notifications') {
        // Unified Notifications: Merge and sort chronologically
        const notifPromises = accounts
          .filter(a => a.active)
          .map(async (acc) => {
            try {
              return await fetchNotifications(acc);
            } catch (err) {
              console.error(`Failed to load notifications for ${acc.displayName}:`, err);
              return [];
            }
          });
        const results = await Promise.all(notifPromises);
        const merged = results.flat().sort((a, b) => 
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        setNotifications(merged);
      } 
      else if (column.type === 'unified_direct') {
        // Unified Direct Messages: Merge and sort chronologically
        const dmPromises = accounts
          .filter(a => a.active)
          .map(async (acc) => {
            try {
              return await fetchDirectMessages(acc);
            } catch (err) {
              console.error(`Failed to load DM for ${acc.displayName}:`, err);
              return [];
            }
          });
        const results = await Promise.all(dmPromises);
        const merged = results.flat().sort((a, b) => 
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        setPosts(merged);
      }
      else if (activeAccount) {
        // Specific Account column
        if (column.type === 'home') {
          const res = await fetchHomeTimeline(activeAccount);
          setPosts(res);
        } else if (column.type === 'local') {
          const res = await fetchLocalTimeline(activeAccount);
          setPosts(res);
        } else if (column.type === 'direct') {
          const res = await fetchDirectMessages(activeAccount);
          setPosts(res);
        } else if (column.type === 'notifications') {
          const res = await fetchNotifications(activeAccount);
          setNotifications(res);
        }
      } else {
        throw new Error('이 컬럼에 연결된 활성 계정을 찾을 수 없습니다.');
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || '데이터를 동기화하는 도중 에러가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  }, [column.type, column.accountId, accounts, activeAccount]);

  // Real-time WebSocket Stream listener
  useEffect(() => {
    if (accounts.length === 0) return;

    const activeAccountsToStream = column.accountId === 'all'
      ? accounts.filter(a => a.active)
      : [activeAccount].filter(Boolean) as Account[];

    const sockets: WebSocket[] = [];

    activeAccountsToStream.forEach((acc) => {
      try {
        const urlObj = new URL(acc.instanceUrl);
        const protocol = urlObj.protocol === 'https:' ? 'wss:' : 'ws:';
        const host = urlObj.host;

        if (isMastodonFamily(acc.type)) {
          // Mastodon WebSocket endpoint
          const wsUrl = `${protocol}//${host}/api/v1/streaming?access_token=${acc.accessToken}`;
          const ws = new WebSocket(wsUrl);

          ws.onopen = () => {
            console.log(`[Streaming] Connected to Mastodon: ${acc.displayName} (${host})`);
            
            let streamsToSubscribe: string[] = [];
            if (column.type === 'home' || column.type === 'unified_home') {
              streamsToSubscribe = ['user'];
            } else if (column.type === 'local') {
              streamsToSubscribe = ['public:local'];
            } else if (column.type === 'direct' || column.type === 'unified_direct') {
              streamsToSubscribe = ['direct'];
            } else if (column.type === 'notifications' || column.type === 'unified_notifications') {
              streamsToSubscribe = ['user'];
            }

            streamsToSubscribe.forEach((streamName) => {
              ws.send(JSON.stringify({
                type: 'subscribe',
                stream: streamName
              }));
            });
          };

          ws.onmessage = (event) => {
            try {
              const msg = JSON.parse(event.data);
              
              if (msg.event === 'update') {
                const rawStatus = JSON.parse(msg.payload);
                const post = mapMastodonPost(rawStatus, acc);

                if (
                  column.type === 'home' || 
                  column.type === 'unified_home' || 
                  column.type === 'local' ||
                  column.type === 'direct' ||
                  column.type === 'unified_direct'
                ) {
                  // Direct Message filter
                  if (column.type === 'direct' || column.type === 'unified_direct') {
                    if (rawStatus.visibility !== 'direct') return;
                  }

                  setPosts((prev) => {
                    if (prev.some((p) => p.originalId === post.originalId)) return prev;
                    return [post, ...prev].slice(0, 50);
                  });
                }
              } else if (msg.event === 'notification') {
                const rawNotification = JSON.parse(msg.payload);
                
                if (column.type === 'notifications' || column.type === 'unified_notifications') {
                  let type: Notification['type'] = 'unknown';
                  if (rawNotification.type === 'mention') type = 'mention';
                  else if (rawNotification.type === 'reblog') type = 'reblog';
                  else if (rawNotification.type === 'favourite') type = 'favourite';
                  else if (rawNotification.type === 'follow') type = 'follow';
                  else if (rawNotification.type === 'poll') type = 'poll';

                  const notif: Notification = {
                    id: `${acc.id}:${rawNotification.id}`,
                    originalId: rawNotification.id,
                    accountId: acc.id,
                    accountType: acc.type,
                    instanceUrl: acc.instanceUrl,
                    type,
                    createdAt: rawNotification.created_at,
                    account: {
                      username: rawNotification.account.username,
                      displayName: rawNotification.account.display_name || rawNotification.account.username,
                      avatarUrl: rawNotification.account.avatar,
                      acct: rawNotification.account.acct.includes('@') ? rawNotification.account.acct : `${rawNotification.account.acct}@${host}`,
                    },
                    post: rawNotification.status ? mapMastodonPost(rawNotification.status, acc) : undefined,
                  };

                  setNotifications((prev) => {
                    if (prev.some((n) => n.originalId === notif.originalId)) return prev;
                    return [notif, ...prev].slice(0, 50);
                  });
                }
              }
            } catch (err) {
              console.error('[Streaming] Error parsing Mastodon WS message:', err);
            }
          };

          ws.onerror = (err) => console.error('[Streaming] Mastodon WS error:', err);
          ws.onclose = () => console.log(`[Streaming] Closed Mastodon: ${acc.displayName}`);

          sockets.push(ws);
        } else if (isMisskeyFamily(acc.type)) {
          // Misskey WebSocket endpoint
          const wsUrl = `${protocol}//${host}/streaming?i=${acc.accessToken}`;
          const ws = new WebSocket(wsUrl);

          ws.onopen = () => {
            console.log(`[Streaming] Connected to Misskey: ${acc.displayName} (${host})`);

            if (column.type === 'home' || column.type === 'unified_home') {
              ws.send(JSON.stringify({
                type: 'connect',
                body: {
                  channel: 'homeTimeline',
                  id: 'home-stream'
                }
              }));
            } else if (column.type === 'local') {
              ws.send(JSON.stringify({
                type: 'connect',
                body: {
                  channel: 'localTimeline',
                  id: 'local-stream'
                }
              }));
            } else if (
              column.type === 'notifications' || 
              column.type === 'unified_notifications' ||
              column.type === 'direct' ||
              column.type === 'unified_direct'
            ) {
              ws.send(JSON.stringify({
                type: 'connect',
                body: {
                  channel: 'main',
                  id: 'main-stream'
                }
              }));
            }
          };

          ws.onmessage = (event) => {
            try {
              const msg = JSON.parse(event.data);
              
              if (msg.type === 'channel' && msg.body) {
                const body = msg.body;
                
                if (body.type === 'note') {
                  const rawNote = body.body;
                  const post = mapMisskeyPost(rawNote, acc);

                  if (
                    column.type === 'home' || 
                    column.type === 'unified_home' || 
                    column.type === 'local'
                  ) {
                    setPosts((prev) => {
                      if (prev.some((p) => p.originalId === post.originalId)) return prev;
                      return [post, ...prev].slice(0, 50);
                    });
                  }
                } 
                else if (body.type === 'notification') {
                  const rawNotif = body.body;

                  if (column.type === 'notifications' || column.type === 'unified_notifications') {
                    let type: Notification['type'] = 'unknown';
                    if (rawNotif.type === 'reply' || rawNotif.type === 'mention') type = 'mention';
                    else if (rawNotif.type === 'renote') type = 'reblog';
                    else if (rawNotif.type === 'follow') type = 'follow';
                    else if (rawNotif.type === 'reaction') type = 'reaction';

                    const user = rawNotif.user || {};
                    const notif: Notification = {
                      id: `${acc.id}:${rawNotif.id}`,
                      originalId: rawNotif.id,
                      accountId: acc.id,
                      accountType: acc.type,
                      instanceUrl: acc.instanceUrl,
                      type,
                      createdAt: rawNotif.createdAt,
                      account: {
                        username: user.username || 'unknown',
                        displayName: user.name || user.username || 'unknown',
                        avatarUrl: user.avatarUrl || 'https://abs.twimg.com/sticky/default_profile_images/default_profile_normal.png',
                        acct: user.host ? `${user.username}@${user.host}` : `${user.username}@${host}`,
                      },
                      post: rawNotif.note ? mapMisskeyPost(rawNotif.note, acc) : undefined,
                      reaction: rawNotif.reaction ? rawNotif.reaction.replace(/:/g, '').split('@')[0] : undefined,
                    };

                    setNotifications((prev) => {
                      if (prev.some((n) => n.originalId === notif.originalId)) return prev;
                      return [notif, ...prev].slice(0, 50);
                    });
                  }
                }
                else if (body.type === 'mention' || body.type === 'messagingMessage') {
                  const rawNote = body.body;
                  const post = mapMisskeyPost(rawNote, acc);

                  if (column.type === 'direct' || column.type === 'unified_direct') {
                    if (rawNote.visibility === 'specified' || rawNote.visibility === 'direct') {
                      setPosts((prev) => {
                        if (prev.some((p) => p.originalId === post.originalId)) return prev;
                        return [post, ...prev].slice(0, 50);
                      });
                    }
                  }
                }
              }
            } catch (err) {
              console.error('[Streaming] Error parsing Misskey WS message:', err);
            }
          };

          ws.onerror = (err) => console.error('[Streaming] Misskey WS error:', err);
          ws.onclose = () => console.log(`[Streaming] Closed Misskey: ${acc.displayName}`);

          sockets.push(ws);
        }
      } catch (err) {
        console.error('[Streaming] Failed to establish WS for account:', acc.displayName, err);
      }
    });

    return () => {
      sockets.forEach((s) => s.close());
    };
  }, [column.type, column.accountId, accounts, activeAccount]);

  useEffect(() => {
    loadData();
    // Refresh every 45 seconds for background sync / fallback
    const interval = setInterval(loadData, 45000);
    return () => clearInterval(interval);
  }, [loadData]);

  const handlePostDeleted = (deletedId: string) => {
    setPosts(prev => prev.filter(p => p.id !== deletedId));
    if (onPostDeleted) onPostDeleted(deletedId);
  };

  const handlePostUpdated = (updatedPost: Post) => {
    setPosts(prev => prev.map(p => p.id === updatedPost.id ? updatedPost : p));
    if (onPostUpdated) onPostUpdated(updatedPost);
  };

  // Icon selector based on column type
  const getColumnIcon = () => {
    switch (column.type) {
      case 'unified_home':
      case 'home':
        return <MessageSquare className="w-4 h-4 text-emerald-500 shrink-0" />;
      case 'unified_notifications':
      case 'notifications':
        return <Bell className="w-4 h-4 text-amber-500 shrink-0" />;
      case 'local':
        return <Compass className="w-4 h-4 text-blue-500 shrink-0" />;
      case 'unified_direct':
      case 'direct':
        return <Mail className="w-4 h-4 text-pink-500 shrink-0" />;
      default:
        return <Activity className="w-4 h-4 text-indigo-500 shrink-0" />;
    }
  };

  const isNotificationColumn = column.type === 'notifications' || column.type === 'unified_notifications';

  return (
    <div
      className={`h-full flex flex-col bg-white/90 backdrop-blur-md rounded-2xl border border-slate-200/80 overflow-hidden shrink-0 transition-all ${
        column.width === 'wide' ? 'w-100' : column.width === 'narrow' ? 'w-80' : 'w-90'
      }`}
      id={`column-${column.id}`}
    >
      {/* Column Header */}
      <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200/80 flex items-center justify-between gap-2 shadow-xs shadow-slate-100/50">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 bg-white rounded-lg border border-slate-200">
            {getColumnIcon()}
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-slate-800 text-xs truncate uppercase tracking-wider font-display">
              {column.title}
            </h3>
            {activeAccount && (
              <p className="text-[10px] text-slate-500 truncate font-mono">
                @{activeAccount.username} ({new URL(activeAccount.instanceUrl).hostname})
              </p>
            )}
            {column.accountId === 'all' && (
              <p className="text-[10px] text-slate-500 truncate font-mono">
                모든 활성 계정 피드
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={loadData}
            disabled={isLoading}
            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-all cursor-pointer"
            id={`column-refresh-btn-${column.id}`}
            title="새로고침"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-orange-500' : ''}`} />
          </button>
          
          <button
            onClick={() => onRemoveColumn(column.id)}
            className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
            id={`column-close-btn-${column.id}`}
            title="컬럼 닫기"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4" id={`column-scroll-content-${column.id}`}>
        {error && (
          <div className="p-3 bg-red-50 border border-red-100 rounded-xl text-xs text-red-700 space-y-2 font-mono">
            <p className="font-bold">동기화 오류</p>
            <p className="leading-relaxed text-[11px]">{error}</p>
            <button
              onClick={loadData}
              className="text-[10px] bg-white border border-red-200 px-2.5 py-1 rounded-md text-red-700 font-bold cursor-pointer hover:bg-red-50"
            >
              재시도
            </button>
          </div>
        )}

        {isNotificationColumn ? (
          /* Notifications feed */
          notifications.length === 0 ? (
            !isLoading && !error && (
              <div className="text-center py-16 text-slate-400 space-y-1.5">
                <Bell className="w-8 h-8 mx-auto text-slate-300" />
                <p className="text-xs font-bold text-slate-500 font-display">알림이 없습니다.</p>
                <p className="text-[10px] text-slate-400">새로운 반응이 올 때까지 기다려 주세요.</p>
              </div>
            )
          ) : (
            notifications.map(notif => (
              <NotificationCard
                key={notif.id}
                notification={notif}
                accounts={accounts}
              />
            ))
          )
        ) : (
          /* Posts feed */
          posts.length === 0 ? (
            !isLoading && !error && (
              <div className="text-center py-16 text-slate-400 space-y-1.5">
                <MessageSquare className="w-8 h-8 mx-auto text-slate-300" />
                <p className="text-xs font-bold text-slate-500 font-display">포스트가 존재하지 않습니다.</p>
                <p className="text-[10px] text-slate-400">홈 피드를 구독하거나 새 글을 올려 보세요.</p>
              </div>
            )
          ) : (
            posts.map(post => (
              <PostCard
                key={post.id}
                post={post}
                accounts={accounts}
                onPostDeleted={handlePostDeleted}
                onPostUpdated={handlePostUpdated}
                onEditTriggered={onEditTriggered}
              />
            ))
          )
        )}

        {isLoading && (
          <div className="flex items-center justify-center py-8">
            <div className="w-6 h-6 border-2 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
          </div>
        )}
      </div>
    </div>
  );
}
