import { useMutation, useQueryClient } from '@tanstack/react-query';
import { communityApi } from '../api/community.api';
import { communityKeys } from '../queries/community.keys';
import type { CreatePostInput } from '../types';

export function useCreatePost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePostInput) => communityApi.createPost(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: communityKeys.feeds() });
    },
  });
}

export function useDeletePost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (postId: string) => communityApi.deletePost(postId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: communityKeys.all });
    },
  });
}

export function useToggleLike() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ postId, liked }: { postId: string; liked: boolean }) =>
      liked ? communityApi.unlikePost(postId) : communityApi.likePost(postId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: communityKeys.all });
    },
  });
}

export function useToggleBookmark() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      postId,
      bookmarked,
    }: {
      postId: string;
      bookmarked: boolean;
    }) =>
      bookmarked
        ? communityApi.unbookmarkPost(postId)
        : communityApi.bookmarkPost(postId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: communityKeys.all });
    },
  });
}

export function useCreateComment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ postId, body }: { postId: string; body: string }) =>
      communityApi.createComment(postId, body),
    onSuccess: (_comment, variables) => {
      queryClient.invalidateQueries({
        queryKey: communityKeys.comments(variables.postId, 20),
      });
      queryClient.invalidateQueries({
        queryKey: communityKeys.detail(variables.postId),
      });
      queryClient.invalidateQueries({ queryKey: communityKeys.feeds() });
    },
  });
}

export function useDeleteComment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      commentId,
    }: {
      postId: string;
      commentId: string;
    }) => communityApi.deleteComment(commentId),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: communityKeys.comments(variables.postId, 20),
      });
      queryClient.invalidateQueries({
        queryKey: communityKeys.detail(variables.postId),
      });
      queryClient.invalidateQueries({ queryKey: communityKeys.feeds() });
    },
  });
}
