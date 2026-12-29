function shareUrl(route) {
  return '/api/share/' + route;
}

function requestShare(route, options) {
  return fetch(shareUrl(route), options);
}

export { requestShare, shareUrl };
