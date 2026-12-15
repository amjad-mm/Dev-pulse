export function getQuestionSearch(questionId: string): string {
  return `?question=${encodeURIComponent(questionId)}`;
}

export function getQuestionLocation(questionId: string): {
  pathname: string;
  search: string;
} {
  return {
    pathname: '/learning-hub',
    search: getQuestionSearch(questionId),
  };
}

/**
 * Builds the real, shareable URL for a question from the current page address.
 * The app uses the existing /learning-hub route with a `question` query value.
 */
export function getQuestionShareUrl(questionId: string): string {
  const url = new URL(window.location.href);
  const nextSearch = new URLSearchParams();
  nextSearch.set('question', questionId);
  url.search = nextSearch.toString();
  url.hash = '';
  return url.toString();
}
