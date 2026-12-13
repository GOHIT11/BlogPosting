const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const test = require('node:test');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const mysql = require('mysql2/promise');
const { connectionOptions, createDatabase } = require('../db');
const { importMongoExports } = require('../scripts/import-mongodb');
const { createApp } = require('../index');

async function startApp(t, db) {
    const server = createApp(randomUUID(), db).listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
    }));
    const base = `http://127.0.0.1:${server.address().port}/api`;
    return async (path, { method = 'GET', token, body } = {}) => {
        const headers = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        if (body) headers['Content-Type'] = 'application/json';
        const response = await fetch(base + path, {
            method, headers, body: body && JSON.stringify(body),
        });
        return { status: response.status, body: await response.json() };
    };
}

test('reports database readiness and requires sign-in for writes', async t => {
    const request = await startApp(t, { isReady: async () => false });
    assert.equal((await request('/health')).status, 503);
    assert.equal((await request('/createPost', { method: 'POST', body: {} })).status, 401);
    assert.equal((await request('/unknown')).status, 404);
});

test('registers users, protects writes, preserves legacy posts after rename, and updates passwords', {
    skip: !process.env.TEST_MYSQL_URL,
}, async t => {
    const uri = new URL(process.env.TEST_MYSQL_URL);
    const tls = process.env.TEST_MYSQL_SSL !== 'false';
    const admin = await mysql.createConnection(connectionOptions(uri.href, tls));
    const databaseName = `blogsphere_test_${randomUUID().replaceAll('-', '')}`;
    let db;
    let createdDatabase = false;
    t.after(async () => {
        try {
            if (db) await db.close();
            if (createdDatabase) await admin.query('DROP DATABASE ??', [databaseName]);
        } finally {
            await admin.end();
        }
    });
    await admin.query('CREATE DATABASE ??', [databaseName]);
    createdDatabase = true;
    uri.pathname = databaseName;
    db = createDatabase(uri.href, { tls });
    await db.initialize();

    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'blogsphere-import-test-'));
    const usersFile = path.join(tmp, 'synthetic-users.json');
    const postsFile = path.join(tmp, 'synthetic-posts.json');
    t.after(() => Promise.all([usersFile, postsFile].map(file => fs.rm(file, { force: true }))).then(() => fs.rmdir(tmp)));
    const legacyUserId = '63d01f34a42aa9636ddf5b5a';
    const legacyPostId = '63d01f34a42aa9636ddf5b5b';
    await fs.writeFile(usersFile, JSON.stringify([{
        _id: { $oid: legacyUserId }, username: 'writer', email: 'writer@example.com',
        password: 'demo-test-password', dob: { $date: { $numberLong: '946684800000' } },
    }]));
    await fs.writeFile(postsFile, JSON.stringify({
        _id: { $oid: legacyPostId }, title: 'Old post', content: 'Existing content',
        author: 'writer', tags: ['Books'], imageUrl: 'https://example.com/old-image.png',
        createdAt: { $date: '2023-01-26T00:00:00.000Z' },
    }) + '\n');
    assert.deepEqual(await importMongoExports(db, usersFile, postsFile), { users: 1, posts: 1 });
    assert.match(await db.findPassword(legacyUserId), /^\$2[ab]\$/);
    assert.equal((await db.findPost(legacyPostId)).createdAt.toISOString(), '2023-01-26T00:00:00.000Z');
    await assert.rejects(importMongoExports(db, usersFile, postsFile), /already contains blog data/);

    const request = await startApp(t, db);
    assert.equal((await request('/health')).status, 200);

    const owner = { username: 'writer', email: 'writer@example.com', password: 'demo-test-password' };
    const reader = { username: 'reader', email: 'reader@example.com', password: 'reader-test-password' };
    assert.equal((await request('/register', { method: 'POST', body: reader })).status, 201);
    assert.equal((await request('/register', { method: 'POST', body: owner })).status, 409);
    const login = account => request('/login', { method: 'POST', body: account });
    const writerLogin = await login(owner);
    assert.equal(writerLogin.status, 200);
    const { token, user } = writerLogin.body;
    const readerToken = (await login(reader)).body.token;
    assert.deepEqual((await request('/me', { token })).body, user);
    assert.equal(user.id, legacyUserId);

    const imageUrl = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
    const created = await request('/createPost', {
        method: 'POST', token,
        body: { title: 'New post', content: 'New content', author: 'reader', tags: ['Technology'], imageUrl },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.author, owner.username);
    const postPath = `/post/${created.body._id}`;
    assert.equal((await request(postPath)).body.imageUrl, imageUrl);
    assert.equal((await request(postPath, { method: 'DELETE', token: readerToken })).status, 404);
    assert.equal((await request(postPath, { method: 'DELETE' })).status, 401);

    assert.equal((await request('/update-username', {
        method: 'PUT', token, body: { newUsername: 'reader' },
    })).status, 409);
    assert.equal((await request('/me', { token })).body.username, owner.username);
    const renamed = await request('/update-username', {
        method: 'PUT', token, body: { newUsername: 'renamed' },
    });
    assert.equal(renamed.status, 200);
    const list = await request('/user/posts/renamed');
    assert.equal(list.body.length, 2);
    assert.ok(list.body.every(post => post.author === 'renamed'));
    assert.deepEqual((await request('/user/posts/writer')).body, []);
    assert.equal((await request(postPath, { method: 'DELETE', token })).status, 200);
    assert.equal((await request(`/post/${legacyPostId}`, { method: 'DELETE', token })).status, 200);

    const passwordChange = await request('/update-password', {
        method: 'PUT', token,
        body: { currentPassword: owner.password, newPassword: 'new-test-password' },
    });
    assert.equal(passwordChange.status, 200);
    assert.equal((await login({ ...owner, username: 'renamed' })).status, 401);
    assert.equal((await login({ username: 'renamed', password: 'new-test-password' })).status, 200);
});
