const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { createDatabase } = require('./db');

const publicDir = path.join(__dirname, 'react-app', 'dist');
const maxImageBytes = 2 * 1024 * 1024;

function validPassword(password) {
    return typeof password === 'string' && password.length >= 6
        && Buffer.byteLength(password) <= 72;
}

function passwordMatches(password, stored) {
    // Older local installs stored plaintext passwords. Upgrade those on login.
    return /^\$2[ab]\$/.test(stored) ? bcrypt.compare(password, stored) : password === stored;
}

function validId(value) {
    return typeof value === 'string'
        && /^(?:[a-f0-9]{24}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(value);
}

function createApp(jwtSecret, db) {
    const app = express();
    const api = express.Router();
    app.disable('x-powered-by');
    if (process.env.RENDER === 'true') app.set('trust proxy', 1);
    api.use(express.json({ limit: '3mb' }));
    api.use((_req, res, next) => {
        res.set('Cache-Control', 'no-store');
        next();
    });
    api.use(['/login', '/register'], rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 60,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        message: { error: 'Too many attempts. Please try again later.' },
    }));

    async function requireUser(req, res, next) {
        const match = /^Bearer (\S+)$/i.exec(req.get('Authorization') || '');
        let claims;
        try {
            claims = match && jwt.verify(match[1], jwtSecret, { algorithms: ['HS256'] });
        } catch {
            return res.status(401).json({ error: 'Please sign in again.' });
        }
        if (!claims || !validId(claims.id)) {
            return res.status(401).json({ error: 'Please sign in.' });
        }
        req.user = await db.findUserById(claims.id);
        if (!req.user) {
            return res.status(401).json({ error: 'Please sign in again.' });
        }
        next();
    }

    api.get('/health', async (_req, res) => {
        const ready = await db.isReady();
        res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable' });
    });

    api.post('/register', async (req, res) => {
        const { username, email, password, dob } = req.body ?? {};
        const name = typeof username === 'string' ? username.trim() : '';
        const address = typeof email === 'string' ? email.trim() : '';
        if (!name || name.length > 255 || !address || address.length > 255 || !validPassword(password)) {
            return res.status(400).json({ error: 'Enter a username, email, and a password of 6 to 72 bytes.' });
        }
        const birthDate = typeof dob === 'string' ? new Date(dob) : null;
        if (dob != null && (!birthDate || !Number.isFinite(birthDate.getTime())
            || birthDate.getUTCFullYear() < 1000 || birthDate.getUTCFullYear() > 9999)) {
            return res.status(400).json({ error: 'Enter a valid date of birth.' });
        }
        await db.createUser({ username: name, email: address, password: await bcrypt.hash(password, 10), dob: birthDate });
        res.status(201).json({ message: 'Account created successfully! Please log in.' });
    });

    api.post('/login', async (req, res) => {
        const { username, password } = req.body ?? {};
        if (typeof username !== 'string' || typeof password !== 'string') {
            return res.status(400).json({ error: 'Enter your username and password.' });
        }
        const user = await db.findUserByName(username.trim());
        if (!user || !(await passwordMatches(password, user.password))) {
            return res.status(401).json({ error: 'Incorrect username or password.' });
        }
        if (!/^\$2[ab]\$/.test(user.password) && Buffer.byteLength(password) <= 72) {
            await db.updatePassword(user.id, user.password, await bcrypt.hash(password, 10));
        }
        const token = jwt.sign({ id: user.id }, jwtSecret, { algorithm: 'HS256', expiresIn: '7d' });
        res.json({ token, user: { id: user.id, username: user.username, email: user.email } });
    });

    api.get('/me', requireUser, (req, res) => {
        const { id, username, email } = req.user;
        res.json({ id, username, email });
    });

    api.post('/createPost', requireUser, async (req, res) => {
        const { title, content, tags = [], imageUrl } = req.body ?? {};
        if (typeof title !== 'string' || !title.trim()
            || typeof content !== 'string' || !content.trim()
            || !Array.isArray(tags) || tags.some(tag => typeof tag !== 'string')) {
            return res.status(400).json({ error: 'Enter a title and content, with text tags.' });
        }
        if (imageUrl && (typeof imageUrl !== 'string'
            || !/^data:image\/(?:png|jpeg|gif|webp|avif);base64,[A-Za-z0-9+/]+=*$/i.test(imageUrl)
            || Buffer.byteLength(imageUrl.split(',')[1], 'base64') > maxImageBytes)) {
            return res.status(400).json({ error: 'Choose a PNG, JPEG, GIF, WebP, or AVIF image up to 2 MB.' });
        }
        const post = await db.createPost({
            title, content, tags, imageUrl: imageUrl || undefined,
            author: req.user.username, authorId: req.user.id,
        });
        res.status(201).json(post);
    });

    api.get('/posts', async (_req, res) => {
        res.json(await db.listPosts());
    });

    api.get('/post/:id', async (req, res) => {
        if (!validId(req.params.id)) {
            return res.status(404).json({ error: 'Post not found.' });
        }
        const post = await db.findPost(req.params.id);
        if (!post) return res.status(404).json({ error: 'Post not found.' });
        res.json(post);
    });

    api.get('/user/posts/:username', async (req, res) => {
        res.json(await db.listAuthorPosts(req.params.username));
    });

    api.delete('/post/:id', requireUser, async (req, res) => {
        if (!validId(req.params.id)) {
            return res.status(404).json({ error: 'Post not found.' });
        }
        const deleted = await db.deleteOwnedPost(req.params.id, req.user.id);
        if (!deleted) return res.status(404).json({ error: 'Post not found.' });
        res.json({ message: 'Post deleted successfully.' });
    });

    api.put('/update-username', requireUser, async (req, res) => {
        const { newUsername } = req.body ?? {};
        const username = typeof newUsername === 'string' ? newUsername.trim() : '';
        if (!username || username.length > 255) {
            return res.status(400).json({ error: 'Enter a new username up to 255 characters.' });
        }
        const oldUsername = req.user.username;
        if (oldUsername !== username && !(await db.renameUser(req.user.id, oldUsername, username))) {
            return res.status(409).json({ error: 'Reload and try again.' });
        }
        res.json({ username });
    });

    api.put('/update-password', requireUser, async (req, res) => {
        const { currentPassword, newPassword } = req.body ?? {};
        if (typeof currentPassword !== 'string' || !validPassword(newPassword)) {
            return res.status(400).json({ error: 'Enter your current password and a new password of 6 to 72 bytes.' });
        }
        const storedPassword = await db.findPassword(req.user.id);
        if (!storedPassword || !(await passwordMatches(currentPassword, storedPassword))) {
            return res.status(401).json({ error: 'Current password is incorrect.' });
        }
        const changed = await db.updatePassword(req.user.id, storedPassword, await bcrypt.hash(newPassword, 10));
        if (!changed) return res.status(409).json({ error: 'Your password changed. Try again.' });
        res.json({ message: 'Password updated successfully.' });
    });

    api.use((_req, res) => res.status(404).json({ error: 'API endpoint not found.' }));
    app.use('/api', api);
    if (fs.existsSync(path.join(publicDir, 'index.html'))) {
        app.use(express.static(publicDir));
        app.get('/{*page}', (req, res, next) => {
            if (path.extname(req.path) || !req.accepts('html')) return next();
            res.sendFile(path.join(publicDir, 'index.html'));
        });
    } else {
        app.get('/', (_req, res) => res.send('BlogSphere API is running.'));
    }
    app.use((error, _req, res, _next) => {
        if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Username or email already taken.' });
        if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' });
        if (error.code === 'ER_DATA_TOO_LONG' || error.status === 400) {
            return res.status(400).json({ error: 'Invalid request data.' });
        }
        console.error('Request failed:', error.name);
        res.status(500).json({ error: 'Request failed. Please try again later.' });
    });
    return app;
}

