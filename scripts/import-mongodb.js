const fs = require('node:fs/promises');
const bcrypt = require('bcryptjs');
const { createDatabase } = require('../db');

class ImportError extends Error {}

async function readExport(file, collection) {
    const raw = (await fs.readFile(file, 'utf8')).replace(/^\uFEFF/, '').trim();
    try {
        return raw.startsWith('[') ? JSON.parse(raw) : raw.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
    } catch {
        throw new ImportError(`The ${collection} export is not valid JSON.`);
    }
}

function objectId(value) {
    const id = typeof value === 'string' ? value : value?.$oid;
    return typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id) ? id.toLowerCase() : null;
}

function date(value) {
    if (value == null) return null;
    let input = value.$date ?? value;
    if (input.$numberLong != null) input = Number(input.$numberLong);
    const parsed = new Date(input);
    if (!Number.isFinite(parsed.getTime()) || parsed.getUTCFullYear() < 1000 || parsed.getUTCFullYear() > 9999) {
        throw new ImportError('An export contains a date outside the supported range.');
    }
    return parsed;
}

function requiredString(value, name, maximum = Infinity) {
    if (typeof value !== 'string' || !value.length || value.length > maximum) {
        throw new ImportError(`An export contains an invalid ${name}.`);
    }
    return value;
}

async function importMongoExports(db, usersFile, postsFile) {
    const users = [];
    const userIds = new Set();
    for (const entry of await readExport(usersFile, 'users')) {
        const id = objectId(entry._id);
        if (!id) throw new ImportError('A user is missing its original MongoDB ID.');
        let password = requiredString(entry.password, 'password');
        if (!/^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(password)) {
            if (Buffer.byteLength(password) > 72) throw new ImportError('A legacy password needs a reset before import.');
            password = await bcrypt.hash(password, 10);
        }
        users.push({
            id, password, dob: date(entry.dob),
            username: requiredString(entry.username, 'username', 255),
            email: requiredString(entry.email, 'email', 255),
        });
        userIds.add(id);
    }

    const posts = (await readExport(postsFile, 'posts')).map(entry => {
        const id = objectId(entry._id);
        if (!id) throw new ImportError('A post is missing its original MongoDB ID.');
        const authorId = objectId(entry.authorId);
        const likes = Number(entry.likes?.$numberInt ?? entry.likes?.$numberLong ?? entry.likes ?? 0);
        if (!Number.isInteger(likes) || likes < 0 || likes > 4294967295) {
            throw new ImportError('An export contains an invalid like count.');
        }
        return {
            id,
            title: requiredString(entry.title, 'post title'),
            content: requiredString(entry.content, 'post content'),
            author: requiredString(entry.author, 'post author', 255),
            authorId: userIds.has(authorId) ? authorId : null,
            tags: Array.isArray(entry.tags) ? entry.tags : [],
            imageUrl: entry.imageUrl ?? null,
            comments: Array.isArray(entry.comments) ? entry.comments : [],
            likes,
            createdAt: date(entry.createdAt) ?? new Date(parseInt(id.slice(0, 8), 16) * 1000),
        };
    });

    await db.initialize();
    await db.importData(users, posts, { requireEmpty: true });
    return { users: users.length, posts: posts.length };
}

async function main() {
    const [usersFile, postsFile] = process.argv.slice(2);
    if (!usersFile || !postsFile || !process.env.MYSQL_URL) {
        throw new ImportError('Set MYSQL_URL and run npm run migrate:mongo -- <users.json> <posts.json>.');
    }
    const db = createDatabase(process.env.MYSQL_URL, { tls: process.env.MYSQL_SSL !== 'false' });
    try {
        const counts = await importMongoExports(db, usersFile, postsFile);
        console.log(`Imported ${counts.users} users and ${counts.posts} posts.`);
    } finally {
        await db.close();
    }
}

if (require.main === module) {
    main().catch(error => {
        console.error('Import failed:', error instanceof ImportError ? error.message : error.code ?? error.message);
        process.exitCode = 1;
    });
}

module.exports = { importMongoExports };
