import { randomBytes, timingSafeEqual } from 'crypto';

const isProd = () => process.env.NODE_ENV === 'production';
export const sessionCookieName = () => isProd() ? '__Host-session' : 'session';
export const csrfCookieName = () => isProd() ? '__Host-csrf' : 'csrf';

export function parseCookies(header?: string): Record<string,string> {
  const out: Record<string,string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0,i).trim()] = decodeURIComponent(part.slice(i+1).trim());
  }
  return out;
}
function cookie(name:string, value:string, maxAge:number, httpOnly:boolean) {
  const attrs = [`${name}=${encodeURIComponent(value)}`, 'Path=/', `Max-Age=${maxAge}`, 'SameSite=Lax'];
  if (httpOnly) attrs.push('HttpOnly');
  if (isProd()) attrs.push('Secure');
  return attrs.join('; ');
}
export function setSessionCookies(reply:any, token:string, maxAgeSeconds:number) {
  const csrf = randomBytes(32).toString('base64url');
  reply.header('Set-Cookie', [
    cookie(sessionCookieName(), token, maxAgeSeconds, true),
    cookie(csrfCookieName(), csrf, maxAgeSeconds, false),
  ]);
}
export function clearSessionCookies(reply:any) {
  reply.header('Set-Cookie', [
    cookie(sessionCookieName(), '', 0, true),
    cookie(csrfCookieName(), '', 0, false),
  ]);
}
export function getSessionToken(request:any): string | undefined {
  const cookies = parseCookies(request.headers?.cookie);
  return cookies[sessionCookieName()] || cookies['session'] || cookies['__Host-session'];
}
export function hasValidCsrf(request:any): boolean {
  const cookies = parseCookies(request.headers?.cookie);
  const expected = cookies[csrfCookieName()] || cookies['csrf'] || cookies['__Host-csrf'];
  const provided = request.headers?.['x-csrf-token'];
  if (!expected || typeof provided !== 'string') return false;
  const a = Buffer.from(expected), b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a,b);
}
export const isMutating = (method:string) => ['POST','PUT','PATCH','DELETE'].includes(method.toUpperCase());
