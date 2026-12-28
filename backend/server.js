require('dotenv').config();
const app = require('./app.js');
const ConnectDB = require('./config/db.js');

const port = process.env.PORT || 5050;

ConnectDB();

app.listen(port, () => {
    console.log(`Server is running on http://localhost:${port}`);
});
