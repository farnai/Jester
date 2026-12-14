type SearchableConversation = {
  other_display_name?: string | null;
  last_message?: { body?: string | null } | null;
};

export function conversationMatches(item: SearchableConversation, query: string): boolean {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/u).filter(Boolean);
  const haystack = `${item.other_display_name ?? ''} ${item.last_message?.body ?? ''}`.toLocaleLowerCase();
  return terms.every((term) => haystack.includes(term));
}
