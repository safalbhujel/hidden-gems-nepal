const localOrigin = 'https://hiddengems.invalid'

export function authDestination(value: unknown, fallback = '/') {
  if (typeof value !== 'string' || !value.startsWith('/') || value.length > 2048 || !URL.canParse(value, localOrigin)) {
    return new URL(fallback, localOrigin)
  }

  const target = new URL(value, localOrigin)
  if (target.origin !== localOrigin || target.pathname.startsWith('//') || /^\/(?:login|signup|choose-username)\/?$/.test(target.pathname)) {
    return new URL(fallback, localOrigin)
  }
  return target
}

export function localPath(target: URL) {
  return target.pathname + target.search + target.hash
}
