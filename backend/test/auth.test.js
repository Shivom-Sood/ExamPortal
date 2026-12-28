const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, PASSWORD, startDB, stopDB, clearDB, createAndLogin } = require('./helpers.js');
const User = require('../model/user.model.js');

before(startDB);
after(stopDB);
beforeEach(clearDB);

test('register always creates a student, even if the request asks for admin', async () => {
    const res = await request(app).post('/api/auth/register')
        .send({ name: 'Sneaky', email: 'sneaky@test.com', password: 'secret123', role: 'admin' });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'student');
});

test('logout cancels the refresh token', async () => {
    const user = await createAndLogin('user@test.com', 'student');
    const token = { refreshToken: user.refreshToken };

    assert.equal((await request(app).post('/api/auth/refresh').send(token)).status, 200);
    assert.equal((await request(app).post('/api/auth/logout').send(token)).status, 200);
    assert.equal((await request(app).post('/api/auth/refresh').send(token)).status, 401);
});

test('logout rejects a database query sent instead of a token', async () => {
    await createAndLogin('victim@test.com', 'student');

    const res = await request(app).post('/api/auth/logout').send({ refreshToken: { $ne: null } });

    assert.equal(res.status, 400);
    const victim = await User.findOne({ email: 'victim@test.com' });
    assert.notEqual(victim.refreshToken, null, 'the victim must stay logged in');
});

test('login and register reject values that are not text', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: { $ne: null }, password: 'x' });
    assert.equal(login.status, 400);
    const register = await request(app).post('/api/auth/register')
        .send({ name: 'A', email: 'a@test.com', password: [1, 2, 3, 4, 5, 6] });
    assert.equal(register.status, 400);
});

test('login is blocked after 10 wrong passwords, but only for that account', async () => {
    await createAndLogin('target@test.com', 'student');
    await createAndLogin('other@test.com', 'student');

    for (let i = 0; i < 10; i++) {
        const res = await request(app).post('/api/auth/login').send({ email: 'target@test.com', password: 'wrong' + i });
        assert.equal(res.status, 401);
    }

    // changing capital letters must not give extra tries
    const blocked = await request(app).post('/api/auth/login').send({ email: 'TARGET@test.com', password: PASSWORD });
    assert.equal(blocked.status, 429);
    assert.match(blocked.body.message, /too many/i);

    const other = await request(app).post('/api/auth/login').send({ email: 'other@test.com', password: PASSWORD });
    assert.equal(other.status, 200);
});

test('successful logins do not use up the login limit', async () => {
    await createAndLogin('busy@test.com', 'student');
    for (let i = 0; i < 12; i++) {
        const res = await request(app).post('/api/auth/login').send({ email: 'busy@test.com', password: PASSWORD });
        assert.equal(res.status, 200);
    }
});
