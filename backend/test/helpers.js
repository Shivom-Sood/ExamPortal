// shared setup for the tests
// uses a temporary in-memory database, so your real data is never touched
process.env.JWT_ACCESS_SECRET = 'test-access-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.ACCESS_TOKEN_EXPIRY = '15m';
process.env.REFRESH_TOKEN_EXPIRY = '7d';

const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const app = require('../app.js');
const User = require('../model/user.model.js');

const PASSWORD = 'test-password';
let mongo;

const startDB = async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    await mongoose.syncIndexes(); // the unique indexes must exist before the tests run
}

const stopDB = async () => {
    await mongoose.disconnect();
    await mongo.stop();
}

const clearDB = async () => {
    for (const model of Object.values(mongoose.models)) {
        await model.deleteMany({});
    }
}

// creates a user, logs in and returns the login response + a ready "Authorization" header
const createAndLogin = async (email, role) => {
    const name = email.split('@')[0];
    await User.create({ name, email, role, password: await bcrypt.hash(PASSWORD, 4) });
    const res = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
    return { ...res.body, auth: { Authorization: 'Bearer ' + res.body.accessToken } };
}

// teacher adds two questions (2 marks each, option 1 is correct) and publishes an exam with them
const createExam = async (teacher, passMarks = 2) => {
    const questions = [];
    for (const text of ['What is 1 + 1?', 'What is 2 + 0?']) {
        const res = await request(app).post('/api/questions').set(teacher.auth)
            .send({ text, options: ['1', '2', '3', '4'], correctOption: 1, marks: 2, subject: 'Maths' });
        questions.push(res.body.question);
    }
    const res = await request(app).post('/api/exams').set(teacher.auth)
        .send({ title: 'Maths Test', subject: 'Maths', duration: 10, passMarks, questions: questions.map((q) => q._id) });
    await request(app).patch('/api/exams/' + res.body.exam._id + '/publish').set(teacher.auth).send({ isPublished: true });
    return { exam: res.body.exam, questions };
}

module.exports = { app, request, PASSWORD, startDB, stopDB, clearDB, createAndLogin, createExam };
