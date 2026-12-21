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
 test('login username',async()=>{const r=await server.inject({method:'POST',url:'/api/auth/login',payload:{username:'admin@test.local',password:'test-only-password'}});expect(r.statusCode).toBe(200);expect(JSON.parse(r.payload).token).toBeDefined();});
 test('protected unauthorized',async()=>{const r=await server.inject({method:'GET',url:'/api/bookings'});expect(r.statusCode).toBe(401);});
 test('db-test removed',async()=>{const login=await server.inject({method:'POST',url:'/api/auth/login',payload:{username:'admin@test.local',password:'test-only-password'}});const token=JSON.parse(login.payload).token;const r=await server.inject({method:'GET',url:'/db-test',headers:{authorization:`Bearer ${token}`}});expect(r.statusCode).toBe(404);});
 test('cron without configured secret rejected',async()=>{const r=await server.inject({method:'GET',url:'/api/push/cron-morning'});expect(r.statusCode).toBe(401);});
});
