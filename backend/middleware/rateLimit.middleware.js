const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

// stops password guessing: 10 wrong passwords per account, per IP address, every 15 minutes
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true, // only failed logins are counted
    standardHeaders: true,
    legacyHeaders: false,
    // IP + email, so one person's mistakes do not block others on the same college wifi
    keyGenerator: (req) => {
        const email = String(req.body?.email || '').toLowerCase();
        return ipKeyGenerator(req.ip) + ' ' + email;
    },
    message: { success: false, message: 'Too many failed logins. Please try again in 15 minutes' }
});

module.exports = { loginLimiter };
