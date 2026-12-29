function pruneAccessTokens(share, now = Date.now()) {
  if (!Array.isArray(share.accessTokens)) share.accessTokens = [];
  share.accessTokens = share.accessTokens.filter((entry) => new Date(entry.expiresAt).getTime() > now);
}

module.exports = { pruneAccessTokens };
