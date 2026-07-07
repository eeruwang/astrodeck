/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Notification, Account } from '../types';
import { UserPlus, Repeat, Heart, AtSign, Smile, HelpCircle } from 'lucide-react';

interface NotificationCardProps {
  key?: any;
  notification: Notification;
  accounts: Account[];
}

export default function NotificationCard({ notification, accounts }: NotificationCardProps) {
  const formattedTime = () => {
    try {
      const date = new Date(notification.createdAt);
      return date.toLocaleString('ko-KR', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (_) {
      return notification.createdAt;
    }
  };

  // Icon and theme helper based on notification type
  const getNotificationTheme = () => {
    switch (notification.type) {
      case 'follow':
        return {
          icon: <UserPlus className="w-4 h-4 text-cyan-400" />,
          label: '님이 나를 팔로우했습니다',
          bgColor: 'bg-cyan-500/5 border-cyan-500/20 text-cyan-200',
        };
      case 'reblog':
        return {
          icon: <Repeat className="w-4 h-4 text-amber-400" />,
          label: '님이 내 글을 리부스트/리노트했습니다',
          bgColor: 'bg-amber-500/5 border-amber-500/20 text-amber-200',
        };
      case 'favourite':
        return {
          icon: <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />,
          label: '님이 내 글을 좋아합니다',
          bgColor: 'bg-rose-500/5 border-rose-500/20 text-rose-200',
        };
      case 'mention':
        return {
          icon: <AtSign className="w-4 h-4 text-purple-400" />,
          label: '님이 나를 언급했습니다',
          bgColor: 'bg-purple-500/5 border-purple-500/20 text-purple-200',
        };
      case 'reaction':
        return {
          icon: <Smile className="w-4 h-4 text-orange-400" />,
          label: `님이 내 글에 [ ${notification.reaction || '👍'} ] 리액션을 남겼습니다`,
          bgColor: 'bg-orange-500/5 border-orange-500/20 text-orange-200',
        };
      default:
        return {
          icon: <HelpCircle className="w-4 h-4 text-zinc-450" />,
          label: '알림이 도착했습니다',
          bgColor: 'bg-zinc-950/80 border-zinc-800 text-zinc-300',
        };
    }
  };

  const theme = getNotificationTheme();

  return (
    <div
      className={`p-4 rounded-2xl border ${theme.bgColor} backdrop-blur-md shadow-lg shadow-black/10 hover:shadow-xl hover:border-orange-500/30 transition-all flex flex-col gap-2`}
      id={`notification-card-${notification.id}`}
    >
      <div className="flex items-start gap-3">
        {/* Type Badge Icon */}
        <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 shrink-0 mt-0.5 shadow-inner">
          {theme.icon}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <img
                src={notification.account.avatarUrl}
                alt={notification.account.displayName}
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-md object-cover border border-zinc-850"
              />
              <span className="font-bold text-zinc-100 text-xs truncate max-w-[120px] font-display">
                {notification.account.displayName}
              </span>
              <span className="text-[10px] text-zinc-500 font-mono truncate max-w-[120px]">
                @{notification.account.username}
              </span>
            </div>
            <span className="text-[10px] text-zinc-400 font-bold font-mono">
              {formattedTime()}
            </span>
          </div>

          <p className="text-xs text-zinc-200 mt-1.5 font-semibold leading-relaxed">
            {theme.label}
          </p>
        </div>
      </div>

      {/* Referenced Post content preview (for likes, boosts, mentions, etc.) */}
      {notification.post && (
        <div className="ml-11 p-3 bg-zinc-950/70 border border-zinc-800/80 rounded-xl text-xs text-zinc-400 leading-relaxed truncate max-h-16 overflow-hidden mt-1 select-text">
          <div 
            className="post-preview-content"
            dangerouslySetInnerHTML={{ __html: notification.post.content }}
          />
        </div>
      )}
    </div>
  );
}
