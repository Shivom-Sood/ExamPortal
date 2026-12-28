// builds the Express app without starting it, so the tests can use it too
const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/auth.routes.js');
const userRoutes = require('./routes/user.routes.js');
const questionRoutes = require('./routes/question.routes.js');
const examRoutes = require('./routes/exam.routes.js');
const attemptRoutes = require('./routes/attempt.routes.js');
const reportRoutes = require('./routes/report.routes.js');
const { notFound, errorHandler } = require('./middleware/error.middleware.js');

const app = express();

// Render puts a proxy in front of the app; this gives us the visitor's IP (needed for the login limit)
app.set('trust proxy', 1);

app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());

app.get('/', (req, res) => {
    res.json({ message: 'ExamPortal API is running' });
});

app.use('/', authRoutes);
app.use('/', userRoutes);
app.use('/', questionRoutes);
app.use('/', examRoutes);
app.use('/', attemptRoutes);
app.use('/', reportRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
