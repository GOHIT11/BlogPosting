const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const test = require('node:test');
const mongoose = require('mongoose');
const { createApp } = require('../index');
const Post = require('../models/Post');
const User = require('../models/User');

async function startApp(t) {
    const server = createApp(randomUUID()).listen(0, '127.0.0.1');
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
    const request = await startApp(t);
    assert.equal((await request('/health')).status, 503);
    assert.equal((await request('/createPost', { method: 'POST', body: {} })).status, 401);
    assert.equal((await request('/unknown')).status, 404);
});

test('registers users, protects writes, preserves legacy posts after rename, and updates passwords', {
    skip: !process.env.TEST_MONGODB_URI,
}, async t => {
    await mongoose.connect(process.env.TEST_MONGODB_URI, {
        dbName: `blogsphere_test_${randomUUID().replaceAll('-', '')}`,
        serverSelectionTimeoutMS: 5000,
    });
    t.after(async () => {
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    });
    await User.init();
    const request = await startApp(t);
    assert.equal((await request('/health')).status, 200);

    const owner = { username: 'writer', email: 'writer@example.com', password: 'demo-test-password' };
    const reader = { username: 'reader', email: 'reader@example.com', password: 'reader-test-password' };
    for (const account of [owner, reader]) {
        const result = await request('/register', { method: 'POST', body: account });
        assert.equal(result.status, 201);
    }
    assert.equal((await request('/register', { method: 'POST', body: owner })).status, 409);
    const login = account => request('/login', { method: 'POST', body: account });
    const writerLogin = await login(owner);
    assert.equal(writerLogin.status, 200);
    const { token, user } = writerLogin.body;
    const readerToken = (await login(reader)).body.token;
    assert.deepEqual((await request('/me', { token })).body, user);

    const legacy = await Post.create({ title: 'Old post', content: 'Existing content', author: owner.username });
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

    const renamed = await request('/update-username', {
        method: 'PUT', token, body: { newUsername: 'renamed' },
    });
    assert.equal(renamed.status, 200);
    const list = await request('/user/posts/renamed');
    assert.equal(list.body.length, 2);
    assert.ok(list.body.every(post => post.author === 'renamed'));
    assert.deepEqual((await request('/user/posts/writer')).body, []);
    assert.equal((await request(postPath, { method: 'DELETE', token })).status, 200);
    assert.equal((await request(`/post/${legacy.id}`, { method: 'DELETE', token })).status, 200);

    const passwordChange = await request('/update-password', {
        method: 'PUT', token,
        body: { currentPassword: owner.password, newPassword: 'new-test-password' },
    });
    assert.equal(passwordChange.status, 200);
    assert.equal((await login({ ...owner, username: 'renamed' })).status, 401);
    assert.equal((await login({ username: 'renamed', password: 'new-test-password' })).status, 200);
});
