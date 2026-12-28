const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, startDB, stopDB, clearDB, createAndLogin, createExam } = require('./helpers.js');
const Attempt = require('../model/attempt.model.js');

before(startDB);
after(stopDB);
beforeEach(clearDB);

// makes a teacher, a published exam and a student
const setup = async () => {
    const teacher = await createAndLogin('teacher@test.com', 'teacher');
    const student = await createAndLogin('student@test.com', 'student');
    const { exam, questions } = await createExam(teacher);
    return { teacher, student, exam, questions };
}

const start = (student, exam) => request(app).post('/api/attempts/start/' + exam._id).set(student.auth);
const submit = (student, attemptId, answers) =>
    request(app).post('/api/attempts/' + attemptId + '/submit').set(student.auth).send({ answers });

test('students never receive the correct answers before submitting', async () => {
    const { student, exam } = await setup();
    const res = await start(student, exam);
    assert.equal(res.status, 200);
    assert.equal(res.body.questions.length, 2);
    assert.ok(!res.text.includes('correctOption'));
});

test('marks are calculated on the server', async () => {
    const { student, exam, questions } = await setup();
    const { body } = await start(student, exam);
    const res = await submit(student, body.attemptId, [
        { question: questions[0]._id, selectedOption: 1 },
        { question: questions[1]._id, selectedOption: 0 }
    ]);
    assert.equal(res.body.result.score, 2);
    assert.equal(res.body.result.totalMarks, 4);
    assert.equal(res.body.result.passed, true);
});

test('answers sent after the time limit are not accepted', async () => {
    const { student, exam, questions } = await setup();
    const { body } = await start(student, exam);
    await Attempt.updateOne({ _id: body.attemptId }, { startedAt: new Date(Date.now() - 11 * 60 * 1000) });
    const res = await submit(student, body.attemptId, [{ question: questions[0]._id, selectedOption: 1 }]);
    assert.equal(res.body.result.score, 0);
});

test('submitting twice returns the first result and does not change the marks', async () => {
    const { student, exam, questions } = await setup();
    const { body } = await start(student, exam);
    await submit(student, body.attemptId, [{ question: questions[0]._id, selectedOption: 1 }]);

    // second try sends better answers: they must be ignored
    const retry = await submit(student, body.attemptId, questions.map((q) => ({ question: q._id, selectedOption: 1 })));
    assert.equal(retry.status, 200);
    assert.equal(retry.body.result.score, 2);
    assert.equal((await start(student, exam)).status, 400, 'the exam cannot be taken again');
});

test('a question cannot be edited after a student has started an exam with it', async () => {
    const { teacher, student, exam, questions } = await setup();
    const url = '/api/questions/' + questions[0]._id;
    assert.equal((await request(app).put(url).set(teacher.auth).send({ text: 'Fixed typo?' })).status, 200);

    await start(student, exam);
    const res = await request(app).put(url).set(teacher.auth).send({ correctOption: 3 });
    assert.equal(res.status, 400);
});

test('changing the marks of a question also updates the exam total', async () => {
    const { teacher, exam, questions } = await setup();
    const res = await request(app).put('/api/questions/' + questions[0]._id).set(teacher.auth).send({ marks: 5 });
    assert.equal(res.status, 200);

    const updated = await request(app).get('/api/exams/' + exam._id).set(teacher.auth);
    assert.equal(updated.body.exam.totalMarks, 7);
});

test('marks cannot be lowered so far that nobody can pass', async () => {
    const teacher = await createAndLogin('teacher@test.com', 'teacher');
    const { exam, questions } = await createExam(teacher, 4);
    const res = await request(app).put('/api/questions/' + questions[0]._id).set(teacher.auth).send({ marks: 1 });
    assert.equal(res.status, 400);

    const same = await request(app).get('/api/exams/' + exam._id).set(teacher.auth);
    assert.equal(same.body.exam.totalMarks, 4);
    assert.equal(same.body.exam.questions[0].marks, 2);
});

test('search treats special characters as normal text', async () => {
    const { teacher } = await setup();
    const res = await request(app).get('/api/questions').query({ search: '(' }).set(teacher.auth);
    assert.equal(res.status, 200);
    assert.equal(res.body.total, 0);
    const plus = await request(app).get('/api/questions').query({ search: '1 + 1' }).set(teacher.auth);
    assert.equal(plus.body.total, 1);
});
