const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, startDB, stopDB, clearDB, createAndLogin, createExam } = require('./helpers.js');
const User = require('../model/user.model.js');
const Exam = require('../model/exam.model.js');

before(startDB);
after(stopDB);
beforeEach(clearDB);

const DEMO_ADMIN = 'admin@examportal.com';

test('demo admin can look around but cannot change anything', async () => {
    const teacher = await createAndLogin('teacher@test.com', 'teacher');
    const { exam, questions } = await createExam(teacher);
    const admin = await createAndLogin(DEMO_ADMIN, 'admin');
    const visitor = await createAndLogin('visitor@test.com', 'student');

    assert.equal((await request(app).get('/api/users').set(admin.auth)).status, 200);
    assert.equal((await request(app).get('/api/reports/overview').set(admin.auth)).status, 200);

    const changes = [
        request(app).patch('/api/users/' + visitor.user.id + '/role').send({ role: 'admin' }),
        request(app).delete('/api/users/' + visitor.user.id),
        request(app).put('/api/questions/' + questions[0]._id).send({ text: 'Changed' }),
        request(app).patch('/api/exams/' + exam._id + '/publish').send({ isPublished: false }),
        request(app).delete('/api/exams/' + exam._id)
    ];
    for (const change of changes) {
        const res = await change.set(admin.auth);
        assert.equal(res.status, 403);
    }

    assert.equal((await User.findById(visitor.user.id)).role, 'student');
    assert.equal((await Exam.findById(exam._id)).isPublished, true);
});

test('demo admin is still read-only after refreshing the token', async () => {
    const admin = await createAndLogin(DEMO_ADMIN, 'admin');
    const visitor = await createAndLogin('visitor@test.com', 'student');
    const { body } = await request(app).post('/api/auth/refresh').send({ refreshToken: admin.refreshToken });

    const res = await request(app).delete('/api/users/' + visitor.user.id).set({ Authorization: 'Bearer ' + body.accessToken });
    assert.equal(res.status, 403);
});

test('a real admin can still manage users', async () => {
    const admin = await createAndLogin('owner@test.com', 'admin');
    const user = await createAndLogin('student@test.com', 'student');

    const res = await request(app).patch('/api/users/' + user.user.id + '/role').set(admin.auth).send({ role: 'teacher' });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.role, 'teacher');
});

test('demo accounts never see real email addresses', async () => {
    const teacher = await createAndLogin('priya@examportal.com', 'teacher');
    const { exam } = await createExam(teacher);
    const visitor = await createAndLogin('visitor@test.com', 'student');
    const { body } = await request(app).post('/api/attempts/start/' + exam._id).set(visitor.auth);
    await request(app).post('/api/attempts/' + body.attemptId + '/submit').set(visitor.auth).send({ answers: [] });
    const admin = await createAndLogin(DEMO_ADMIN, 'admin');

    const pages = [
        await request(app).get('/api/users').set(admin.auth),
        await request(app).get('/api/attempts/exam/' + exam._id).set(teacher.auth),
        await request(app).get('/api/attempts/' + body.attemptId).set(teacher.auth)
    ];
    for (const page of pages) {
        assert.equal(page.status, 200);
        assert.ok(!page.text.includes('visitor@test.com'), 'email must be hidden');
    }

    // a real admin still sees the full email
    const owner = await createAndLogin('owner@test.com', 'admin');
    assert.ok((await request(app).get('/api/users').set(owner.auth)).text.includes('visitor@test.com'));
});
