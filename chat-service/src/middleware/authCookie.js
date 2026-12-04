function extractAccessToken(cookieHeader) {
    const cookies = (cookieHeader ?? '').split(';');

    const matches = cookies
        .map(cookie => cookie.trim())
        .filter(cookie => cookie.startsWith('accessToken='));

    if (matches.length !== 1)
        return null;

    return matches[0].slice('accessToken='.length);
}

module.exports = extractAccessToken;