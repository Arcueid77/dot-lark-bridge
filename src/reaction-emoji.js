// Feishu's message-reaction API uses case-sensitive platform identifiers.
// Keep Typing out of final replies; it has a separate transient lifecycle.
export const FINAL_REACTION_TYPES = Object.freeze({
  thumbsup:'THUMBSUP', check:'DONE', laugh:'LOL', heart:'HEART', eyes:'GLANCE'
});
export const REACTION_EMOJIS = Object.freeze(Object.keys(FINAL_REACTION_TYPES));
