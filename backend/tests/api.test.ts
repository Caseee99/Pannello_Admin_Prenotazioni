import { test, expect, describe, beforeAll, afterAll } from 'vitest';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-only-jwt-secret';
process.env.ADMIN_EMAIL = 'admin@test.local';
process.env.ADMIN_PASSWORD = 'test-only-password';
delete process.env.ADMIN_PASSWORD_HASH;
delete process.env.CRON_SECRET;
import buildServer from '../src/app';
let server:any;
beforeAll(async()=>{server=await buildServer();});
afterAll(async()=>{await server.close();});
describe('API',()=>{
 test('health',async()=>{const r=await server.inject({method:'GET',url:'/health'});expect(r.statusCode).toBe(200);expect(JSON.parse(r.payload).status).toBe('OK');expect(r.headers['x-frame-options']).toBe('DENY');});
 test('login sets httpOnly cookie, no token in body',async()=>{const r=await server.inject({method:'POST',url:'/api/auth/login',payload:{username:'admin@test.local',password:'test-only-password'}});expect(r.statusCode).toBe(200);expect(JSON.parse(r.payload).token).toBeUndefined();expect(JSON.parse(r.payload).user.role).toBe('admin');const sc=String(r.headers['set-cookie']);expect(sc).toContain('session=');expect(sc).toContain('HttpOnly');expect(sc).toContain('SameSite=Lax');expect(sc).toContain('csrf=');});
 test('me and CSRF with cookie',async()=>{const login=await server.inject({method:'POST',url:'/api/auth/login',payload:{username:'admin@test.local',password:'test-only-password'}});const cookies=(login.headers['set-cookie'] as string[]).map(c=>c.split(';')[0]);const csrf=cookies.find(c=>c.startsWith('csrf='))!.slice(5);const me=await server.inject({method:'GET',url:'/api/auth/me',headers:{cookie:cookies.join('; ')}});expect(me.statusCode).toBe(200);expect(JSON.parse(me.payload).user.role).toBe('admin');const noCsrf=await server.inject({method:'POST',url:'/api/auth/logout',headers:{cookie:cookies.join('; ')}});expect(noCsrf.statusCode).toBe(403);const ok=await server.inject({method:'POST',url:'/api/auth/logout',headers:{cookie:cookies.join('; '),'x-csrf-token':decodeURIComponent(csrf)}});expect(ok.statusCode).toBe(200);expect(String(ok.headers['set-cookie'])).toContain('Max-Age=0');});
 test('protected unauthorized',async()=>{const r=await server.inject({method:'GET',url:'/api/bookings'});expect(r.statusCode).toBe(401);});
 test('db-test removed',async()=>{const login=await server.inject({method:'POST',url:'/api/auth/login',payload:{username:'admin@test.local',password:'test-only-password'}});const cookies=(login.headers['set-cookie'] as string[]).map(c=>c.split(';')[0]).join('; ');const r=await server.inject({method:'GET',url:'/db-test',headers:{cookie:cookies}});expect(r.statusCode).toBe(404);});
 test('cron without configured secret rejected',async()=>{const r=await server.inject({method:'GET',url:'/api/push/cron-morning'});expect(r.statusCode).toBe(401);});
});
