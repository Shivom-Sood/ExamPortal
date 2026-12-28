// The demo accounts from seed.js. Their password is public (login page + README),
// so anyone on the internet can use them and they need extra limits.
const DEMO_EMAILS = [
    'admin@examportal.com',
    'priya@examportal.com',
    'rahul@examportal.com',
    'aman@examportal.com',
    'neha@examportal.com',
    'rohan@examportal.com',
    'simran@examportal.com'
];

const isDemoAccount = (email) => {
    return DEMO_EMAILS.includes(email);
}

// "shivam@gmail.com" -> "s***@gmail.com"
const maskEmail = (email) => {
    const [name, domain] = email.split('@');
    return name[0] + '***@' + domain;
}

// demo accounts must not see the real email of people who registered
const hideEmail = (person, viewer) => {
    if (person && viewer.isDemo && !isDemoAccount(person.email)) {
        person.email = maskEmail(person.email);
    }
    return person;
}

module.exports = { isDemoAccount, hideEmail };