async function start() {
    const { MYSQL_URL, MYSQL_SSL, JWT_SECRET, PORT = 3000, HOST = '0.0.0.0', NODE_ENV } = process.env;
    if (!MYSQL_URL || !JWT_SECRET || Buffer.byteLength(JWT_SECRET) < 32) {
        throw new Error('Set MYSQL_URL and a JWT_SECRET of at least 32 bytes.');
    }
    if (NODE_ENV === 'production' && !fs.existsSync(path.join(publicDir, 'index.html'))) {
        throw new Error('Build the frontend with npm run build before starting production.');
    }
    const db = createDatabase(MYSQL_URL, { tls: MYSQL_SSL !== 'false' });
    try {
        await db.initialize();
        const server = createApp(JWT_SECRET, db).listen(Number(PORT), HOST, () => {
            console.log(`BlogSphere listening on ${HOST}:${server.address().port}`);
        });
        server.once('error', error => {
            console.error('Could not start HTTP server:', error.code);
            process.exitCode = 1;
            void db.close();
        });
        for (const signal of ['SIGINT', 'SIGTERM']) {
            process.once(signal, () => server.close(() => db.close()));
        }
    } catch (error) {
        await db.close();
        throw error;
    }
}

if (require.main === module) {
    start().catch(error => {
        console.error('Startup failed:', error.code ?? error.message);
        process.exitCode = 1;
    });
}

module.exports = { createApp };
