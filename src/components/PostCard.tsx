/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Account, Post } from '../types';
import { toggleFavourite, toggleBoost, addReaction, deletePost } from '../lib/api';
import { Heart, Repeat, Trash2, Edit3, Smile, Globe, ExternalLink, MessageCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface PostCardProps {
  key?: any;
  post: Post;
  accounts: Account[];
  onPostDeleted?: (id: string) => void;
  onPostUpdated?: (updatedPost: Post) => void;
  onEditTriggered?: (post: Post) => void;
}

const COMMON_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🎉', '🚀', '👀'];

export default function PostCard({
  post,
  accounts,
  onPostDeleted,
  onPostUpdated,
  onEditTriggered,
}: PostCardProps) {
  const [isLiking, setIsLiking] = useState(false);
  const [isBoosting, setIsBoosting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showReactionPicker, setShowReactionPicker] = useState(false);

  // Find the account that fetched/owns this feed item
  const ownerAccount = accounts.find(acc => acc.id === post.accountId);

  // Check if this post is authored by any of our logged-in accounts
  const isMyPost = accounts.some(
    acc => acc.username.toLowerCase() === post.author.username.toLowerCase() && 
    new URL(acc.instanceUrl).hostname.toLowerCase() === new URL(post.instanceUrl).hostname.toLowerCase()
  );

  const handleLike = async () => {
    if (!ownerAccount || isLiking) return;
    setIsLiking(true);
    try {
      const res = await toggleFavourite(ownerAccount, post);
      if (onPostUpdated) {
        onPostUpdated({
          ...post,
          favourited: res.favourited,
          favouritesCount: res.favouritesCount,
        });
      }
    } catch (err) {
      console.error('Like action failed:', err);
    } finally {
      setIsLiking(false);
    }
  };

  const handleBoost = async () => {
    if (!ownerAccount || isBoosting) return;
    setIsBoosting(true);
    try {
      const res = await toggleBoost(ownerAccount, post);
      if (onPostUpdated) {
        onPostUpdated({
          ...post,
          reblogged: res.reblogged,
          reblogsCount: res.reblogsCount,
        });
      }
    } catch (err) {
      console.error('Boost action failed:', err);
    } finally {
      setIsBoosting(false);
    }
  };

  const handleReact = async (emoji: string) => {
    if (!ownerAccount) return;
    setShowReactionPicker(false);
    try {
      const res = await addReaction(ownerAccount, post, emoji);
      if (onPostUpdated) {
        onPostUpdated({
          ...post,
          reactions: res.reactions,
          myReaction: res.myReaction,
        });
      }
    } catch (err) {
      console.error('Reaction failed:', err);
    }
  };

  const handleDelete = async () => {
    if (!ownerAccount || isDeleting) return;
    if (!confirm('정말로 이 글을 삭제하시겠습니까?')) return;
    
    setIsDeleting(true);
    try {
      const success = await deletePost(ownerAccount, post.originalId);
      if (success && onPostDeleted) {
        onPostDeleted(post.id);
      }
    } catch (err) {
      console.error('Delete failed:', err);
      alert('삭제에 실패했습니다. 다시 시도해 주세요.');
    } finally {
      setIsDeleting(false);
    }
  };

  const formattedTime = () => {
    try {
      const date = new Date(post.createdAt);
      return date.toLocaleString('ko-KR', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (_) {
      return post.createdAt;
    }
  };

  return (
    <div
      className="bg-zinc-900/35 backdrop-blur-md rounded-2xl border border-zinc-800/85 p-4 shadow-lg shadow-black/25 hover:border-orange-500/35 hover:shadow-xl hover:shadow-orange-500/5 transition-all duration-300 relative group"
      id={`post-card-${post.id}`}
    >
      {/* Reblog Header indicator */}
      {post.rebloggedBy && (
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-400 mb-3 font-mono">
          <Repeat className="w-3.5 h-3.5 text-orange-400 animate-pulse" />
          <span>{post.rebloggedBy.displayName}님이 리부스트했습니다</span>
        </div>
      )}

      {/* Author and Post Info */}
      <div className="flex items-start gap-3">
        <img
          src={post.author.avatarUrl}
          alt={post.author.displayName}
          referrerPolicy="no-referrer"
          className="w-10 h-10 rounded-xl object-cover border border-zinc-800 shrink-0 shadow-inner"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-extrabold text-zinc-100 text-sm truncate max-w-[150px] font-display">
                  {post.author.displayName}
                </span>
                <span className="text-xs text-zinc-500 truncate max-w-[130px] font-mono">
                  @{post.author.username}
                </span>
                <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-md font-mono ${
                  post.accountType === 'mastodon' 
                    ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' 
                    : 'bg-purple-500/10 text-purple-400 border border-purple-500/20'
                }`}>
                  {post.accountType}
                </span>
              </div>
              <p className="text-[10px] text-zinc-500 font-mono mt-0.5 truncate">
                {new URL(post.instanceUrl).hostname}
              </p>
            </div>
            
            <div className="text-right shrink-0">
              <span className="text-[10px] text-zinc-400 font-bold font-mono">
                {formattedTime()}
              </span>
            </div>
          </div>

          {/* HTML content rendered safely */}
          <div 
            className="post-content mt-3 text-sm text-zinc-200 leading-relaxed break-words space-y-2 select-text"
            dangerouslySetInnerHTML={{ __html: post.content }}
          />

          {/* Misskey-style Reactions Row */}
          {Object.keys(post.reactions).length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-4" id={`reactions-row-${post.id}`}>
              {Object.entries(post.reactions).map(([emoji, count]) => {
                const hasReacted = post.myReaction === emoji;
                return (
                  <button
                    key={emoji}
                    onClick={() => handleReact(emoji)}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer font-mono ${
                      hasReacted
                        ? 'bg-orange-500/15 text-orange-400 border-orange-500/40 ring-2 ring-orange-500/10 scale-102'
                        : 'bg-zinc-950/80 hover:bg-zinc-900 text-zinc-400 border-zinc-850 hover:border-zinc-800'
                    }`}
                  >
                    <span>{emoji}</span>
                    <span className="text-[10px] font-bold">{count}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Action Footer */}
          <div className="flex items-center justify-between mt-4 pt-3 border-t border-zinc-850/80 text-zinc-500">
            {/* Misskey Reaction smile button */}
            <div className="relative">
              <button
                onClick={() => setShowReactionPicker(!showReactionPicker)}
                className={`p-1.5 hover:text-orange-400 hover:bg-orange-500/10 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 font-mono ${
                  post.myReaction ? 'text-orange-400 bg-orange-500/15' : ''
                }`}
                title="리액션 추가"
                id={`reaction-picker-trigger-${post.id}`}
              >
                <Smile className="w-4 h-4 text-orange-500" />
                <span className="text-[10px] font-bold hidden sm:inline">리액션</span>
              </button>

              {/* Reaction Picker Popover */}
              <AnimatePresence>
                {showReactionPicker && (
                  <>
                    {/* Backdrop to close */}
                    <div 
                      className="fixed inset-0 z-40" 
                      onClick={() => setShowReactionPicker(false)}
                    />
                    <motion.div
                      initial={{ opacity: 0, scale: 0.9, y: 5 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.9, y: 5 }}
                      className="absolute left-0 bottom-full mb-2.5 z-50 bg-zinc-900/95 backdrop-blur-md border border-zinc-800 rounded-xl p-2 shadow-xl flex items-center gap-1.5"
                      id={`reaction-popover-${post.id}`}
                    >
                      {COMMON_REACTIONS.map(emoji => (
                        <button
                          key={emoji}
                          onClick={() => handleReact(emoji)}
                          className="w-7 h-7 flex items-center justify-center hover:bg-zinc-800 rounded-lg text-base transition-all cursor-pointer hover:scale-115 active:scale-95"
                        >
                          {emoji}
                        </button>
                      ))}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            {/* Boost/Renote */}
            <button
              onClick={handleBoost}
              disabled={isBoosting}
              className={`p-1.5 hover:text-amber-400 hover:bg-amber-500/10 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 font-mono ${
                post.reblogged ? 'text-amber-400 bg-amber-500/15 font-extrabold border border-amber-500/20' : ''
              }`}
              title="리부스트 / 리노트"
              id={`boost-btn-${post.id}`}
            >
              <Repeat className={`w-4 h-4 text-amber-500 ${isBoosting ? 'animate-spin' : ''}`} />
              <span className="text-[10px] font-bold">{post.reblogsCount}</span>
            </button>

            {/* Like / Favorite */}
            <button
              onClick={handleLike}
              disabled={isLiking}
              className={`p-1.5 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 font-mono ${
                post.favourited ? 'text-rose-400 bg-rose-500/15 font-extrabold border border-rose-500/20' : ''
              }`}
              title="좋아요"
              id={`like-btn-${post.id}`}
            >
              <Heart className={`w-4 h-4 ${post.favourited ? 'fill-rose-500 text-rose-500' : 'text-rose-500'}`} />
              <span className="text-[10px] font-bold">{post.favouritesCount}</span>
            </button>

            {/* Edit trigger for my post */}
            {isMyPost && onEditTriggered && (
              <button
                onClick={() => onEditTriggered(post)}
                className="p-1.5 hover:text-cyan-400 hover:bg-cyan-500/10 rounded-lg transition-colors cursor-pointer flex items-center gap-1 font-mono"
                title="수정하기 (재작성)"
                id={`edit-post-btn-${post.id}`}
              >
                <Edit3 className="w-4 h-4 text-cyan-500" />
                <span className="text-[10px] font-bold hidden sm:inline">수정</span>
              </button>
            )}

            {/* Delete for my post */}
            {isMyPost && (
              <button
                onClick={handleDelete}
                disabled={isDeleting}
                className="p-1.5 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer flex items-center gap-1 font-mono"
                title="삭제하기"
                id={`delete-post-btn-${post.id}`}
              >
                <Trash2 className="w-4 h-4 text-red-500" />
                <span className="text-[10px] font-bold hidden sm:inline">삭제</span>
              </button>
            )}

            {/* Original URL link */}
            <a
              href={post.uri}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 hover:text-zinc-200 hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
              title="원본 글 보기"
            >
              <ExternalLink className="w-4 h-4 text-zinc-500 hover:text-zinc-300" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
